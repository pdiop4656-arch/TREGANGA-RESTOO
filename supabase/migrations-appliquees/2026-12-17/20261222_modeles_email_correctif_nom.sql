-- Correctif appliqué en production le 22/12 : la Bibliothèque de Mail collectif avait d'abord été créée avec le nom
-- public.tr_admin_modeles_liste(), déjà utilisé par les modèles des e-mails automatiques (Paramètres avancés).
-- La fonction d'origine est restaurée à l'identique (20261201_modeles_email.sql) ; la Bibliothèque utilise tr_admin_bibliotheque_liste().
create or replace function public.tr_admin_modeles_liste()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.tr_exiger_admin_plateforme();
  return jsonb_build_object(
    'types', coalesce((select jsonb_agg(to_jsonb(t) order by t.ordre) from public.tr_types_email t), '[]'::jsonb),
    'modeles', coalesce((select jsonb_agg(to_jsonb(m) - 'html' order by m.type, m.statut, m.maj_le desc) from public.tr_modeles_email m), '[]'::jsonb));
end $$;
revoke all on function public.tr_admin_modeles_liste() from public, anon;
grant execute on function public.tr_admin_modeles_liste() to authenticated;
