-- Bibliothèque de modèles e-mail de « Mail collectif » (additif, réversible).
-- Le modèle choisi par l'administrateur est appliqué AU MOMENT où la campagne est créée (déclencheur avant insertion
-- sur tr_admin_campaigns) : le message rédigé (body_text) est injecté dans le modèle et body_html est remplacé.
-- La fonction serveur admin-console-api, le worker Gmail, OAuth, quotas, anti-doublons et suivi ne sont pas modifiés.
-- Sans modèle choisi, le rendu historique « TerangaResto » reste utilisé tel quel.

create table if not exists public.tr_admin_modeles_email (
  id uuid primary key default gen_random_uuid(),
  cle text unique,                                   -- modèles prédéfinis uniquement
  nom text not null check (char_length(nom) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  style text not null default '' check (char_length(style) <= 60),
  categorie text not null default 'personnalise' check (categorie in ('predefini', 'personnalise')),
  html text not null check (char_length(html) <= 200000),
  html_origine text,                                 -- version livrée d'un modèle prédéfini (pour le réinitialiser)
  favori boolean not null default false,
  ordre integer not null default 100,
  cree_par uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  supprime_le timestamptz                            -- suppression douce (récupérable)
);
create table if not exists public.tr_admin_modele_choix (
  user_id uuid primary key,
  modele_id uuid not null references public.tr_admin_modeles_email(id) on delete cascade,
  choisi_le timestamptz not null default now()
);
alter table public.tr_admin_modeles_email enable row level security;
alter table public.tr_admin_modele_choix enable row level security;
revoke all on public.tr_admin_modeles_email, public.tr_admin_modele_choix from public, anon, authenticated;

-- Nettoyage de sécurité du HTML d'un modèle (scripts, cadres, formulaires, gestionnaires d'événements, liens javascript:).
create or replace function public.tr_email_nettoyer(p_html text) returns text language plpgsql immutable set search_path = public as $$
declare h text := coalesce(p_html, '');
begin
  h := regexp_replace(h, '<\s*(script|style\s+[^>]*type\s*=\s*["'']?text/javascript)[^>]*>.*?<\s*/\s*script\s*>', '', 'gi');
  h := regexp_replace(h, '<\s*/?\s*(script|iframe|frame|frameset|object|embed|applet|form|input|button|textarea|select|base|link|svg|math)\y[^>]*>', '', 'gi');
  h := regexp_replace(h, '<\s*meta[^>]*http-equiv[^>]*>', '', 'gi');
  h := regexp_replace(h, '\s+on[a-z]+\s*=\s*("[^"]*"|''[^'']*''|[^\s>]+)', '', 'gi');
  h := regexp_replace(h, '(href|src|action|background|formaction|xlink:href)\s*=\s*(["'']?)\s*(javascript|vbscript|data\s*:\s*text/html)[^"''\s>]*', '\1=\2#', 'gi');
  h := regexp_replace(h, 'expression\s*\(', 'x(', 'gi');
  return h;
end $$;

-- Rendu : injection du message dans un modèle (même logique que trEmailRendre côté navigateur).
create or replace function public.tr_email_rendre(p_html text, p_texte text, p_sujet text) returns text language plpgsql stable set search_path = public as $$
declare
  h text := coalesce(p_html, '');
  pst text := coalesce(btrim((regexp_match(h, '<!--\s*tr-p:\s*([^>]*)-->'))[1]), 'margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#2b2b2b');
  ast text := coalesce(btrim((regexp_match(h, '<!--\s*tr-a:\s*([^>]*)-->'))[1]), 'color:#c2410c;text-decoration:underline');
  b text; e text; contenu text := ''; apercu text;
begin
  pst := regexp_replace(pst, '["<>]', '', 'g'); ast := regexp_replace(ast, '["<>]', '', 'g');
  foreach b in array regexp_split_to_array(btrim(replace(coalesce(p_texte, ''), E'\r', ''), E' \t\n'), E'\n[ \t]*\n') loop
    b := btrim(b, E' \t\n'); continue when b = '';
    e := replace(replace(replace(replace(b, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
    e := regexp_replace(e, '(https://[^[:space:]<]+?)([.,;:!?)]*)([[:space:]]|$)', '<a href="\1" style="' || ast || '">\1</a>\2\3', 'g');
    e := replace(e, E'\n', '<br>');
    contenu := contenu || '<p style="' || pst || '">' || e || '</p>';
  end loop;
  apercu := left(btrim(regexp_replace(coalesce(p_texte, ''), '\s+', ' ', 'g')), 110);
  apercu := replace(replace(replace(replace(apercu, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;');
  h := replace(h, '{{SUJET}}', replace(replace(replace(replace(coalesce(p_sujet, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;'));
  h := replace(h, '{{APERCU}}', apercu);
  h := replace(h, '{{ANNEE}}', to_char(now() at time zone 'Africa/Dakar', 'YYYY'));
  h := replace(h, '{{LOGO_HORIZONTAL}}', 'https://www.terangaresto.com/assets/images/email/logo-email-horizontal.png');
  h := replace(h, '{{LOGO_ICONE}}', 'https://www.terangaresto.com/assets/images/email/logo-email-icone.png');
  h := replace(h, '{{SITE}}', 'https://www.terangaresto.com');
  return replace(h, '{{CONTENU}}', contenu);
end $$;

-- Application du modèle choisi à la création d'une campagne (test administrateur compris).
create or replace function public.tr_admin_campagne_appliquer_modele() returns trigger language plpgsql security definer set search_path = public as $$
declare m public.tr_admin_modeles_email;
begin
  if new.created_by is null or coalesce(new.body_text, '') = '' then return new; end if;
  select t.* into m from public.tr_admin_modele_choix c join public.tr_admin_modeles_email t on t.id = c.modele_id and t.supprime_le is null
   where c.user_id = new.created_by;
  if not found then return new; end if;
  new.body_html := public.tr_email_rendre(public.tr_email_nettoyer(m.html), new.body_text, new.subject);
  new.template_snapshot := coalesce(new.template_snapshot, '{}'::jsonb) || jsonb_build_object('modele_id', m.id, 'modele_nom', m.nom, 'modele_categorie', m.categorie);
  return new;
end $$;
drop trigger if exists tr_admin_campagne_modele on public.tr_admin_campaigns;
create trigger tr_admin_campagne_modele before insert on public.tr_admin_campaigns for each row execute function public.tr_admin_campagne_appliquer_modele();

-- API de la bibliothèque (administrateurs de la plateforme uniquement).
create or replace function public.tr_admin_bibliotheque_liste() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'modeles', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'cle', cle, 'nom', nom, 'description', description, 'style', style, 'categorie', categorie,
       'html', html, 'favori', favori, 'modifie', html_origine is not null and html <> html_origine, 'updated_at', updated_at) order by ordre, created_at)
       from public.tr_admin_modeles_email where supprime_le is null), '[]'::jsonb),
    'choisi', (select modele_id from public.tr_admin_modele_choix where user_id = auth.uid()),
    'masques', (select count(*) from public.tr_admin_modeles_email where supprime_le is not null and categorie = 'predefini'));
end $$;

create or replace function public.tr_admin_modele_enregistrer(p_id uuid, p_nom text, p_description text, p_html text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.tr_admin_modeles_email; h text := public.tr_email_nettoyer(p_html);
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_nom, ''))) < 1 then raise exception 'Donnez un nom au modèle.' using errcode = '22023'; end if;
  if char_length(coalesce(p_html, '')) > 200000 then raise exception 'Le code dépasse 200 000 caractères.' using errcode = '22023'; end if;
  if position('{{CONTENU}}' in h) = 0 then raise exception 'Le modèle doit contenir la zone {{CONTENU}}, où sera placé votre message.' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.tr_admin_modeles_email (nom, description, html, categorie, cree_par, ordre)
    values (left(btrim(p_nom), 80), left(coalesce(p_description, ''), 300), h, 'personnalise', auth.uid(), 50) returning * into r;
  else
    update public.tr_admin_modeles_email set nom = left(btrim(p_nom), 80), description = left(coalesce(p_description, ''), 300), html = h, updated_at = now()
     where id = p_id and supprime_le is null returning * into r;
    if not found then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'nettoye', h <> coalesce(p_html, ''));
end $$;

create or replace function public.tr_admin_modele_action(p_id uuid, p_action text) returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.tr_admin_modeles_email; n uuid;
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  if p_action = 'defaut' then delete from public.tr_admin_modele_choix where user_id = auth.uid(); return jsonb_build_object('ok', true, 'choisi', null); end if;
  if p_action = 'restaurer_predefinis' then
    update public.tr_admin_modeles_email set supprime_le = null where categorie = 'predefini' and supprime_le is not null; return jsonb_build_object('ok', true); end if;
  select * into r from public.tr_admin_modeles_email where id = p_id and supprime_le is null;
  if not found then raise exception 'Modèle introuvable.' using errcode = 'P0002'; end if;
  if p_action = 'choisir' then
    insert into public.tr_admin_modele_choix (user_id, modele_id) values (auth.uid(), r.id)
      on conflict (user_id) do update set modele_id = excluded.modele_id, choisi_le = now();
    return jsonb_build_object('ok', true, 'choisi', r.id);
  elsif p_action in ('favori', 'non_favori') then
    update public.tr_admin_modeles_email set favori = (p_action = 'favori') where id = r.id; return jsonb_build_object('ok', true);
  elsif p_action = 'dupliquer' then
    insert into public.tr_admin_modeles_email (nom, description, style, html, categorie, cree_par, ordre)
    values (left(r.nom || ' (copie)', 80), r.description, r.style, r.html, 'personnalise', auth.uid(), 50) returning id into n;
    return jsonb_build_object('ok', true, 'id', n);
  elsif p_action = 'reinitialiser' and r.html_origine is not null then
    update public.tr_admin_modeles_email set html = html_origine, updated_at = now() where id = r.id; return jsonb_build_object('ok', true);
  elsif p_action = 'supprimer' then
    update public.tr_admin_modeles_email set supprime_le = now(), favori = false where id = r.id;
    delete from public.tr_admin_modele_choix where modele_id = r.id;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'Action inconnue.' using errcode = '22023';
end $$;

revoke all on function public.tr_email_nettoyer(text), public.tr_email_rendre(text, text, text), public.tr_admin_campagne_appliquer_modele() from public, anon, authenticated;
revoke all on function public.tr_admin_bibliotheque_liste(), public.tr_admin_modele_enregistrer(uuid, text, text, text), public.tr_admin_modele_action(uuid, text) from public, anon;
grant execute on function public.tr_admin_bibliotheque_liste(), public.tr_admin_modele_enregistrer(uuid, text, text, text), public.tr_admin_modele_action(uuid, text) to authenticated;

-- Modèles prédéfinis (10 créations distinctes). Réexécutable : met à jour la version livrée sans écraser une modification.
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('signature', 'Signature', 'En-tête anthracite, logo sur médaillon clair, filets dorés et typographie classique. Pour les messages de marque soignés.', 'Élégant · premium', 'predefini', $m0$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.75;color:#3b2f24-->
<!--tr-a: color:#9a6b12;text-decoration:underline-->
<body style="margin:0;padding:0;background:#efe9df;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#efe9df;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#efe9df" style="background:#efe9df;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td style="padding:28px 0 0 0"></td></tr>
<tr><td bgcolor="#1c1611" align="center" style="background:#1c1611;padding:34px 40px 30px 40px;border-top:4px solid #c9a227">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#fbf7f0" style="background:#fbf7f0;border-radius:14px;padding:12px 18px"><img src="{{LOGO_HORIZONTAL}}" width="200" height="63" alt="TerangaResto" style="display:block;width:200px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr></table>
  <p style="margin:22px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#c9a227">L'art de recevoir</p>
</td></tr>
<tr><td bgcolor="#fbf7f0" class="tr-px" style="background:#fbf7f0;padding:42px 52px 16px 52px">
  <h1 class="tr-h1" style="margin:0 0 8px 0;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:30px;line-height:1.25;color:#1c1611">{{SUJET}}</h1>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0 26px 0"><tr><td width="56" height="2" bgcolor="#c9a227" style="width:56px;height:2px;font-size:0;line-height:0;background:#c9a227">&nbsp;</td></tr></table>
  {{CONTENU}}
  <p style="margin:26px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:16px;color:#7a5c1e">L'équipe TerangaResto</p>
</td></tr>
<tr><td bgcolor="#fbf7f0" style="background:#fbf7f0;padding:22px 52px 40px 52px" class="tr-px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#e4d9c4" style="height:1px;font-size:0;line-height:0;background:#e4d9c4">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#1c1611" align="center" class="tr-px" style="background:#1c1611;padding:26px 40px 30px 40px;font-family:Georgia,serif;font-size:12px;line-height:1.7;color:#b8a98f">
  <a href="{{SITE}}" style="color:#c9a227;text-decoration:none;letter-spacing:2px">WWW.TERANGARESTO.COM</a><br>
  <span style="color:#8c7f6a">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».</span><br><span style="color:#6f6454">© {{ANNEE}} TerangaResto · Dakar, Sénégal</span>
</td></tr>
<tr><td style="padding:0 0 28px 0"></td></tr>
</table>
</td></tr></table></body></html>$m0$, $m0$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.75;color:#3b2f24-->
<!--tr-a: color:#9a6b12;text-decoration:underline-->
<body style="margin:0;padding:0;background:#efe9df;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#efe9df;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#efe9df" style="background:#efe9df;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td style="padding:28px 0 0 0"></td></tr>
<tr><td bgcolor="#1c1611" align="center" style="background:#1c1611;padding:34px 40px 30px 40px;border-top:4px solid #c9a227">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#fbf7f0" style="background:#fbf7f0;border-radius:14px;padding:12px 18px"><img src="{{LOGO_HORIZONTAL}}" width="200" height="63" alt="TerangaResto" style="display:block;width:200px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr></table>
  <p style="margin:22px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#c9a227">L'art de recevoir</p>
</td></tr>
<tr><td bgcolor="#fbf7f0" class="tr-px" style="background:#fbf7f0;padding:42px 52px 16px 52px">
  <h1 class="tr-h1" style="margin:0 0 8px 0;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:30px;line-height:1.25;color:#1c1611">{{SUJET}}</h1>
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:18px 0 26px 0"><tr><td width="56" height="2" bgcolor="#c9a227" style="width:56px;height:2px;font-size:0;line-height:0;background:#c9a227">&nbsp;</td></tr></table>
  {{CONTENU}}
  <p style="margin:26px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:16px;color:#7a5c1e">L'équipe TerangaResto</p>
</td></tr>
<tr><td bgcolor="#fbf7f0" style="background:#fbf7f0;padding:22px 52px 40px 52px" class="tr-px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#e4d9c4" style="height:1px;font-size:0;line-height:0;background:#e4d9c4">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#1c1611" align="center" class="tr-px" style="background:#1c1611;padding:26px 40px 30px 40px;font-family:Georgia,serif;font-size:12px;line-height:1.7;color:#b8a98f">
  <a href="{{SITE}}" style="color:#c9a227;text-decoration:none;letter-spacing:2px">WWW.TERANGARESTO.COM</a><br>
  <span style="color:#8c7f6a">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».</span><br><span style="color:#6f6454">© {{ANNEE}} TerangaResto · Dakar, Sénégal</span>
</td></tr>
<tr><td style="padding:0 0 28px 0"></td></tr>
</table>
</td></tr></table></body></html>$m0$, 1)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('epure', 'Épure', 'Fond blanc intégral, petit pictogramme, grand titre léger et beaucoup d''espace. Simple, net, très lisible.', 'Minimaliste · moderne', 'predefini', $m1$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 20px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.75;color:#3a3a3a-->
<!--tr-a: color:#111111;text-decoration:underline-->
<body style="margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="560" cellspacing="0" cellpadding="0" border="0" style="width:560px;max-width:560px;border-collapse:collapse">
<tr><td class="tr-px" style="padding:48px 20px 0 20px"><img src="{{LOGO_ICONE}}" width="44" height="44" alt="TerangaResto" style="display:block;width:44px;height:44px;border:0;outline:none"></td></tr>
<tr><td class="tr-px" style="padding:40px 20px 0 20px">
  <h1 class="tr-h1" style="margin:0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-weight:300;font-size:34px;line-height:1.2;letter-spacing:-0.5px;color:#111111">{{SUJET}}</h1>
</td></tr>
<tr><td class="tr-px" style="padding:32px 20px 8px 20px">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:8px 20px 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;color:#111111">— TerangaResto</td></tr>
<tr><td class="tr-px" style="padding:56px 20px 48px 20px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#ececec" style="height:1px;font-size:0;line-height:0;background:#ececec">&nbsp;</td></tr></table>
  <p style="margin:18px 0 0 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.7;color:#9a9a9a">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#9a9a9a;text-decoration:underline">terangaresto.com</a> · © {{ANNEE}}</p>
</td></tr>
</table>
</td></tr></table></body></html>$m1$, $m1$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 20px 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.75;color:#3a3a3a-->
<!--tr-a: color:#111111;text-decoration:underline-->
<body style="margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="560" cellspacing="0" cellpadding="0" border="0" style="width:560px;max-width:560px;border-collapse:collapse">
<tr><td class="tr-px" style="padding:48px 20px 0 20px"><img src="{{LOGO_ICONE}}" width="44" height="44" alt="TerangaResto" style="display:block;width:44px;height:44px;border:0;outline:none"></td></tr>
<tr><td class="tr-px" style="padding:40px 20px 0 20px">
  <h1 class="tr-h1" style="margin:0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-weight:300;font-size:34px;line-height:1.2;letter-spacing:-0.5px;color:#111111">{{SUJET}}</h1>
</td></tr>
<tr><td class="tr-px" style="padding:32px 20px 8px 20px">{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:8px 20px 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;color:#111111">— TerangaResto</td></tr>
<tr><td class="tr-px" style="padding:56px 20px 48px 20px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#ececec" style="height:1px;font-size:0;line-height:0;background:#ececec">&nbsp;</td></tr></table>
  <p style="margin:18px 0 0 0;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.7;color:#9a9a9a">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#9a9a9a;text-decoration:underline">terangaresto.com</a> · © {{ANNEE}}</p>
</td></tr>
</table>
</td></tr></table></body></html>$m1$, 2)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('horizon', 'Horizon', 'Grand bandeau orange de marque, titre en blanc et carte blanche arrondie qui chevauche le bandeau. Énergique et actuel.', 'Moderne · premium', 'predefini', $m2$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.7;color:#374151-->
<!--tr-a: color:#ea580c;text-decoration:underline;font-weight:600-->
<body style="margin:0;padding:0;background:#f4f1ec;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f1ec;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1ec" style="background:#f4f1ec;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse">
<tr><td align="center" bgcolor="#ea580c" style="background:#ea580c;padding:36px 16px 30px 16px">
  <table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px">
   <tr><td align="left" class="tr-center">
     <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="left" class="tr-center"><tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:999px;padding:8px 16px"><img src="{{LOGO_HORIZONTAL}}" width="150" height="47" alt="TerangaResto" style="display:block;width:150px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr></table>
   </td></tr>
   <tr><td style="padding:36px 0 0 0"><h1 class="tr-h1" style="margin:0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-weight:800;font-size:34px;line-height:1.15;color:#ffffff">{{SUJET}}</h1></td></tr>
  </table>
</td></tr>
<tr><td align="center" bgcolor="#f4f1ec" style="padding:0 16px;background-color:#f4f1ec;background-image:linear-gradient(to bottom,#ea580c 0,#ea580c 56px,#f4f1ec 56px)">
  <table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:separate">
   <tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;border-radius:18px;padding:38px 40px 30px 40px;box-shadow:0 12px 32px rgba(120,53,15,.12)">
     {{CONTENU}}
     <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:10px 0 4px 0"><tr><td bgcolor="#1f2937" style="background:#1f2937;border-radius:999px"><a href="{{SITE}}" style="display:inline-block;padding:13px 26px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none">Ouvrir TerangaResto →</a></td></tr></table>
   </td></tr>
  </table>
</td></tr>
<tr><td align="center" style="padding:28px 24px 40px 24px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;line-height:1.7;color:#8a8178">
  <strong style="color:#ea580c">TerangaResto</strong> · La teranga dans votre assiette<br>Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br>© {{ANNEE}} · <a href="{{SITE}}" style="color:#8a8178">terangaresto.com</a>
</td></tr>
</table>
</td></tr></table></body></html>$m2$, $m2$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.7;color:#374151-->
<!--tr-a: color:#ea580c;text-decoration:underline;font-weight:600-->
<body style="margin:0;padding:0;background:#f4f1ec;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f4f1ec;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f4f1ec" style="background:#f4f1ec;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-collapse:collapse">
<tr><td align="center" bgcolor="#ea580c" style="background:#ea580c;padding:36px 16px 30px 16px">
  <table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px">
   <tr><td align="left" class="tr-center">
     <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="left" class="tr-center"><tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:999px;padding:8px 16px"><img src="{{LOGO_HORIZONTAL}}" width="150" height="47" alt="TerangaResto" style="display:block;width:150px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr></table>
   </td></tr>
   <tr><td style="padding:36px 0 0 0"><h1 class="tr-h1" style="margin:0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-weight:800;font-size:34px;line-height:1.15;color:#ffffff">{{SUJET}}</h1></td></tr>
  </table>
</td></tr>
<tr><td align="center" bgcolor="#f4f1ec" style="padding:0 16px;background-color:#f4f1ec;background-image:linear-gradient(to bottom,#ea580c 0,#ea580c 56px,#f4f1ec 56px)">
  <table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:separate">
   <tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;border-radius:18px;padding:38px 40px 30px 40px;box-shadow:0 12px 32px rgba(120,53,15,.12)">
     {{CONTENU}}
     <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:10px 0 4px 0"><tr><td bgcolor="#1f2937" style="background:#1f2937;border-radius:999px"><a href="{{SITE}}" style="display:inline-block;padding:13px 26px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none">Ouvrir TerangaResto →</a></td></tr></table>
   </td></tr>
  </table>
</td></tr>
<tr><td align="center" style="padding:28px 24px 40px 24px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;line-height:1.7;color:#8a8178">
  <strong style="color:#ea580c">TerangaResto</strong> · La teranga dans votre assiette<br>Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br>© {{ANNEE}} · <a href="{{SITE}}" style="color:#8a8178">terangaresto.com</a>
</td></tr>
</table>
</td></tr></table></body></html>$m2$, 3)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('officiel', 'Officiel', 'Bandeau « Communication officielle », bloc de référence (date, objet) et mise en page de courrier administratif. Pour les annonces formelles.', 'Institutionnel · administratif', 'predefini', $m3$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#1e293b-->
<!--tr-a: color:#0f2a4a;text-decoration:underline-->
<body style="margin:0;padding:0;background:#e8ecf1;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#e8ecf1;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#e8ecf1" style="background:#e8ecf1;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="620" cellspacing="0" cellpadding="0" border="0" style="width:620px;max-width:620px;border-collapse:collapse">
<tr><td style="padding:24px 0 0 0"></td></tr>
<tr><td bgcolor="#0f2a4a" style="background:#0f2a4a;padding:10px 32px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#cbd5e1" class="tr-px">Communication officielle · TerangaResto</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:26px 32px 22px 32px;border-bottom:1px solid #d6dde6">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
    <td class="tr-col" valign="middle"><img src="{{LOGO_HORIZONTAL}}" width="190" height="60" alt="TerangaResto" style="display:block;width:190px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td>
    <td class="tr-col" valign="middle" align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#475569"><span class="tr-hide">Service administration<br>Dakar, Sénégal</span></td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:24px 32px 0 32px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f1f5f9" style="background:#f1f5f9;border-left:4px solid #0f2a4a">
   <tr><td style="padding:14px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#0f172a"><strong>Objet :</strong> {{SUJET}}</td></tr>
  </table>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:28px 32px 10px 32px">
  {{CONTENU}}
  <p style="margin:24px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0f172a">Veuillez agréer nos salutations distinguées.<br><strong>La Direction de TerangaResto</strong></p>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 32px 0 32px" class="tr-px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#d6dde6" style="height:1px;font-size:0;line-height:0;background:#d6dde6">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:16px 32px 26px 32px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;color:#64748b">
  TerangaResto — plateforme numérique pour les restaurants · <a href="{{SITE}}" style="color:#0f2a4a">www.terangaresto.com</a> · terangaresto221@gmail.com<br>Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br>© {{ANNEE}} TerangaResto. Document d'information, merci de le conserver.
</td></tr>
<tr><td bgcolor="#0f2a4a" height="6" style="background:#0f2a4a;height:6px;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:0 0 24px 0"></td></tr>
</table>
</td></tr></table></body></html>$m3$, $m3$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#1e293b-->
<!--tr-a: color:#0f2a4a;text-decoration:underline-->
<body style="margin:0;padding:0;background:#e8ecf1;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#e8ecf1;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#e8ecf1" style="background:#e8ecf1;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="620" cellspacing="0" cellpadding="0" border="0" style="width:620px;max-width:620px;border-collapse:collapse">
<tr><td style="padding:24px 0 0 0"></td></tr>
<tr><td bgcolor="#0f2a4a" style="background:#0f2a4a;padding:10px 32px;font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#cbd5e1" class="tr-px">Communication officielle · TerangaResto</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:26px 32px 22px 32px;border-bottom:1px solid #d6dde6">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
    <td class="tr-col" valign="middle"><img src="{{LOGO_HORIZONTAL}}" width="190" height="60" alt="TerangaResto" style="display:block;width:190px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td>
    <td class="tr-col" valign="middle" align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#475569"><span class="tr-hide">Service administration<br>Dakar, Sénégal</span></td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:24px 32px 0 32px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f1f5f9" style="background:#f1f5f9;border-left:4px solid #0f2a4a">
   <tr><td style="padding:14px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#0f172a"><strong>Objet :</strong> {{SUJET}}</td></tr>
  </table>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:28px 32px 10px 32px">
  {{CONTENU}}
  <p style="margin:24px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0f172a">Veuillez agréer nos salutations distinguées.<br><strong>La Direction de TerangaResto</strong></p>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:30px 32px 0 32px" class="tr-px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#d6dde6" style="height:1px;font-size:0;line-height:0;background:#d6dde6">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:16px 32px 26px 32px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;color:#64748b">
  TerangaResto — plateforme numérique pour les restaurants · <a href="{{SITE}}" style="color:#0f2a4a">www.terangaresto.com</a> · terangaresto221@gmail.com<br>Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br>© {{ANNEE}} TerangaResto. Document d'information, merci de le conserver.
</td></tr>
<tr><td bgcolor="#0f2a4a" height="6" style="background:#0f2a4a;height:6px;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:0 0 24px 0"></td></tr>
</table>
</td></tr></table></body></html>$m3$, 4)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('vitrine', 'Vitrine', 'Bandeau rouge vif façon affiche, bouton d''action et trois cartes « atouts ». Pour présenter une offre ou une nouveauté.', 'Commercial · promotionnel', 'predefini', $m4$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:Verdana,Geneva,sans-serif;font-size:15px;line-height:1.7;color:#374151-->
<!--tr-a: color:#dc2626;text-decoration:underline;font-weight:bold-->
<body style="margin:0;padding:0;background:#fff1e6;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#fff1e6;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fff1e6" style="background:#fff1e6;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td align="center" style="padding:22px 20px 18px 20px"><img src="{{LOGO_HORIZONTAL}}" width="200" height="63" alt="TerangaResto" style="display:block;width:200px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr>
<tr><td bgcolor="#dc2626" align="center" class="tr-px" style="background:#dc2626;border-radius:22px 22px 0 0;padding:40px 36px 36px 36px">
  <p style="margin:0 0 12px 0;font-family:Verdana,Geneva,sans-serif;font-size:12px;font-weight:bold;letter-spacing:3px;color:#fde68a">NOUVEAU · À DÉCOUVRIR</p>
  <h1 class="tr-h1" style="margin:0;font-family:'Arial Black',Arial,sans-serif;font-size:36px;line-height:1.1;color:#ffffff">{{SUJET}}</h1>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:34px 40px 12px 40px">{{CONTENU}}</td></tr>
<tr><td bgcolor="#ffffff" align="center" style="background:#ffffff;padding:6px 40px 36px 40px;border-radius:0 0 22px 22px">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#f59e0b" style="background:#f59e0b;border-radius:12px"><a href="{{SITE}}" style="display:inline-block;padding:16px 34px;font-family:Verdana,Geneva,sans-serif;font-size:15px;font-weight:bold;color:#1f1300;text-decoration:none">Découvrir maintenant</a></td></tr></table>
</td></tr>
<tr><td style="padding:28px 12px 4px 12px"><p style="margin:0 8px 14px 8px;font-family:Verdana,Geneva,sans-serif;font-size:13px;font-weight:bold;color:#9a3412;text-transform:uppercase;letter-spacing:2px">Pourquoi TerangaResto</p>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" width="33%" valign="top" style="padding:0 8px 16px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid #dc2626">
       <tr><td style="padding:18px 16px;font-family:Verdana,Geneva,sans-serif"><p style="margin:0 0 6px 0;font-size:14px;font-weight:bold;color:#1f2937">Votre site</p><p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280">Une vitrine moderne à votre image, prête en quelques minutes.</p></td></tr></table></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 8px 16px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid #f59e0b">
       <tr><td style="padding:18px 16px;font-family:Verdana,Geneva,sans-serif"><p style="margin:0 0 6px 0;font-size:14px;font-weight:bold;color:#1f2937">Vos commandes</p><p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280">Commandes et réservations reçues en direct dans votre espace.</p></td></tr></table></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 8px 16px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid #16a34a">
       <tr><td style="padding:18px 16px;font-family:Verdana,Geneva,sans-serif"><p style="margin:0 0 6px 0;font-size:14px;font-weight:bold;color:#1f2937">Votre QR code</p><p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280">Votre carte accessible à table, sur tous les téléphones.</p></td></tr></table></td>
  </tr></table></td></tr>
<tr><td align="center" class="tr-px" style="padding:18px 30px 36px 30px;font-family:Verdana,Geneva,sans-serif;font-size:11px;line-height:1.7;color:#9a7b66">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#dc2626">terangaresto.com</a> · © {{ANNEE}} TerangaResto</td></tr>
</table>
</td></tr></table></body></html>$m4$, $m4$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:Verdana,Geneva,sans-serif;font-size:15px;line-height:1.7;color:#374151-->
<!--tr-a: color:#dc2626;text-decoration:underline;font-weight:bold-->
<body style="margin:0;padding:0;background:#fff1e6;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#fff1e6;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fff1e6" style="background:#fff1e6;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td align="center" style="padding:22px 20px 18px 20px"><img src="{{LOGO_HORIZONTAL}}" width="200" height="63" alt="TerangaResto" style="display:block;width:200px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr>
<tr><td bgcolor="#dc2626" align="center" class="tr-px" style="background:#dc2626;border-radius:22px 22px 0 0;padding:40px 36px 36px 36px">
  <p style="margin:0 0 12px 0;font-family:Verdana,Geneva,sans-serif;font-size:12px;font-weight:bold;letter-spacing:3px;color:#fde68a">NOUVEAU · À DÉCOUVRIR</p>
  <h1 class="tr-h1" style="margin:0;font-family:'Arial Black',Arial,sans-serif;font-size:36px;line-height:1.1;color:#ffffff">{{SUJET}}</h1>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:34px 40px 12px 40px">{{CONTENU}}</td></tr>
<tr><td bgcolor="#ffffff" align="center" style="background:#ffffff;padding:6px 40px 36px 40px;border-radius:0 0 22px 22px">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#f59e0b" style="background:#f59e0b;border-radius:12px"><a href="{{SITE}}" style="display:inline-block;padding:16px 34px;font-family:Verdana,Geneva,sans-serif;font-size:15px;font-weight:bold;color:#1f1300;text-decoration:none">Découvrir maintenant</a></td></tr></table>
</td></tr>
<tr><td style="padding:28px 12px 4px 12px"><p style="margin:0 8px 14px 8px;font-family:Verdana,Geneva,sans-serif;font-size:13px;font-weight:bold;color:#9a3412;text-transform:uppercase;letter-spacing:2px">Pourquoi TerangaResto</p>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" width="33%" valign="top" style="padding:0 8px 16px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid #dc2626">
       <tr><td style="padding:18px 16px;font-family:Verdana,Geneva,sans-serif"><p style="margin:0 0 6px 0;font-size:14px;font-weight:bold;color:#1f2937">Votre site</p><p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280">Une vitrine moderne à votre image, prête en quelques minutes.</p></td></tr></table></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 8px 16px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid #f59e0b">
       <tr><td style="padding:18px 16px;font-family:Verdana,Geneva,sans-serif"><p style="margin:0 0 6px 0;font-size:14px;font-weight:bold;color:#1f2937">Vos commandes</p><p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280">Commandes et réservations reçues en direct dans votre espace.</p></td></tr></table></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 8px 16px 8px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-radius:14px;border-top:4px solid #16a34a">
       <tr><td style="padding:18px 16px;font-family:Verdana,Geneva,sans-serif"><p style="margin:0 0 6px 0;font-size:14px;font-weight:bold;color:#1f2937">Votre QR code</p><p style="margin:0;font-size:12px;line-height:1.6;color:#6b7280">Votre carte accessible à table, sur tous les téléphones.</p></td></tr></table></td>
  </tr></table></td></tr>
<tr><td align="center" class="tr-px" style="padding:18px 30px 36px 30px;font-family:Verdana,Geneva,sans-serif;font-size:11px;line-height:1.7;color:#9a7b66">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#dc2626">terangaresto.com</a> · © {{ANNEE}} TerangaResto</td></tr>
</table>
</td></tr></table></body></html>$m4$, 5)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('alerte', 'Annonce importante', 'Bandeau ambré « Annonce importante », message encadré et contour marqué. Pour une information à ne pas manquer (incident, changement, échéance).', 'Annonce · urgence', 'predefini', $m5$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 16px 0;font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.65;color:#1f2937-->
<!--tr-a: color:#b45309;text-decoration:underline;font-weight:bold-->
<body style="margin:0;padding:0;background:#f3f4f6;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f3f4f6;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f3f4f6" style="background:#f3f4f6;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td style="padding:26px 0 12px 0" align="left" class="tr-px"><img src="{{LOGO_ICONE}}" width="48" height="48" alt="TerangaResto" style="display:block;width:48px;height:48px;border:0;outline:none"></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:2px solid #f59e0b;border-radius:12px">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
  <tr><td bgcolor="#f59e0b" class="tr-px" style="background:#f59e0b;padding:14px 28px;border-radius:10px 10px 0 0;font-family:Tahoma,Arial,sans-serif;font-size:13px;font-weight:bold;letter-spacing:2px;color:#111827">&#9888;&nbsp; ANNONCE IMPORTANTE</td></tr>
  <tr><td class="tr-px" style="padding:28px 28px 6px 28px"><h1 class="tr-h1" style="margin:0;font-family:Tahoma,Arial,sans-serif;font-size:26px;line-height:1.25;color:#111827">{{SUJET}}</h1></td></tr>
  <tr><td class="tr-px" style="padding:20px 28px 8px 28px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fffbeb" style="background:#fffbeb;border-left:5px solid #f59e0b"><tr><td style="padding:20px 22px 4px 22px">{{CONTENU}}</td></tr></table>
  </td></tr>
  <tr><td class="tr-px" style="padding:18px 28px 28px 28px;font-family:Tahoma,Arial,sans-serif;font-size:14px;line-height:1.6;color:#374151">Une question ? Répondez directement à cet e-mail, notre équipe vous répondra.<br><strong>L'équipe TerangaResto</strong></td></tr>
 </table>
</td></tr>
<tr><td class="tr-px" style="padding:20px 8px 34px 8px;font-family:Tahoma,Arial,sans-serif;font-size:11px;line-height:1.7;color:#6b7280">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#6b7280">terangaresto.com</a> · © {{ANNEE}} TerangaResto</td></tr>
</table>
</td></tr></table></body></html>$m5$, $m5$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 16px 0;font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.65;color:#1f2937-->
<!--tr-a: color:#b45309;text-decoration:underline;font-weight:bold-->
<body style="margin:0;padding:0;background:#f3f4f6;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f3f4f6;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f3f4f6" style="background:#f3f4f6;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td style="padding:26px 0 12px 0" align="left" class="tr-px"><img src="{{LOGO_ICONE}}" width="48" height="48" alt="TerangaResto" style="display:block;width:48px;height:48px;border:0;outline:none"></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:2px solid #f59e0b;border-radius:12px">
 <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
  <tr><td bgcolor="#f59e0b" class="tr-px" style="background:#f59e0b;padding:14px 28px;border-radius:10px 10px 0 0;font-family:Tahoma,Arial,sans-serif;font-size:13px;font-weight:bold;letter-spacing:2px;color:#111827">&#9888;&nbsp; ANNONCE IMPORTANTE</td></tr>
  <tr><td class="tr-px" style="padding:28px 28px 6px 28px"><h1 class="tr-h1" style="margin:0;font-family:Tahoma,Arial,sans-serif;font-size:26px;line-height:1.25;color:#111827">{{SUJET}}</h1></td></tr>
  <tr><td class="tr-px" style="padding:20px 28px 8px 28px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fffbeb" style="background:#fffbeb;border-left:5px solid #f59e0b"><tr><td style="padding:20px 22px 4px 22px">{{CONTENU}}</td></tr></table>
  </td></tr>
  <tr><td class="tr-px" style="padding:18px 28px 28px 28px;font-family:Tahoma,Arial,sans-serif;font-size:14px;line-height:1.6;color:#374151">Une question ? Répondez directement à cet e-mail, notre équipe vous répondra.<br><strong>L'équipe TerangaResto</strong></td></tr>
 </table>
</td></tr>
<tr><td class="tr-px" style="padding:20px 8px 34px 8px;font-family:Tahoma,Arial,sans-serif;font-size:11px;line-height:1.7;color:#6b7280">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#6b7280">terangaresto.com</a> · © {{ANNEE}} TerangaResto</td></tr>
</table>
</td></tr></table></body></html>$m5$, 6)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('teranga', 'Teranga', 'Bandes vert-jaune-rouge, fond crème et pastilles colorées : un modèle joyeux et accueillant aux couleurs du Sénégal.', 'Coloré · chaleureux', 'predefini', $m6$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:16px;line-height:1.7;color:#44403c-->
<!--tr-a: color:#15803d;text-decoration:underline;font-weight:bold-->
<body style="margin:0;padding:0;background:#fdf6e3;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#fdf6e3;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fdf6e3" style="background:#fdf6e3;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td style="padding:22px 0 0 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td width="33%" height="8" bgcolor="#15803d" style="height:8px;background:#15803d;font-size:0;line-height:0">&nbsp;</td><td width="34%" height="8" bgcolor="#facc15" style="height:8px;background:#facc15;font-size:0;line-height:0">&nbsp;</td><td width="33%" height="8" bgcolor="#dc2626" style="height:8px;background:#dc2626;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" align="center" style="background:#ffffff;padding:30px 30px 8px 30px"><img src="{{LOGO_HORIZONTAL}}" width="240" height="76" alt="TerangaResto" style="display:block;width:240px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr>
<tr><td bgcolor="#ffffff" align="center" class="tr-px" style="background:#ffffff;padding:18px 40px 6px 40px">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#dcfce7" style="background:#dcfce7;border-radius:999px;padding:6px 16px;font-family:'Trebuchet MS',Arial,sans-serif;font-size:12px;font-weight:bold;color:#15803d">Dalal ak jamm · Bienvenue</td></tr></table>
  <h1 class="tr-h1" style="margin:18px 0 0 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:30px;line-height:1.2;color:#7c2d12">{{SUJET}}</h1>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:26px 44px 14px 44px">{{CONTENU}}</td></tr>
<tr><td bgcolor="#ffffff" align="center" style="background:#ffffff;padding:6px 40px 34px 40px">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
   <td width="14" height="14" bgcolor="#15803d" style="width:14px;height:14px;border-radius:7px;background:#15803d;font-size:0">&nbsp;</td><td width="10"></td>
   <td width="14" height="14" bgcolor="#facc15" style="width:14px;height:14px;border-radius:7px;background:#facc15;font-size:0">&nbsp;</td><td width="10"></td>
   <td width="14" height="14" bgcolor="#dc2626" style="width:14px;height:14px;border-radius:7px;background:#dc2626;font-size:0">&nbsp;</td></tr></table>
  <p style="margin:14px 0 0 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:15px;font-weight:bold;color:#7c2d12">Avec toute notre teranga,<br>l'équipe TerangaResto</p>
</td></tr>
<tr><td><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td width="33%" height="8" bgcolor="#15803d" style="height:8px;background:#15803d;font-size:0;line-height:0">&nbsp;</td><td width="34%" height="8" bgcolor="#facc15" style="height:8px;background:#facc15;font-size:0;line-height:0">&nbsp;</td><td width="33%" height="8" bgcolor="#dc2626" style="height:8px;background:#dc2626;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
<tr><td align="center" class="tr-px" style="padding:20px 30px 34px 30px;font-family:'Trebuchet MS',Arial,sans-serif;font-size:11px;line-height:1.7;color:#92764a">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#15803d">terangaresto.com</a> · © {{ANNEE}}</td></tr>
</table>
</td></tr></table></body></html>$m6$, $m6$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:16px;line-height:1.7;color:#44403c-->
<!--tr-a: color:#15803d;text-decoration:underline;font-weight:bold-->
<body style="margin:0;padding:0;background:#fdf6e3;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#fdf6e3;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#fdf6e3" style="background:#fdf6e3;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td style="padding:22px 0 0 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td width="33%" height="8" bgcolor="#15803d" style="height:8px;background:#15803d;font-size:0;line-height:0">&nbsp;</td><td width="34%" height="8" bgcolor="#facc15" style="height:8px;background:#facc15;font-size:0;line-height:0">&nbsp;</td><td width="33%" height="8" bgcolor="#dc2626" style="height:8px;background:#dc2626;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" align="center" style="background:#ffffff;padding:30px 30px 8px 30px"><img src="{{LOGO_HORIZONTAL}}" width="240" height="76" alt="TerangaResto" style="display:block;width:240px;max-width:100%;height:auto;border:0;outline:none;text-decoration:none"></td></tr>
<tr><td bgcolor="#ffffff" align="center" class="tr-px" style="background:#ffffff;padding:18px 40px 6px 40px">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#dcfce7" style="background:#dcfce7;border-radius:999px;padding:6px 16px;font-family:'Trebuchet MS',Arial,sans-serif;font-size:12px;font-weight:bold;color:#15803d">Dalal ak jamm · Bienvenue</td></tr></table>
  <h1 class="tr-h1" style="margin:18px 0 0 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:30px;line-height:1.2;color:#7c2d12">{{SUJET}}</h1>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:26px 44px 14px 44px">{{CONTENU}}</td></tr>
<tr><td bgcolor="#ffffff" align="center" style="background:#ffffff;padding:6px 40px 34px 40px">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
   <td width="14" height="14" bgcolor="#15803d" style="width:14px;height:14px;border-radius:7px;background:#15803d;font-size:0">&nbsp;</td><td width="10"></td>
   <td width="14" height="14" bgcolor="#facc15" style="width:14px;height:14px;border-radius:7px;background:#facc15;font-size:0">&nbsp;</td><td width="10"></td>
   <td width="14" height="14" bgcolor="#dc2626" style="width:14px;height:14px;border-radius:7px;background:#dc2626;font-size:0">&nbsp;</td></tr></table>
  <p style="margin:14px 0 0 0;font-family:'Trebuchet MS',Arial,sans-serif;font-size:15px;font-weight:bold;color:#7c2d12">Avec toute notre teranga,<br>l'équipe TerangaResto</p>
</td></tr>
<tr><td><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td width="33%" height="8" bgcolor="#15803d" style="height:8px;background:#15803d;font-size:0;line-height:0">&nbsp;</td><td width="34%" height="8" bgcolor="#facc15" style="height:8px;background:#facc15;font-size:0;line-height:0">&nbsp;</td><td width="33%" height="8" bgcolor="#dc2626" style="height:8px;background:#dc2626;font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>
<tr><td align="center" class="tr-px" style="padding:20px 30px 34px 30px;font-family:'Trebuchet MS',Arial,sans-serif;font-size:11px;line-height:1.7;color:#92764a">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br><a href="{{SITE}}" style="color:#15803d">terangaresto.com</a> · © {{ANNEE}}</td></tr>
</table>
</td></tr></table></body></html>$m6$, 7)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('gazette', 'Gazette', 'Lettre d''information façon magazine : bandeau titre, édition datée, article principal puis trois rubriques en colonnes et pied complet.', 'Sophistiqué · plusieurs sections', 'predefini', $m7$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.75;color:#374151-->
<!--tr-a: color:#b45309;text-decoration:underline-->
<body style="margin:0;padding:0;background:#f5f3ef;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f5f3ef;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f5f3ef" style="background:#f5f3ef;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="640" cellspacing="0" cellpadding="0" border="0" style="width:640px;max-width:640px;border-collapse:collapse">
<tr><td style="padding:24px 0 0 0"></td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:24px 36px 14px 36px;border-bottom:3px double #1f2937">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" valign="bottom" style="font-family:Georgia,serif"><p style="margin:0;font-size:32px;line-height:1;color:#111827;letter-spacing:-0.5px">La Lettre</p><p style="margin:6px 0 0 0;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#6b7280">TerangaResto · Édition {{ANNEE}}</p></td>
   <td class="tr-col" valign="bottom" align="right"><img src="{{LOGO_ICONE}}" width="64" height="64" alt="TerangaResto" style="display:block;width:64px;height:64px;border:0;outline:none"></td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:30px 36px 6px 36px">
  <p style="margin:0 0 10px 0;font-family:Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#b45309">À la une</p>
  <h1 class="tr-h1" style="margin:0 0 20px 0;font-family:Georgia,serif;font-size:30px;line-height:1.2;font-weight:normal;color:#111827">{{SUJET}}</h1>
  {{CONTENU}}
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:18px 36px 4px 36px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#e5e7eb" style="height:1px;font-size:0;line-height:0;background:#e5e7eb">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:22px 26px 10px 26px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" width="33%" valign="top" style="padding:0 10px 18px 10px;font-family:Georgia,serif">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b45309">Votre vitrine</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563">Site, carte et photos se mettent à jour en direct depuis votre espace.</p></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 10px 18px 10px;font-family:Georgia,serif">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b45309">Vos clients</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563">Commandes, réservations et paiements réunis au même endroit.</p></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 10px 18px 10px;font-family:Georgia,serif">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b45309">Notre équipe</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563">Une question ? Répondez à cet e-mail : nous vous lisons.</p></td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#111827" class="tr-px" style="background:#111827;padding:24px 36px;font-family:Arial,sans-serif;font-size:11px;line-height:1.7;color:#9ca3af">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" valign="top" style="font-family:Georgia,serif;font-size:16px;color:#ffffff">TerangaResto<br><span style="font-family:Arial,sans-serif;font-size:11px;color:#f59e0b">La teranga dans votre assiette</span></td>
   <td class="tr-col" valign="top" align="right" style="font-family:Arial,sans-serif;font-size:11px;line-height:1.7;color:#9ca3af"><a href="{{SITE}}" style="color:#ffffff">terangaresto.com</a><br>Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».</td>
  </tr></table>
</td></tr>
<tr><td style="padding:0 0 24px 0"></td></tr>
</table>
</td></tr></table></body></html>$m7$, $m7$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.75;color:#374151-->
<!--tr-a: color:#b45309;text-decoration:underline-->
<body style="margin:0;padding:0;background:#f5f3ef;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#f5f3ef;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#f5f3ef" style="background:#f5f3ef;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="640" cellspacing="0" cellpadding="0" border="0" style="width:640px;max-width:640px;border-collapse:collapse">
<tr><td style="padding:24px 0 0 0"></td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:24px 36px 14px 36px;border-bottom:3px double #1f2937">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" valign="bottom" style="font-family:Georgia,serif"><p style="margin:0;font-size:32px;line-height:1;color:#111827;letter-spacing:-0.5px">La Lettre</p><p style="margin:6px 0 0 0;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#6b7280">TerangaResto · Édition {{ANNEE}}</p></td>
   <td class="tr-col" valign="bottom" align="right"><img src="{{LOGO_ICONE}}" width="64" height="64" alt="TerangaResto" style="display:block;width:64px;height:64px;border:0;outline:none"></td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:30px 36px 6px 36px">
  <p style="margin:0 0 10px 0;font-family:Arial,sans-serif;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#b45309">À la une</p>
  <h1 class="tr-h1" style="margin:0 0 20px 0;font-family:Georgia,serif;font-size:30px;line-height:1.2;font-weight:normal;color:#111827">{{SUJET}}</h1>
  {{CONTENU}}
</td></tr>
<tr><td bgcolor="#ffffff" class="tr-px" style="background:#ffffff;padding:18px 36px 4px 36px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td height="1" bgcolor="#e5e7eb" style="height:1px;font-size:0;line-height:0;background:#e5e7eb">&nbsp;</td></tr></table></td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;padding:22px 26px 10px 26px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" width="33%" valign="top" style="padding:0 10px 18px 10px;font-family:Georgia,serif">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b45309">Votre vitrine</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563">Site, carte et photos se mettent à jour en direct depuis votre espace.</p></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 10px 18px 10px;font-family:Georgia,serif">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b45309">Vos clients</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563">Commandes, réservations et paiements réunis au même endroit.</p></td>
   <td class="tr-col" width="33%" valign="top" style="padding:0 10px 18px 10px;font-family:Georgia,serif">
      <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b45309">Notre équipe</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#4b5563">Une question ? Répondez à cet e-mail : nous vous lisons.</p></td>
  </tr></table>
</td></tr>
<tr><td bgcolor="#111827" class="tr-px" style="background:#111827;padding:24px 36px;font-family:Arial,sans-serif;font-size:11px;line-height:1.7;color:#9ca3af">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
   <td class="tr-col" valign="top" style="font-family:Georgia,serif;font-size:16px;color:#ffffff">TerangaResto<br><span style="font-family:Arial,sans-serif;font-size:11px;color:#f59e0b">La teranga dans votre assiette</span></td>
   <td class="tr-col" valign="top" align="right" style="font-family:Arial,sans-serif;font-size:11px;line-height:1.7;color:#9ca3af"><a href="{{SITE}}" style="color:#ffffff">terangaresto.com</a><br>Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».</td>
  </tr></table>
</td></tr>
<tr><td style="padding:0 0 24px 0"></td></tr>
</table>
</td></tr></table></body></html>$m7$, 8)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('lettre', 'Lettre', 'Aucun bandeau : un courrier sobre, comme écrit à la main par l''équipe. Idéal pour un message direct et humain.', 'Très simple · personnel', 'predefini', $m8$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.7;color:#2b2b2b-->
<!--tr-a: color:#2b2b2b;text-decoration:underline-->
<body style="margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="540" cellspacing="0" cellpadding="0" border="0" style="width:540px;max-width:540px;border-collapse:collapse">
<tr><td class="tr-px" style="padding:40px 20px 6px 20px;font-family:Georgia,'Times New Roman',serif;font-size:13px;color:#6b6b6b">TerangaResto — Dakar</td></tr>
<tr><td class="tr-px" style="padding:24px 20px 4px 20px"><p style="margin:0 0 22px 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:bold;color:#222222">{{SUJET}}</p>{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:10px 20px 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.6;color:#222222">Bien cordialement,<br>L'équipe TerangaResto</td></tr>
<tr><td class="tr-px" style="padding:40px 20px 40px 20px;font-family:Georgia,serif;font-size:11px;line-height:1.6;color:#9b9b9b">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ». · <a href="{{SITE}}" style="color:#9b9b9b">terangaresto.com</a></td></tr>
</table>
</td></tr></table></body></html>$m8$, $m8$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.7;color:#2b2b2b-->
<!--tr-a: color:#2b2b2b;text-decoration:underline-->
<body style="margin:0;padding:0;background:#ffffff;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="background:#ffffff;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="540" cellspacing="0" cellpadding="0" border="0" style="width:540px;max-width:540px;border-collapse:collapse">
<tr><td class="tr-px" style="padding:40px 20px 6px 20px;font-family:Georgia,'Times New Roman',serif;font-size:13px;color:#6b6b6b">TerangaResto — Dakar</td></tr>
<tr><td class="tr-px" style="padding:24px 20px 4px 20px"><p style="margin:0 0 22px 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:bold;color:#222222">{{SUJET}}</p>{{CONTENU}}</td></tr>
<tr><td class="tr-px" style="padding:10px 20px 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.6;color:#222222">Bien cordialement,<br>L'équipe TerangaResto</td></tr>
<tr><td class="tr-px" style="padding:40px 20px 40px 20px;font-family:Georgia,serif;font-size:11px;line-height:1.6;color:#9b9b9b">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ». · <a href="{{SITE}}" style="color:#9b9b9b">terangaresto.com</a></td></tr>
</table>
</td></tr></table></body></html>$m8$, 9)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
insert into public.tr_admin_modeles_email (cle, nom, description, style, categorie, html, html_origine, ordre)
values ('nuit', 'Nuit', 'Fond nuit, carte graphite et accents orange lumineux, pictogramme du logo mis en valeur. Un rendu haut de gamme et contemporain.', 'Sombre · premium', 'predefini', $m9$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.75;color:#cbd5e1-->
<!--tr-a: color:#fb923c;text-decoration:underline-->
<body style="margin:0;padding:0;background:#0b0f19;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#0b0f19;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0b0f19" style="background:#0b0f19;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td align="center" style="padding:40px 20px 24px 20px"><img src="{{LOGO_ICONE}}" width="84" height="84" alt="TerangaResto" style="display:block;width:84px;height:84px;border:0;outline:none"></td></tr>
<tr><td bgcolor="#151b2b" class="tr-px" style="background:#151b2b;border:1px solid #273049;border-radius:20px;padding:40px 44px 34px 44px">
  <p style="margin:0 0 14px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:#fb923c">TerangaResto</p>
  <h1 class="tr-h1" style="margin:0 0 24px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:30px;line-height:1.2;font-weight:700;color:#f8fafc">{{SUJET}}</h1>
  {{CONTENU}}
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:12px"><tr><td style="border:1px solid #fb923c;border-radius:10px"><a href="{{SITE}}" style="display:inline-block;padding:12px 22px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:600;color:#fb923c;text-decoration:none">terangaresto.com</a></td></tr></table>
</td></tr>
<tr><td align="center" class="tr-px" style="padding:26px 30px 40px 30px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:11px;line-height:1.7;color:#64748b">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br>© {{ANNEE}} TerangaResto · Dakar, Sénégal</td></tr>
</table>
</td></tr></table></body></html>$m9$, $m9$<!doctype html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>{{SUJET}}</title><style>
@media only screen and (max-width:620px){.tr-w{width:100%!important;max-width:100%!important}.tr-px{padding-left:22px!important;padding-right:22px!important}
.tr-col{display:block!important;width:100%!important;box-sizing:border-box}.tr-h1{font-size:26px!important;line-height:1.2!important}.tr-hide{display:none!important}.tr-center{text-align:center!important}}
a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}
</style></head>
<!--tr-p: margin:0 0 18px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.75;color:#cbd5e1-->
<!--tr-a: color:#fb923c;text-decoration:underline-->
<body style="margin:0;padding:0;background:#0b0f19;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#0b0f19;opacity:0">{{APERCU}}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#0b0f19" style="background:#0b0f19;border-collapse:collapse"><tr><td align="center" style="padding:0">

<table role="presentation" class="tr-w" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;border-collapse:collapse">
<tr><td align="center" style="padding:40px 20px 24px 20px"><img src="{{LOGO_ICONE}}" width="84" height="84" alt="TerangaResto" style="display:block;width:84px;height:84px;border:0;outline:none"></td></tr>
<tr><td bgcolor="#151b2b" class="tr-px" style="background:#151b2b;border:1px solid #273049;border-radius:20px;padding:40px 44px 34px 44px">
  <p style="margin:0 0 14px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:#fb923c">TerangaResto</p>
  <h1 class="tr-h1" style="margin:0 0 24px 0;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:30px;line-height:1.2;font-weight:700;color:#f8fafc">{{SUJET}}</h1>
  {{CONTENU}}
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:12px"><tr><td style="border:1px solid #fb923c;border-radius:10px"><a href="{{SITE}}" style="display:inline-block;padding:12px 22px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:600;color:#fb923c;text-decoration:none">terangaresto.com</a></td></tr></table>
</td></tr>
<tr><td align="center" class="tr-px" style="padding:26px 30px 40px 30px;font-family:'Segoe UI',Roboto,Arial,sans-serif;font-size:11px;line-height:1.7;color:#64748b">Vous recevez ce message parce que vous utilisez TerangaResto. Pour ne plus recevoir ces informations, répondez simplement « STOP ».<br>© {{ANNEE}} TerangaResto · Dakar, Sénégal</td></tr>
</table>
</td></tr></table></body></html>$m9$, 10)
on conflict (cle) do update set nom = excluded.nom, description = excluded.description, style = excluded.style, ordre = excluded.ordre,
  html = case when public.tr_admin_modeles_email.html = public.tr_admin_modeles_email.html_origine then excluded.html else public.tr_admin_modeles_email.html end,
  html_origine = excluded.html_origine;
