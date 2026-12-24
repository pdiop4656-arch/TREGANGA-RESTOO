-- 2026-12-25 — Communications : exécution des échéances chaque minute (pg_cron, production uniquement).
-- Fonction légère : ne fait rien tant qu'aucune échéance n'est due (index partiel sur les échéances en attente).
-- Retour : select cron.unschedule('tr-communications-echeances');
select cron.unschedule('tr-communications-echeances') where exists (select 1 from cron.job where jobname = 'tr-communications-echeances');
select cron.schedule('tr-communications-echeances', '* * * * *', $$select public.tr_comm_executer_echeances()$$);
-- Fonction de calcul interne : uniquement utilisée par les fonctions du module (exécutées par leur propriétaire).
revoke all on function public.tr__comm_etat(public.tr_comm_messages) from public, anon, authenticated;
