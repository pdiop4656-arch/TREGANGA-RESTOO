-- PRÉPARÉ, NON APPLIQUÉ (29/11/2026). Ferme aux visiteurs anonymes des fonctions SECURITY DEFINER
-- que le site n'appelle plus (vérifié : aucune occurrence dans assets/ ni dans l'index d'origine a816971,
-- hors commentaire). create_order recalcule les prix côté serveur (pas de contournement tarifaire),
-- mais reste une seconde porte d'entrée publique pour créer des commandes, sans idempotence.
-- À appliquer seulement si aucune intégration externe (application mobile, partenaire) ne l'utilise.
revoke execute on function public.create_order(uuid,text,text,text,text,text,text,jsonb,text) from public, anon;
revoke execute on function public.create_order(uuid,text,text,text,text,text,text,jsonb,text,text,text) from public, anon;
revoke execute on function public.create_order(uuid,text,text,text,text,text,jsonb,text,text,text,text) from public, anon;
-- Exécutée par pg_cron (rôle postgres) : inutile d'être appelable par un visiteur.
revoke execute on function public.expire_stale_subscriptions() from public, anon, authenticated;
-- Retour arrière : grant execute on function ... to anon (mêmes signatures).
