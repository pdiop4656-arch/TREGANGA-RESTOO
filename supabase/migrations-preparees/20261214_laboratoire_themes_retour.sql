-- TerangaResto — RETOUR ARRIÈRE du Laboratoire de thèmes (20261214_laboratoire_themes.sql).
-- Effet : retire le déclencheur ajouté sur public.restaurants, les fonctions et les tables du
-- Laboratoire. Les vitrines reviennent à l'apparence classique (la fonction tr_theme_vitrine
-- disparaît ; le moteur côté navigateur l'ignore alors sans erreur).
--
-- ATTENTION — DONNÉES : les tables du Laboratoire (thèmes, versions, achats, affectations, journal
-- d'utilisation) seraient supprimées. Ce script COMMENCE donc par les copier dans le schéma
-- « sauvegarde_theme_lab » (copie horodatée). Si des achats réels existent, ne pas exécuter sans
-- décision explicite : la section 2 refuse de continuer si un achat confirmé existe, sauf si la
-- variable tr.forcer_retour_theme_lab vaut 'oui' (set local tr.forcer_retour_theme_lab = 'oui';).
-- Aucune table antérieure au Laboratoire n'est touchée. Le journal de la plateforme conserve ses lignes.
begin;

-- 1. Copie de sauvegarde des données du Laboratoire.
create schema if not exists sauvegarde_theme_lab;
do $$
declare t text; suffixe text := to_char(now() at time zone 'UTC', 'YYYYMMDD_HH24MI');
begin
  foreach t in array array['tr_theme_reglages','tr_theme_categories','tr_themes','tr_theme_versions','tr_theme_revisions',
                           'tr_theme_commerce','tr_theme_etiquettes','tr_theme_etiquettes_liens','tr_theme_achats',
                           'tr_theme_affectations','tr_theme_affectations_historique','tr_theme_evenements'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create table sauvegarde_theme_lab.%I as table public.%I', t || '_' || suffixe, t);
    end if;
  end loop;
end $$;
revoke all on schema sauvegarde_theme_lab from public, anon, authenticated;

-- 2. Garde-fou : achats confirmés.
do $$
begin
  if to_regclass('public.tr_theme_achats') is not null
     and exists (select 1 from public.tr_theme_achats where statut = 'confirme')
     and coalesce(current_setting('tr.forcer_retour_theme_lab', true), '') <> 'oui' then
    raise exception 'Des achats de thèmes confirmés existent : retour arrière interrompu (copie conservée dans sauvegarde_theme_lab). Décision explicite requise.';
  end if;
end $$;

-- 3. Retrait.
drop trigger if exists tr_theme_defaut_nouveau_restaurant on public.restaurants;
drop function if exists public.tr__theme_defaut_nouveau_restaurant();
drop function if exists public.tr_theme_vitrine(uuid);
drop function if exists public.tr_theme_personnaliser(uuid, jsonb);
drop function if exists public.tr_theme_revenir_classique(uuid);
drop function if exists public.tr_theme_utiliser(uuid, uuid);
drop function if exists public.tr_theme_acheter(uuid, uuid);
drop function if exists public.tr_theme_consulter(uuid, uuid);
drop function if exists public.tr_theme_catalogue(uuid);
drop function if exists public.tr_theme_module_etat();
drop function if exists public.tr_theme_apercu(uuid, bigint, uuid);
drop function if exists public.tr_admin_theme_journal(int);
drop function if exists public.tr_admin_theme_achat_decision(uuid, text, text, text);
drop function if exists public.tr_admin_theme_achats(text, int);
drop function if exists public.tr_admin_theme_fixer_version(uuid, bigint);
drop function if exists public.tr_admin_theme_migrer_version(uuid, uuid[]);
drop function if exists public.tr_admin_theme_restaurant_detail(uuid);
drop function if exists public.tr_admin_theme_restaurants(text, uuid, int, int);
drop function if exists public.tr_admin_theme_reglages(jsonb);
drop function if exists public.tr_admin_theme_categorie(text, uuid, jsonb);
drop function if exists public.tr_admin_theme_etiquette(text, uuid, jsonb);
drop function if exists public.tr_admin_theme_ordre_vitrine(uuid[]);
drop function if exists public.tr_admin_theme_commerce(uuid, jsonb);
drop function if exists public.tr_admin_theme_action(uuid, text, text);
drop function if exists public.tr_admin_theme_restaurer(uuid, bigint, bigint);
drop function if exists public.tr_admin_theme_dupliquer(uuid, text);
drop function if exists public.tr_admin_theme_enregistrer_brouillon(uuid, jsonb, text, text);
drop function if exists public.tr_admin_theme_enregistrer_meta(uuid, jsonb);
drop function if exists public.tr_admin_theme_creer(jsonb, jsonb, text);
drop function if exists public.tr_admin_theme_definition(bigint, bigint);
drop function if exists public.tr_admin_theme_lire(uuid);
drop function if exists public.tr_admin_theme_liste(text, text, text, int, int, uuid, uuid);
drop function if exists public.tr_admin_theme_tableau();
drop function if exists public.tr__theme_reviser(uuid, bigint, text);
drop function if exists public.tr__theme_dans_filtre(public.tr_themes, public.tr_theme_commerce, text);
drop function if exists public.tr__theme_fiche_publique(uuid);
drop function if exists public.tr__theme_fiche(uuid);
drop function if exists public.tr__theme_exiger_gestionnaire(uuid);
drop function if exists public.tr__theme_exiger_admin_ecriture();
drop function if exists public.tr__theme_expose();
drop function if exists public.tr__theme_reglages();
drop function if exists public.tr__theme_droit(uuid, uuid, text);
drop function if exists public.tr__theme_en_promo(public.tr_theme_commerce);
drop function if exists public.tr__theme_prix_effectif(public.tr_theme_commerce);
drop function if exists public.tr__theme_formule(uuid);
drop function if exists public.tr__theme_empreinte(jsonb, text);
drop function if exists public.tr__theme_valider(jsonb, text);
drop function if exists public.tr__theme_polices();

drop table if exists public.tr_theme_evenements;
drop table if exists public.tr_theme_affectations_historique;
drop table if exists public.tr_theme_affectations;
alter table if exists public.tr_theme_achats disable trigger tr_theme_achat_non_supprimable;
drop table if exists public.tr_theme_achats;
drop table if exists public.tr_theme_etiquettes_liens;
drop table if exists public.tr_theme_etiquettes;
drop table if exists public.tr_theme_commerce;
alter table if exists public.tr_theme_revisions disable trigger tr_theme_revisions_inalterable;
drop table if exists public.tr_theme_revisions;
alter table if exists public.tr_theme_versions disable trigger tr_theme_version_figee;
drop table if exists public.tr_theme_versions;
drop table if exists public.tr_themes;
drop table if exists public.tr_theme_categories;
drop table if exists public.tr_theme_reglages;
drop function if exists public.tr__theme_achat_non_supprimable();
drop function if exists public.tr__theme_version_figee();

commit;
