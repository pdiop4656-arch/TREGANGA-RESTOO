# TerangaResto — rapport du 29/11/2026 (soir) — GitHub · Vercel · Supabase

Statuts : **TERMINÉ** (fait et vérifié) · **TESTÉ** (vérifié par tests) · **SIMULÉ** (sans vrai
serveur ni envoi) · **BLOQUÉ** (impossible tant que Supabase répond HTTP 402).
Production, `main`, `baseline/2026-11-27`, URL, domaines, DNS et routes : **inchangés**.

## GITHUB — branche `feature/separation-site-gestionnaire`

| Opération | Statut |
|---|---|
| Dépôt propre, local = distant (dernier commit `0ba4e04` + ce rapport) | TERMINÉ |
| 36 fichiers JS sans erreur de syntaxe ; aucun secret dans le dépôt (seule la clé publique) | TESTÉ |
| **Séparation : accueil public sans le code gestionnaire** (contexte « accueil » du chargeur) | TESTÉ |
| 5 fonctions utilisées par l'accueil déplacées (texte inchangé) vers le niveau commun ; 2 fichiers gestionnaire vides retirés (28 → 26 scripts) | TESTÉ |
| Analyse syntaxique : commun + partage n'utilisent que 35 fonctions du gestionnaire, aucune variable ; toutes couvertes par les bouchons | TESTÉ |
| Nouveau parcours « connexion depuis l'accueil » (ordinateur et mobile) | TESTÉ |
| 23 parcours rejoués contre l'original : texte, étapes, pixels identiques ; 0 nouvelle erreur (démo admin : dates fictives) | TESTÉ |
| Téléversements : taille par usage (logo 512, produit/galerie 1 200, couverture 1 600 px) | TESTÉ (Chromium) |
| Démo administration : console Ambassadeurs simulée en lecture seule | TESTÉ (Chrome réel) |
| Module ambassadeurs (142 Ko) maintenu dans « partage » : il remplace `window.setView` au chargement, le différer changerait le comportement | décision documentée |

Poids par espace (banc local) : vitrine 436 Ko · **accueil 1 088 → 632 Ko** (343 → 220 Ko
compressés, 36 → 24 fichiers) · administration 871 Ko (sans gestionnaire) · tableau de bord 1 294 Ko.

## VERCEL — projet `treganga-restoo` (équipe jawliner-senegal)

| Opération | Statut |
|---|---|
| Projet statique (aucun framework, pas d'étape de build), relié à `pdiop4656-arch/TREGANGA-RESTOO` | TERMINÉ (vérifié) |
| Construction des aperçus : OK (83 ms), 44 fichiers internes exclus par `.vercelignore` | TERMINÉ |
| `vercel.json` de la branche : un seul en-tête de cache sur `/assets/*?v=` ; aucune route ni redirection | TERMINÉ |
| Domaines : `terangaresto.com` → `www` (308), `www.terangaresto.com`, `*.terangaresto.com` ; inchangés | TERMINÉ |
| Production : `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` (`a816971`) inchangée | TERMINÉ |
| Aperçus protégés par l'authentification Vercel (liens de partage nécessaires) | constat |
| **Test réel Chrome — accueil** : contexte « accueil », 17 scripts, 0 fichier gestionnaire, 215 Ko transférés, 0 ressource manquante, 0 appel API Supabase ; tarifs, FAQ, fenêtre de connexion OK | TESTÉ |
| **Test réel Chrome — vitrine (démo)** : niveau commun seul, 15 scripts, 0 ressource manquante ; commande de démonstration : n° 1102 du serveur simulé, confirmation, panier vidé, 0 requête Supabase | TESTÉ / SIMULÉ |
| **Test réel Chrome — gestionnaire (démo)** : 14 sections ouvertes sans erreur | TESTÉ / SIMULÉ |
| **Test réel Chrome — administration (démo)** : 14 sections, gestionnaire jamais chargé, 0 erreur ; console Ambassadeurs corrigée | TESTÉ / SIMULÉ |
| Mobile en Chrome réel : la fenêtre n'a pas pu être redimensionnée (restée à 1 280 px) ; mobile vérifié dans Chromium local (390 px, 7 parcours) | partiel |
| Seule erreur de console observée : message d'une extension Chrome (« A listener indicated… »), pas du site | constat |
| Fonctions réelles (commande, connexion réelle, vitrines réelles) : dépendent de Supabase | BLOQUÉ (402) |

## SUPABASE — projet `nkbvzfdnhsyyjrwwtjfc`

| Opération | Statut |
|---|---|
| Restriction : HTTP 402 `exceed_egress_quota` sur tous les appels (dernier contrôle 15:00 UTC) | BLOQUÉ |
| Levée attendue au début du nouveau cycle de facturation (doc. Supabase) ; date non lisible par l'API | constat |
| Base 380 Mio ; 48 images base64 (71,5 Mo) ; ligne restaurant moyenne 1 092 Ko | mesuré |
| Fonctions `tr-migrer-images` et `send-order-whatsapp-notification-v29-essai` déployées (v1), construction OK | TERMINÉ |
| v28 de production intacte | TERMINÉ |
| SQL 01/02/03/meta testés en transaction annulée ; 03 (stock) : refus au-delà du stock, décrément OK | TESTÉ |
| Migration des images, v29 en production, file d'attente WhatsApp | BLOQUÉ (402) — reprise programmée le 30/11 09:00 UTC |

## Reprise programmée (30/11 09:00 UTC)
Couvre les trois volets (GitHub, Vercel, Supabase) ; ne refait pas ce qui est terminé ;
Supabase : n'exécute que ce que le 402 bloquait (voir `docs/REPRISE-2026-11-30.md`).
