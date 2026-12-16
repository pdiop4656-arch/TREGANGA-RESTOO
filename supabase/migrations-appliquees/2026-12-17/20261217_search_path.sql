-- Durcissement (conseiller Supabase « function_search_path_mutable ») : chemin de recherche fixé sur les fonctions utilitaires ajoutées le 17/12.
-- Retour : alter function ... reset search_path (aucun changement de comportement).
alter function public.tr__theme_paiement_non_supprimable() set search_path = public;
alter function public.tr__theme_labels_cles() set search_path = public;
alter function public.tr__css_controle_valide(text) set search_path = public;
alter function public.tr__section_instantane(public.tr_sections) set search_path = public;
alter function public.tr__section_valider(jsonb, text) set search_path = public;
alter function public.tr__theme_protege(text, text) set search_path = public;
