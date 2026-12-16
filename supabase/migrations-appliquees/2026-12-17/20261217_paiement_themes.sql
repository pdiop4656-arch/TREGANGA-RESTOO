-- =====================================================================
-- Paiement PayTech des thèmes payants — totalement séparé des abonnements.
--   * Table dédiée tr_theme_paiements (références « THM-… »), jamais lue par paytech-webhook (abonnements).
--   * Le droit d'utiliser un thème payant n'existe qu'après confirmation serveur d'une IPN authentifiée
--     (tr_theme_paiement_finaliser, réservé au service).
--   * Double clic : une seule tentative ouverte par achat ; la même URL PayTech est renvoyée.
-- Retour : 20261217_paiement_themes.retour.sql
-- =====================================================================

create table if not exists public.tr_theme_paiements (
  id bigint generated always as identity primary key,
  achat_id uuid not null,
  theme_id uuid not null,
  restaurant_id uuid not null,
  ref_commande text not null unique check (ref_commande ~ '^THM-[A-Z0-9]{6,40}$'),
  montant_fcfa int not null check (montant_fcfa > 0),
  etat text not null default 'cree' check (etat in ('cree', 'envoye', 'indetermine', 'rejete', 'echoue', 'confirme', 'a_rapprocher')),
  paytech_token text,
  redirect_url text,
  erreur text,
  demande_par uuid,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  ipn_recue_le timestamptz,
  ipn_nombre int not null default 0
);
create index if not exists tr_theme_paiements_achat_idx on public.tr_theme_paiements (achat_id, id desc);
alter table public.tr_theme_paiements enable row level security;
revoke all on public.tr_theme_paiements from anon, authenticated;

-- Un paiement n'est jamais effacé (traçabilité financière).
create or replace function public.tr__theme_paiement_non_supprimable() returns trigger language plpgsql as $$
begin raise exception 'Un paiement de thème ne peut pas être supprimé.' using errcode = '42501'; end $$;
drop trigger if exists tr_theme_paiement_non_supprimable on public.tr_theme_paiements;
create trigger tr_theme_paiement_non_supprimable before delete on public.tr_theme_paiements
  for each row execute function public.tr__theme_paiement_non_supprimable();

alter table public.tr_theme_achats add column if not exists mode_paiement text not null default 'manuel';

-- 1. Préparation (appelée par paytech-theme-checkout avec le jeton du gestionnaire : auth.uid() = acheteur).
--    Contrôles identiques à tr_theme_acheter ; réutilise l'achat en attente et la tentative ouverte.
create or replace function public.tr_theme_paiement_preparer(p_restaurant uuid, p_theme uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare rg public.tr_theme_reglages; c public.tr_theme_commerce; t public.tr_themes; x public.tr_theme_achats;
        p public.tr_theme_paiements; r public.restaurants; prix int; ref text;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  if not public.tr_restaurant_can(p_restaurant, null) and not public.tr_restaurant_can(p_restaurant, 'payments') then
    raise exception 'Seul le propriétaire, un administrateur ou un employé autorisé (Paiements) peut acheter un thème.' using errcode = '42501';
  end if;
  select * into rg from public.tr_theme_reglages where id = 1;
  select * into t from public.tr_themes where id = p_theme;
  select * into c from public.tr_theme_commerce where theme_id = p_theme;
  select * into r from public.restaurants where id = p_restaurant;
  if not rg.achats_autorises or not rg.boutique_active then raise exception 'Les achats de thèmes sont momentanément fermés.' using errcode = '42501'; end if;
  if t.id is null or t.statut <> 'publie' or not c.disponible_catalogue or c.type_acces <> 'payant' or not c.achat_autorise or c.commercialisation_arretee then
    raise exception 'Ce thème ne peut pas être acheté.' using errcode = '42501';
  end if;
  if exists (select 1 from public.tr_theme_achats where theme_id = p_theme and restaurant_id = p_restaurant and statut = 'confirme') then
    return jsonb_build_object('deja_achete', true, 'theme_nom', t.nom);
  end if;
  prix := public.tr__theme_prix_effectif(c);
  if prix is null or prix <= 0 then raise exception 'Prix du thème invalide.' using errcode = '22023'; end if;

  select * into x from public.tr_theme_achats where theme_id = p_theme and restaurant_id = p_restaurant and statut = 'en_attente' for update;
  if found and x.prix_fcfa <> prix then
    -- Le prix a changé depuis la demande : l'ancienne demande (jamais payée) est annulée, une nouvelle est créée.
    if exists (select 1 from public.tr_theme_paiements where achat_id = x.id and etat in ('envoye', 'indetermine')) then
      raise exception 'Un paiement est déjà en cours pour ce thème. Terminez-le ou attendez sa confirmation.' using errcode = 'P0001';
    end if;
    update public.tr_theme_achats set statut = 'annule', note = coalesce(note || ' · ', '') || 'prix modifié avant paiement' where id = x.id;
    x := null;
  end if;
  if x.id is null then
    insert into public.tr_theme_achats (theme_id, restaurant_id, prix_fcfa, statut, demande_par, mode_paiement)
    values (p_theme, p_restaurant, prix, 'en_attente', auth.uid(), 'paytech') returning * into x;
    perform public.tr_journaliser('theme', 'achat_demande:' || t.slug, null, jsonb_build_object('achat', x.id, 'restaurant', p_restaurant, 'prix_fcfa', prix, 'mode', 'paytech'));
  else
    update public.tr_theme_achats set mode_paiement = 'paytech' where id = x.id;
  end if;

  -- Tentative ouverte réutilisée (double clic, retour arrière) ; une tentative incertaine bloque toute nouvelle demande.
  select * into p from public.tr_theme_paiements where achat_id = x.id and etat in ('cree', 'envoye', 'indetermine') order by id desc limit 1 for update;
  if found and p.etat = 'indetermine' and p.maj_le > now() - interval '15 minutes' then
    raise exception 'Le paiement précédent est en cours de vérification. Patientez quelques minutes avant de réessayer.' using errcode = 'P0001';
  end if;
  if found and p.etat = 'cree' and p.cree_le > now() - interval '60 seconds' then
    raise exception 'Le paiement est en cours de préparation. Patientez quelques secondes.' using errcode = 'P0001';
  end if;
  if found and p.etat = 'envoye' and p.redirect_url is not null and p.cree_le > now() - interval '50 minutes' then
    return jsonb_build_object('reprise', true, 'achat_id', x.id, 'ref_commande', p.ref_commande, 'redirect_url', p.redirect_url, 'montant_fcfa', p.montant_fcfa, 'theme_nom', t.nom);
  end if;
  if found then
    update public.tr_theme_paiements set etat = 'rejete', erreur = 'remplacee', maj_le = now() where id = p.id and etat in ('cree', 'envoye', 'indetermine');
  end if;
  ref := 'THM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));
  insert into public.tr_theme_paiements (achat_id, theme_id, restaurant_id, ref_commande, montant_fcfa, demande_par)
  values (x.id, p_theme, p_restaurant, ref, x.prix_fcfa, auth.uid()) returning * into p;
  return jsonb_build_object('reprise', false, 'achat_id', x.id, 'ref_commande', p.ref_commande, 'montant_fcfa', p.montant_fcfa,
                            'theme_nom', t.nom, 'restaurant_nom', r.name, 'restaurant_slug', r.slug);
end $$;
revoke all on function public.tr_theme_paiement_preparer(uuid, uuid) from public, anon;
grant execute on function public.tr_theme_paiement_preparer(uuid, uuid) to authenticated;

-- 2. Réponse de PayTech à la demande (service uniquement).
create or replace function public.tr_theme_paiement_demande(p_ref text, p_etat text, p_token text, p_redirect text, p_erreur text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_etat not in ('envoye', 'indetermine', 'rejete') then raise exception 'État invalide.' using errcode = '22023'; end if;
  update public.tr_theme_paiements set etat = p_etat, paytech_token = coalesce(p_token, paytech_token), redirect_url = coalesce(p_redirect, redirect_url),
         erreur = left(p_erreur, 120), maj_le = now()
   where ref_commande = p_ref and etat in ('cree', 'envoye', 'indetermine');
end $$;
revoke all on function public.tr_theme_paiement_demande(text, text, text, text, text) from public, anon, authenticated;

-- 3. Finalisation sur IPN authentifiée (service uniquement). Idempotente, verrouillée, montant exact.
create or replace function public.tr_theme_paiement_finaliser(p_ref text, p_evenement text, p_montant int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.tr_theme_paiements; x public.tr_theme_achats;
begin
  select * into p from public.tr_theme_paiements where ref_commande = p_ref for update;
  if not found then return jsonb_build_object('resultat', 'inconnu'); end if;
  update public.tr_theme_paiements set ipn_recue_le = now(), ipn_nombre = ipn_nombre + 1 where id = p.id;
  select * into x from public.tr_theme_achats where id = p.achat_id for update;
  if p.etat = 'confirme' then return jsonb_build_object('resultat', 'deja_confirme'); end if;

  if p_evenement = 'sale_canceled' then
    if p.etat in ('cree', 'envoye', 'indetermine', 'rejete') then
      update public.tr_theme_paiements set etat = 'echoue', maj_le = now() where id = p.id;
    end if;
    -- L'achat reste « en attente » : le gestionnaire peut relancer le paiement. Aucun droit accordé.
    return jsonb_build_object('resultat', 'echoue');
  end if;
  if p_evenement <> 'sale_complete' then return jsonb_build_object('resultat', 'ignore'); end if;
  if p_montant is distinct from p.montant_fcfa then return jsonb_build_object('resultat', 'montant_invalide'); end if;

  if x.statut = 'confirme' then
    -- Thème déjà payé par une autre tentative : paiement conservé pour remboursement manuel.
    update public.tr_theme_paiements set etat = 'a_rapprocher', erreur = 'achat déjà confirmé', maj_le = now() where id = p.id;
    perform public.tr_journaliser('theme', 'paiement_a_rapprocher', null, jsonb_build_object('ref', p_ref, 'achat', x.id, 'raison', 'deja_confirme'));
    return jsonb_build_object('resultat', 'a_rapprocher');
  end if;
  if x.statut <> 'en_attente' then
    -- Achat annulé (thème supprimé, prix modifié…) : l'argent est reçu mais rien n'est activé automatiquement.
    update public.tr_theme_paiements set etat = 'a_rapprocher', erreur = 'achat ' || x.statut, maj_le = now() where id = p.id;
    perform public.tr_journaliser('theme', 'paiement_a_rapprocher', null, jsonb_build_object('ref', p_ref, 'achat', x.id, 'raison', x.statut));
    return jsonb_build_object('resultat', 'a_rapprocher');
  end if;
  update public.tr_theme_achats set statut = 'confirme', reference_paiement = p_ref, confirme_le = now(), mode_paiement = 'paytech',
         note = coalesce(note || ' · ', '') || 'PayTech confirmé' where id = x.id;
  update public.tr_theme_paiements set etat = 'confirme', maj_le = now() where id = p.id;
  update public.tr_theme_paiements set etat = 'rejete', erreur = 'remplacee', maj_le = now() where achat_id = x.id and id <> p.id and etat in ('cree', 'envoye');
  perform public.tr_journaliser('theme', 'achat_confirme_paytech', to_jsonb(x), jsonb_build_object('ref', p_ref, 'montant_fcfa', p_montant));
  return jsonb_build_object('resultat', 'confirme', 'achat_id', x.id);
end $$;
revoke all on function public.tr_theme_paiement_finaliser(text, text, int) from public, anon, authenticated;

-- 4. État vu par le gestionnaire au retour de PayTech (lecture seule, membres du restaurant).
create or replace function public.tr_theme_paiement_etat(p_restaurant uuid, p_theme uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare x public.tr_theme_achats; p public.tr_theme_paiements;
begin
  perform public.tr__theme_exiger_gestionnaire(p_restaurant);
  select * into x from public.tr_theme_achats where theme_id = p_theme and restaurant_id = p_restaurant and statut in ('confirme', 'en_attente')
   order by (statut = 'confirme') desc, cree_le desc limit 1;
  if not found then return jsonb_build_object('etat', 'aucun'); end if;
  if x.statut = 'confirme' then return jsonb_build_object('etat', 'confirme', 'achat_id', x.id); end if;
  select * into p from public.tr_theme_paiements where achat_id = x.id order by id desc limit 1;
  return jsonb_build_object('etat', case when p.id is null then 'en_attente_manuel'
                                         when p.etat = 'echoue' then 'echoue'
                                         when p.etat = 'rejete' then 'rejete'
                                         else 'en_attente' end,
                            'achat_id', x.id, 'montant_fcfa', x.prix_fcfa);
end $$;
revoke all on function public.tr_theme_paiement_etat(uuid, uuid) from public, anon;
grant execute on function public.tr_theme_paiement_etat(uuid, uuid) to authenticated;

-- 5. Suivi administration.
create or replace function public.tr_admin_theme_paiements()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tr_est_admin_plateforme() then raise exception 'Réservé à l''administration.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('ref', p.ref_commande, 'etat', p.etat, 'montant_fcfa', p.montant_fcfa, 'theme', t.nom,
           'restaurant', r.name, 'cree_le', p.cree_le, 'ipn_recue_le', p.ipn_recue_le, 'ipn_nombre', p.ipn_nombre, 'erreur', p.erreur) order by p.id desc)
    from (select * from public.tr_theme_paiements order by id desc limit 200) p
    left join public.tr_themes t on t.id = p.theme_id left join public.restaurants r on r.id = p.restaurant_id), '[]'::jsonb);
end $$;
revoke all on function public.tr_admin_theme_paiements() from public, anon;
grant execute on function public.tr_admin_theme_paiements() to authenticated;
