# Retour à l'état de départ du 27/11/2026

Commande de référence : **« REVIENS À L'ÉTAT DE DÉPART DU 27/11/2026 »**

## Point de départ

| Élément | Référence |
|---|---|
| Commit GitHub | `a816971863be9a30687bec6911d87fb0a28363ef` (branche `main` au 27/11/2026) |
| Branche de sauvegarde | `baseline/2026-11-27` (pointe sur ce commit) |
| Tag | `BASELINE-INITIAL-2026-11-27` — à créer manuellement (création refusée depuis la session de travail) |
| Déploiement Vercel de production | `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` (projet `treganga-restoo`, construit depuis `a816971`) |
| Domaines | `www.terangaresto.com`, `terangaresto.com` (redirige vers `www`), `*.terangaresto.com` |

Un inventaire de référence Supabase (schéma, politiques, fonctions, cron, versions des Edge Functions)
a été remis séparément au propriétaire. Il n'est volontairement **pas** dans ce dépôt public.

## Procédure (code uniquement)

1. **Vercel, retour immédiat** : dans le projet `treganga-restoo`, ouvrir le déploiement
   `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` et choisir « Promote to Production » (ou « Instant Rollback »).
   Les domaines repointent sur l'ancienne version en quelques secondes.
2. **GitHub, pour que les prochains déploiements partent du bon code** : remettre le contenu de
   `main` à l'identique de `baseline/2026-11-27` par un nouveau commit (« revert »), sans réécrire
   l'historique et sans supprimer la branche de travail.
3. Vérifier que `www.terangaresto.com`, un `?resto=…`, un sous-domaine et un domaine personnalisé
   s'affichent.

## Ce que la procédure ne touche pas

Le retour au code **ne supprime ni ne modifie aucune donnée** : commandes, paiements, restaurants,
produits, comptes, avis et fichiers créés après le 27/11/2026 restent dans Supabase. Cette vague
n'a modifié ni la base, ni les politiques, ni les fonctions Edge, ni les cron.

Toute restauration de **données** est une opération distincte qui exige une décision explicite :
le forfait Supabase Free ne fournit pas de sauvegarde restaurable à un instant donné.
