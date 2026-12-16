-- TerangaResto — captures (images réelles) des thèmes, générées à l'avance.
-- Migration ADDITIVE : une colonne, une table de demandes, trois fonctions. Aucune donnée existante modifiée ni supprimée.
-- Retour arrière : drop function tr_theme_images(); drop function tr_admin_theme_captures_demander(uuid);
--                  drop function tr__theme_captures_a_faire(text, boolean, int); drop table tr_theme_captures_demandes;
--                  alter table tr_theme_versions drop column captures;
alter table public.tr_theme_versions add column if not exists captures jsonb;
comment on column public.tr_theme_versions.captures is
  'Images WebP du rendu réel de la version (générées par .github/workflows/captures-themes.yml via la fonction Edge tr-theme-captures) : {base, fichiers{d480,d800,d1280,m360,m720}, empreinte, moteur, le}.';

create table if not exists public.tr_theme_captures_demandes (
  version_id bigint primary key references public.tr_theme_versions(id) on delete cascade,
  demande_le timestamptz not null default now(),
  demande_par uuid
);
alter table public.tr_theme_captures_demandes enable row level security;  -- aucune politique : accès par fonctions uniquement
revoke all on public.tr_theme_captures_demandes from anon, authenticated;

-- Images des thèmes pour la boutique et l'administration (adresses publiques seulement, aucune définition).
create or replace function public.tr_theme_images()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare admin boolean := public.tr_est_admin_plateforme(); r jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  select coalesce(jsonb_object_agg(t.id::text, jsonb_strip_nulls(jsonb_build_object(
           'publiee', vp.captures,
           'test', case when admin then vt.captures end,
           'publiee_manquante', case when admin and vp.id is not null and vp.captures is null then true end,
           'test_manquante', case when admin and vt.id is not null and vt.captures is null then true end,
           'demande', case when admin then (select max(d.demande_le) from public.tr_theme_captures_demandes d where d.version_id in (vp.id, vt.id)) end))), '{}'::jsonb)
    into r
    from public.tr_themes t
    left join public.tr_theme_versions vp on vp.id = t.version_publiee_id
    left join public.tr_theme_versions vt on vt.id = t.version_test_id
   where admin or (t.statut = 'publie' and vp.id is not null);
  return r;
end $$;
revoke all on function public.tr_theme_images() from public, anon;
grant execute on function public.tr_theme_images() to authenticated;

-- Administration : demander la régénération des images d'un thème (versions publiée et de test).
create or replace function public.tr_admin_theme_captures_demander(p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tr_themes; n int;
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  select * into t from public.tr_themes where id = p_theme;
  if not found then raise exception 'Thème introuvable.' using errcode = 'P0002'; end if;
  insert into public.tr_theme_captures_demandes (version_id, demande_le, demande_par)
  select v, now(), auth.uid() from unnest(array[t.version_publiee_id, t.version_test_id]) v where v is not null
  on conflict (version_id) do update set demande_le = excluded.demande_le, demande_par = excluded.demande_par;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'versions', n, 'demande_le', now());
end $$;
revoke all on function public.tr_admin_theme_captures_demander(uuid) from public, anon;
grant execute on function public.tr_admin_theme_captures_demander(uuid) to authenticated;

-- Liste de travail du générateur (appelée UNIQUEMENT par la fonction Edge avec la clé de service, jamais par le navigateur).
create or replace function public.tr__theme_captures_a_faire(p_moteur text, p_tous boolean default false, p_limite int default 40)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'nom'), '[]'::jsonb) from (
    select jsonb_build_object('theme_id', t.id, 'nom', t.nom, 'version_id', v.id, 'numero', v.numero, 'etat', v.etat,
             'empreinte', v.empreinte, 'definition', v.definition, 'css', v.css) x
      from public.tr_themes t
      join public.tr_theme_versions v on v.id in (t.version_publiee_id, t.version_test_id)
     where t.statut <> 'archive'
       and (p_tous or v.captures is null
            or v.captures->>'empreinte' is distinct from coalesce(v.empreinte, '')
            or v.captures->>'moteur' is distinct from p_moteur
            or exists (select 1 from public.tr_theme_captures_demandes d where d.version_id = v.id and d.demande_le > (v.captures->>'le')::timestamptz))
     limit greatest(1, least(p_limite, 100))) s;
$$;
revoke all on function public.tr__theme_captures_a_faire(text, boolean, int) from public, anon, authenticated;
