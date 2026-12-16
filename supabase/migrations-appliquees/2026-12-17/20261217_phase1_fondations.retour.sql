-- Retour arrière de 20261217_phase1_fondations.sql.
-- ATTENTION : supprime les sections, la présence et les réglages du Centre de contrôle créés depuis (sauvegardez-les avant).
-- Les liens d'intégrité des historiques ne sont rétablis que si aucun thème n'a été supprimé définitivement entre-temps.
drop function if exists public.tr_admin_theme_supprimer(uuid[], text, boolean), public.tr_admin_theme_restaurer_suppression(bigint),
  public.tr_admin_themes_supprimes(), public.tr_admin_theme_suppression_analyse(uuid[]), public.tr__theme_protege(text, text),
  public.tr_sections_vitrine(uuid), public.tr_admin_section_enregistrer(uuid, jsonb), public.tr_admin_section_action(uuid, text, bigint),
  public.tr_admin_sections_lister(uuid), public.tr__section_valider(jsonb, text), public.tr__section_instantane(public.tr_sections),
  public.tr_admin_controle_stats(timestamptz, timestamptz), public.tr_admin_presence(uuid), public.tr_admin_controle_reglages_lire(),
  public.tr_admin_controle_reglages(jsonb, text, text), public.tr_admin_controle_restaurer(bigint), public.tr__controle_presence_minutes(),
  public.tr__css_controle_valide(text), public.tr_presence_signal(uuid, text, boolean), public.tr_admin_theme_libelles(jsonb),
  public.tr_theme_libelles(), public.tr__theme_labels_cles();
drop table if exists public.tr_sections_versions, public.tr_sections, public.tr_controle_reglages_versions, public.tr_controle_reglages, public.tr_presence_gestionnaires;
-- tr_themes_supprimes est conservée volontairement (sauvegardes des thèmes supprimés).
create or replace function public.tr__theme_version_figee()
returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if tg_op = 'DELETE' then
    raise exception 'Une version de thème ne peut pas être supprimée.' using errcode = '42501';
  end if;
  if old.etat <> 'brouillon' and (new.definition is distinct from old.definition or new.css is distinct from old.css) then
    raise exception 'La version % est figée : créez une nouvelle version.', old.numero using errcode = '42501';
  end if;
  return new;
end $function$;
alter table public.tr_theme_achats add constraint tr_theme_achats_theme_id_fkey foreign key (theme_id) references public.tr_themes(id) on delete restrict;
alter table public.tr_theme_evenements add constraint tr_theme_evenements_theme_id_fkey foreign key (theme_id) references public.tr_themes(id) on delete restrict;
alter table public.tr_theme_revisions add constraint tr_theme_revisions_theme_id_fkey foreign key (theme_id) references public.tr_themes(id) on delete restrict;
alter table public.tr_theme_revisions add constraint tr_theme_revisions_version_id_fkey foreign key (version_id) references public.tr_theme_versions(id) on delete restrict;
-- Les colonnes ajoutées (tr_theme_reglages.theme_labels, tr_theme_achats.theme_nom_archive) peuvent rester : elles sont ignorées par l'ancien code.
