#!/bin/bash
# Crée une base locale JETABLE, applique le socle de test + la migration préparée, lance les tests,
# puis vérifie le script de retour arrière. N'utilise AUCUNE connexion distante.
set -e
cd "$(dirname "$0")/../.."
H=${PGHOST:-/tmp/pgtl}; P=${PGPORT:-5499}
Q="psql -h $H -p $P -U postgres -v ON_ERROR_STOP=1 -q"
$Q -c "drop database if exists tl_test" -c "create database tl_test"
$Q -d tl_test -f tools/laboratoire-themes/socle_local.sql && $Q -d tl_test -f tools/laboratoire-themes/socle_stockage.sql
$Q -d tl_test -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes.sql 2>&1 | grep -v NOTICE || true
[ -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes_amorce.sql ] && $Q -d tl_test -f supabase/migrations-appliquees/2026-12-14/20261214_laboratoire_themes_amorce.sql
for f in supabase/migrations-appliquees/2026-12-15/20261215_laboratoire_themes_v2.sql supabase/migrations-preparees/20261215_laboratoire_themes_v2_amorce.sql; do [ -f "$f" ] && $Q -d tl_test -f "$f" 2>&1 | grep -v NOTICE || true; done
$Q -d tl_test -At -f tools/laboratoire-themes/tests_serveur.sql | grep -E "^(OK|ECHEC)|^[0-9]+\|"
echo "--- retour arrière (achats confirmés présents : doit REFUSER) ---"
$Q -d tl_test -f supabase/migrations-preparees/20261214_laboratoire_themes_retour.sql 2>&1 | grep -E "ERROR|interrompu" | head -2 || true
$Q -d tl_test -At -c "select 'tables encore présentes : ' || count(*) from pg_tables where tablename like 'tr_theme%'"
echo "--- retour arrière v2 ---"
$Q -d tl_test -f supabase/migrations-preparees/20261215_laboratoire_themes_v2_retour.sql 2>&1 | grep -E "ERROR" || echo "v2 retirée (copies conservées)"
echo "--- retour arrière forcé (décision explicite simulée) ---"
( echo "set tr.forcer_retour_theme_lab = 'oui';"; cat supabase/migrations-preparees/20261214_laboratoire_themes_retour.sql ) | $Q -d tl_test 2>&1 | grep -v NOTICE || true
$Q -d tl_test -At -c "select 'tables Laboratoire restantes : ' || count(*) from pg_tables where schemaname='public' and tablename like 'tr_theme%'" \
  -c "select 'copies de sauvegarde : ' || count(*) from pg_tables where schemaname='sauvegarde_theme_lab'" \
  -c "select 'restaurants/produits/commandes conservés : ' || (select count(*) from restaurants) || '/' || (select count(*) from products) || '/' || (select count(*) from orders)" \
  -c "select 'déclencheur restaurants retiré : ' || not exists (select 1 from pg_trigger where tgname = 'tr_theme_defaut_nouveau_restaurant')"
