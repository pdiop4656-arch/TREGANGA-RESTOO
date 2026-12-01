# Correction des tarifs dans les e-mails de rappel — 01/12/2026

## Inventaire (avant correction)
| Endroit | Ancien contenu | Rôle |
|---|---|---|
| Fonction `clever-subscription-reminders` v80, `buildExpirationEmail` (J-5/J-3/J-1) | « Starter : 3 000 FCFA / Premium : 7 000 FCFA » écrit en dur | contenu envoyé quand aucun modèle n'est actif (cas actuel : 0 modèle actif) |
| idem, `buildExpiredEmail` (J+10/J+20/J+30) | idem | idem |
| idem, variable `{{montant}}` des modèles | `pro ? "7 000 FCFA" : "3 000 FCFA"` (essai gratuit = 3 000 aussi) | utilisée si un modèle de la bibliothèque est activé |
| Table `tr_types_email` (catalogue de l'éditeur de modèles) | exemple « 7 000 FCFA » pour abonnement_j5/j3/j1, paiement_confirme, paiement_echec | aperçus et envois test de l'éditeur |
| `tr_modeles_email` | 1 seul modèle, brouillon, sans prix | — |
| Cron `cron-rappels-abonnement-terangaresto` (5 * * * *) | appelle la fonction, ne contient aucun prix | inchangé |

Tarifs réellement débités : constante `PRICES` de `paytech-checkout` v74 — Starter 4 000 FCFA/mois, Premium (`pro`) 8 000 FCFA/mois, annuel = ×12×0,84 (40 320 / 80 640). Site public : `STARTER_PRICE = 4000`, `PREMIUM_PRICE = 8000` (fichier en ligne relu le 01/12 à 12:11).

## Correction
- `clever-subscription-reminders` v81 : grille `TARIFS` unique dans la fonction (miroir de `PRICES`), montants formatés « 4 000 FCFA / mois » (espace insécable), date de fin affichée, bouton vers `https://www.terangaresto.com/?page=abonnement`, variables `prix_starter`/`prix_premium`, mode `?apercu=true` sans envoi ni écriture. Calendrier, destinataires, garde anti-jetables, anti-doublon : inchangés.
- Migration `20261201_tarifs_rappels_catalogue.sql` (retour : `..._retour.sql`, aller-retour testé avec empreintes md5).
- `paytech-checkout`, `paytech-webhook`, abonnements, paiements, restaurants : non modifiés.

## Pourquoi pas une source unique en base
Le montant débité est écrit dans `paytech-checkout`. Le lire depuis une table imposerait de modifier le paiement, hors du périmètre autorisé. À la place : `tools/tarifs/verifier-coherence.py` compare paytech-checkout, le site et les rappels et échoue au moindre écart. Proposition (à autoriser) : table `tr_tarifs` lue par les trois.

## Retour arrière
1. Redéployer `supabase/functions-preparees/clever-subscription-reminders/index_v80_retour.ts` (v80 reconstituée, verify_jwt = false).
2. Exécuter `supabase/migrations-preparees/20261201_tarifs_rappels_catalogue_retour.sql`.

## Tests
- Local (simulation) : `deno run --allow-env --allow-read --import-map=tools/tarifs/import_map.json tools/tarifs/test_rappels.ts` — 48 contrôles réussis (aperçu, production simulée 6 étapes, modèle actif).
- Production : appel `?apercu=true` via pg_net avec le secret du coffre — HTTP 200, 18 messages (3 forfaits × 6 étapes), 0 ancien prix, 18/18 avec 4 000 et 8 000 FCFA / mois, lien et date ; `subscription_reminders` 54 → 54 (aucune écriture), aucun envoi.
- Production : `tr_rendre_modele` avec un modèle actif temporaire (transaction annulée) — {{montant}} = 8 000 FCFA / mois, lien correct.
- Lien `?page=abonnement` : HTTP 200 sur www.terangaresto.com.
