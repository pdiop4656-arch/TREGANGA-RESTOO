#!/bin/bash
# Recrée la base locale jetable du banc d'interface puis lance le banc de la boutique visuelle (lots 3 et 4, images). Aucune connexion distante.
set -e
cd "$(dirname "$0")/../.."
Q="psql -h ${PGHOST:-/tmp/pgtl} -p ${PGPORT:-5499} -U postgres -v ON_ERROR_STOP=1 -q"
$Q -c "drop database if exists tl_ui" -c "create database tl_ui" 2>&1 | grep -v NOTICE || true
$Q -d tl_ui -f tools/laboratoire-themes/socle_local.sql && $Q -d tl_ui -f tools/laboratoire-themes/socle_stockage.sql
$Q -d tl_ui -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql 2>&1 | grep -v NOTICE || true
$Q -d tl_ui -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes_amorce.sql
for f in supabase/migrations-appliquees/2026-12-15/20261215_laboratoire_themes_v2.sql supabase/migrations-preparees/20261215_laboratoire_themes_v2_amorce.sql; do $Q -d tl_ui -f "$f" 2>&1 | grep -v NOTICE || true; done
$Q -d tl_ui -f tools/laboratoire-themes/pont_local.sql
NODE_PATH=$(npm root -g) node tools/laboratoire-themes/banc_boutique_visuelle.js "${1:-/tmp/banc_boutique}"
