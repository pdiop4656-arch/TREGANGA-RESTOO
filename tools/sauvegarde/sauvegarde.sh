#!/usr/bin/env bash
# Sauvegarde chiffrée de la base TerangaResto (à lancer sur VOTRE ordinateur, jamais dans le dépôt public).
# Prérequis : pg_dump 17 (même version majeure que Supabase), age (https://age-encryption.org).
# Variables :
#   SUPABASE_DB_URL  chaîne de connexion « Session pooler » (Supabase › Connect), mot de passe inclus — ne pas l'écrire dans un fichier
#   AGE_RECIPIENT    votre clé publique age (age1…) ; la clé privée reste hors ligne
# Résultat : terangaresto-AAAAMMJJ-HHMM.dump.age + son empreinte SHA-256 (à déclarer dans Paramètres avancés › Sauvegardes).
set -euo pipefail
: "${SUPABASE_DB_URL:?Définissez SUPABASE_DB_URL}"; : "${AGE_RECIPIENT:?Définissez AGE_RECIPIENT}"
command -v pg_dump >/dev/null || { echo "pg_dump introuvable"; exit 1; }
command -v age >/dev/null || { echo "age introuvable"; exit 1; }
v=$(pg_dump --version | grep -oE '[0-9]+' | head -1); [ "$v" -ge 17 ] || { echo "pg_dump $v : version 17 requise"; exit 1; }
nom="terangaresto-$(date -u +%Y%m%d-%H%M).dump.age"
# Schémas utiles : public (données), auth (comptes), storage (index des fichiers). L'historique des tâches (cron.job_run_details, ~280 Mo) est exclu.
pg_dump "$SUPABASE_DB_URL" --format=custom --no-owner --no-privileges \
  --schema=public --schema=auth --schema=storage \
  --exclude-table-data='cron.job_run_details' \
  | age -r "$AGE_RECIPIENT" -o "$nom"
taille=$(wc -c < "$nom"); sha=$(sha256sum "$nom" | cut -d' ' -f1)
echo "Fichier    : $nom"; echo "Taille     : $taille octets"; echo "SHA-256    : $sha"
echo "Rangez-le dans un stockage PRIVÉ (pas le dépôt GitHub public), puis lancez tester-restauration.sh."
echo "Note : les fichiers images (Storage) ne sont pas dans ce fichier ; voir telecharger-fichiers.md."
