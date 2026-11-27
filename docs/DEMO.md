# Mode démonstration (prévisualisation uniquement)

**MODE DÉMONSTRATION — DONNÉES FICTIVES — AUCUNE COMMANDE NI TRANSACTION RÉELLE.**

Le mode démonstration ouvre la vraie application (mêmes fichiers HTML, CSS et JS que le site)
avec une base fictive locale, sans Supabase. Il sert à consulter la vitrine, le gestionnaire et
l'administration pendant que Supabase est indisponible.

## Adresses

Sur une prévisualisation Vercel de la branche (`treganga-restoo-…-jawliner-senegal.vercel.app`) :

| Espace | Point d'entrée | Équivalent |
|---|---|---|
| Accueil de la démo | `/demo/` | — |
| Vitrine | `/demo/vitrine/` | `/?demo=vitrine&resto=chez-fatou-demo` |
| Gestionnaire | `/demo/gestionnaire/` | `/?demo=gestionnaire` |
| Administration | `/demo/admin/` | `/?demo=admin&admin=1` |
| Quitter / réinitialiser | — | `/?demo=off` |

Les points d'entrée `/demo/…` appliquent le même garde-fou d'hôte : sur un domaine de production
ils affichent « La démonstration n’est pas disponible sur ce domaine » et ne font rien.

## Garde-fous

- Activation seulement si l'hôte est une prévisualisation de ce projet : jamais `terangaresto.com`,
  ses sous-domaines, un domaine personnalisé, `treganga-restoo-jawliner-senegal.vercel.app`
  (alias de production) ni `treganga-restoo-git-main-…`. Sur ces hôtes, `?demo=` est ignoré.
- Toutes les requêtes vers `*.supabase.co` (base, connexion, RPC, fonctions, stockage, temps réel)
  sont interceptées dans le navigateur et servies par la base fictive ; aucune ne part sur le réseau.
- Paiements PayTech, e-mails, WhatsApp et assistant IA sont simulés : rien n'est envoyé.
  Une notification WhatsApp simulée s'affiche avec le numéro du restaurant (jamais un numéro commun).
- Les données fictives sont conservées dans le navigateur (`localStorage`, clé `tr_demo_db_v1`) :
  une commande passée sur la vitrine de démonstration apparaît dans le gestionnaire de démonstration
  ouvert dans un autre onglet du même navigateur.
- La protection Vercel des prévisualisations reste active ; un lien de partage Vercel temporaire
  permet de l'ouvrir sans compte.

## Avant toute fusion dans `main`

Le garde-fou d'hôte empêche l'activation sur les domaines de production. Si la démonstration ne doit
pas exister du tout en production, retirer `assets/js/demo/` et `DEMO_URL` du chargeur avant la fusion.
