# Mise en production — séparation complète (autorisation conditionnelle du 29/11/2026 18:43 UTC)

Rien n'est mis en production tant que **toutes** les conditions ci-dessous ne sont pas vérifiées.
Dernier contrôle : 29/11/2026 18:43:59 UTC — **HTTP 402 toujours actif** → mise en production impossible.

## 1. Conditions et preuve attendue pour chacune
| # | Condition | Preuve | Qui |
|---|---|---|---|
| 1 | 402 levé | appel réel `net.http_post` → 200 ; `function_edge_logs` sans 402 récent | moi |
| 2 | Appels réels Supabase OK | lecture REST `restaurants` publiée → 200 depuis l'aperçu | moi |
| 3 | Vitrine charge les vrais restaurants | aperçu `/?resto=pape-diop-2` + une autre vitrine : nom, menu, photos, 0 erreur | moi (Chrome) |
| 4 | Commande réellement enregistrée | 1 commande « TEST — à ignorer » sur **un restaurant que vous désignez**, depuis l'aperçu ; numéro attribué par le serveur ; la ligne reste en base (aucune suppression) ; elle déclenche la notification réelle de ce restaurant | **votre accord sur le restaurant** |
| 5 | Authentification gestionnaire | connexion sur l'aperçu, tableau de bord, commandes, produits, stocks, caisse | **vous** (je ne saisis jamais de mot de passe) |
| 6 | Authentification + permissions administration | `?admin=1` sur l'aperçu, connexion, sections ; refus pour un compte non administrateur | **vous** |
| 7 | Vraies URL | après promotion : `www.terangaresto.com`, `<slug>.terangaresto.com`, `?resto=`, `?admin=1` | moi |
| 8 | Fonctionnalités principales | 23 parcours automatisés + contrôles réels ci-dessus | moi |
| 9 | Points de restauration | `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` READY et candidat au retour ; `index.html` = `a816971` ; `baseline/2026-11-27` → `a816971` | moi |

Les tests 5 et 6 se font **sur l'aperçu** (même code, même base réelle) : si vous ne pouvez pas
vous y connecter, rien ne part en production.

## 2. Déploiement (une seule opération pour les trois espaces)
Le site est un seul déploiement Vercel : vitrine, gestionnaire et administration sont servis par
le même ensemble de fichiers, choisi par le chargeur selon l'adresse. **Promouvoir un déploiement
met donc en production les trois espaces à la fois** — il n'y a pas d'état « une interface en
production, les autres en aperçu ».

1. Noter l'identifiant du déploiement d'aperçu testé (`dpl_…`) et l'empreinte de son `index.html`
   et de `chargeur.js`.
2. `request_promote` de ce déploiement (sans reconstruction).
3. Vérifier que `www.terangaresto.com` sert les mêmes empreintes.
4. Refaire les contrôles 3, 5 (par vous), 6 (par vous), 7 sur les vraies URL.
5. Vérifier que `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` est toujours candidat au retour arrière.

## 3. La question de `main` (à décider par vous ; pas indispensable pour la promotion)
- **Sans alignement** : la production sert la branche, mais `main` reste sur `a816971`. Le site
  fonctionne. Risque : tout futur envoi sur `main` (y compris un téléversement de fichiers via
  GitHub) déclencherait une nouvelle production construite depuis `a816971`, qui **remplacerait**
  la séparation, et un « Redeploy » de l'ancienne production ferait de même.
- **Avec alignement (recommandé, après la promotion et les contrôles)** : avance rapide de `main`
  sur la branche (aucune réécriture, aucun commit perdu ; essai à blanc accepté le 29/11).
  Vercel construit alors une nouvelle production identique (site statique sans étape de build) ;
  je vérifie les empreintes.
  Conséquence pour le retour arrière : cette nouvelle production devient la « production
  courante » ; la production précédente serait alors le déploiement promu (la séparation), et
  non plus `dpl_AAbHwu…`. Le retour instantané Hobby (un seul cran) ne suffirait plus : le
  retour vers `a816971` passerait par la promotion d'un déploiement construit depuis
  `baseline/2026-11-27` (procédure décrite dans `RETOUR-ARRIERE.md`, § 4.6).
  Pour garder le retour instantané d'un cran, je peux aligner `main` **avant** la promotion :
  la construction de `main` devient alors la seule nouvelle production (même contenu que
  l'aperçu testé, empreintes vérifiées), et `dpl_AAbHwu…` reste la production immédiatement
  précédente.

## 4. Retour arrière après la mise en production
Voir `RETOUR-ARRIERE.md`. Point immédiat : `dpl_AAbHwuYhmSvZrA9pVoqnk3wvbfDQ` (commit `a816971`,
commit du **09/11/2026**, déployé le 09/11/2026 14:34 UTC). Référence historique :
`baseline/2026-11-27` (**branche créée le 27/11/2026 à 19:06 UTC**, qui pointe vers ce commit du 09/11).
Avant toute exécution, je liste les déploiements de production pour identifier la bonne version
si plusieurs mises en production ont eu lieu.
