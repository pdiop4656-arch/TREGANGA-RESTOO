#!/usr/bin/env bash
# Test de restauration sur une base JETABLE locale (Docker), jamais sur la production.
# Usage : AGE_IDENTITY=~/cle-age.txt ./tester-restauration.sh terangaresto-AAAAMMJJ-HHMM.dump.age
set -euo pipefail
f="${1:?fichier .dump.age}"; : "${AGE_IDENTITY:?chemin de la clé privée age}"
command -v docker >/dev/null || { echo "Docker requis"; exit 1; }
age -d -i "$AGE_IDENTITY" -o /tmp/tr-restauration.dump "$f"
docker rm -f tr-restauration-test >/dev/null 2>&1 || true
docker run -d --name tr-restauration-test -e POSTGRES_PASSWORD=test -p 54329:5432 postgres:17 >/dev/null
for i in $(seq 1 30); do docker exec tr-restauration-test pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
docker exec tr-restauration-test psql -U postgres -c "create role authenticated; create role anon; create role service_role; create schema if not exists extensions;" >/dev/null
docker cp /tmp/tr-restauration.dump tr-restauration-test:/tmp/r.dump
docker exec tr-restauration-test pg_restore -U postgres -d postgres --no-owner --no-privileges /tmp/r.dump 2> /tmp/tr-restauration.log || true
echo "Erreurs de restauration (extensions Supabase absentes = normal) : $(grep -c 'error' /tmp/tr-restauration.log || true)"
docker exec tr-restauration-test psql -U postgres -At -c "
  select 'restaurants', count(*) from public.restaurants union all select 'produits', count(*) from public.products
  union all select 'commandes', count(*) from public.orders union all select 'paiements', count(*) from public.payments
  union all select 'comptes', count(*) from auth.users;"
echo "Comparez ces nombres avec Paramètres avancés › Centre de pilotage. Si identiques : déclarez la sauvegarde avec la date du test."
docker rm -f tr-restauration-test >/dev/null; rm -f /tmp/tr-restauration.dump
