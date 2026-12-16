#!/bin/bash
# Recrée la base locale jetable (tl_ui) avec TOUTES les migrations des thèmes appliquées en production, dans l'ordre,
# plus le miroir des tables du Centre de contrôle et le pont d'appels du banc. Aucune connexion distante.
set -e
cd "$(dirname "$0")/../.."
Q="psql -h ${PGHOST:-/tmp/pgtl} -p ${PGPORT:-5499} -U postgres -v ON_ERROR_STOP=1 -q"
$Q -c "drop database if exists tl_ui" -c "create database tl_ui" 2>&1 | grep -v NOTICE || true
$Q -d tl_ui -f tools/laboratoire-themes/socle_local.sql && $Q -d tl_ui -f tools/laboratoire-themes/socle_stockage.sql
$Q -d tl_ui -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql 2>&1 | grep -v NOTICE || true
$Q -d tl_ui -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes_amorce.sql
for f in supabase/migrations-appliquees/2026-12-15/20261215_laboratoire_themes_v2.sql supabase/migrations-preparees/20261215_laboratoire_themes_v2_amorce.sql; do $Q -d tl_ui -f "$f" 2>&1 | grep -v NOTICE || true; done
$Q -d tl_ui -f tools/laboratoire-themes/miroir_controle.sql
for f in $(ls supabase/migrations-appliquees/2026-12-16/*.sql supabase/migrations-appliquees/2026-12-17/*.sql 2>/dev/null | grep -v '\.retour\.sql$' | sort); do $Q -d tl_ui -f "$f" 2>&1 | grep -v NOTICE || true; done
$Q -d tl_ui -f tools/laboratoire-themes/pont_local.sql 2>&1 | grep -v NOTICE || true
