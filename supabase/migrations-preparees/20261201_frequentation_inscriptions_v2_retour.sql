-- RETOUR ARRIÈRE de la v2 : rétablit exactement la v1 (sans par_jour).
-- Statistiques d'inscriptions pour la Vue d'ensemble (fréquentation).
-- Une seule fonction SQL, en LECTURE SEULE, réservée aux administrateurs de la plateforme.
-- Aucune table créée, aucune donnée modifiée, aucune visite enregistrée.
-- Pourquoi en base : auth.users (dates de création des comptes) n'est lisible que côté serveur Supabase.
-- Retour arrière : 20261201_frequentation_inscriptions_retour.sql
create or replace function public.tr_admin_frequentation_inscriptions()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.tr_est_admin_plateforme() then
    raise exception 'Accès réservé à l''administration.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'genere_le', now(),
    'fuseau', 'Africa/Dakar',
    'comptes', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'premier', (select min(created_at) from auth.users),
      'historique_complet', true,
      'note', 'Date réelle de création de chaque compte existant (un compte supprimé n''apparaît plus).',
      'par_mois', coalesce((
        select jsonb_agg(jsonb_build_object('mois', m, 'total', n) order by m)
        from (select to_char(date_trunc('month', u.created_at at time zone 'Africa/Dakar'), 'YYYY-MM') m, count(*) n
              from auth.users u group by 1) s), '[]'::jsonb)),
    'restaurants', jsonb_build_object(
      'total', (select count(*) from public.restaurants),
      'premier', (select min(created_at) from public.restaurants),
      'historique_complet', false,
      'note', 'Calculé sur les restaurants encore présents : les restaurants supprimés n''apparaissent plus dans l''historique.',
      'par_mois', coalesce((
        select jsonb_agg(jsonb_build_object('mois', m, 'total', n) order by m)
        from (select to_char(date_trunc('month', r.created_at at time zone 'Africa/Dakar'), 'YYYY-MM') m, count(*) n
              from public.restaurants r group by 1) s), '[]'::jsonb))
  );
end
$$;
revoke all on function public.tr_admin_frequentation_inscriptions() from public, anon;
grant execute on function public.tr_admin_frequentation_inscriptions() to authenticated;
