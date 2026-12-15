#!/bin/bash
# Recrée la base locale jetable du banc d'interface puis lance le banc Playwright. Aucune connexion distante.
set -e
cd "$(dirname "$0")/../.."
Q="psql -h ${PGHOST:-/tmp/pgtl} -p ${PGPORT:-5499} -U postgres -v ON_ERROR_STOP=1 -q"
$Q -c "drop database if exists tl_ui" -c "create database tl_ui" 2>&1 | grep -v NOTICE || true
$Q -d tl_ui -f tools/laboratoire-themes/socle_local.sql
$Q -d tl_ui -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql 2>&1 | grep -v NOTICE || true
$Q -d tl_ui -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes_amorce.sql
$Q -d tl_ui -f tools/laboratoire-themes/pont_local.sql
NODE_PATH=$(npm root -g) node tools/laboratoire-themes/banc_ui.js "${1:-/tmp/banc_ui}"
