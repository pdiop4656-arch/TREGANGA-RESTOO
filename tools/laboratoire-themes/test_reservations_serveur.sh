#!/bin/bash
# Tests serveur des réglages de réservation (base locale tl_ui).
export PGHOST=/tmp/pgtl PGPORT=5499
Q="psql -U postgres -d tl_ui -qAt"
R=00000000-0000-4000-8000-0000000000a1; P=00000000-0000-0000-0000-00000000b0b0; X=00000000-0000-0000-0000-0000000000ff
ok=0; ko=0
t(){ # nom attendu commande
  local out; out=$($Q -c "$3" 2>&1 | tr '\n' ' ')
  if echo "$out" | grep -q -- "$2"; then ok=$((ok+1)); echo "OK  $1"; else ko=$((ko+1)); echo "KO  $1 -> $out"; fi; }
J=$(date -d '+3 day' +%F); J0=$(date +%F); JL=$(date -d '+90 day' +%F)
LUN=$(python3 -c "import datetime as d;t=d.date.today();n=t+d.timedelta(days=(7-t.weekday())%7 or 7);print(n)")
$Q -c "set session_replication_role=replica; delete from tr_reservations; delete from tr_reservation_reglages; update restaurants set hours=null where id='$R'"
res(){ echo "select banc.appel(null,'tr_reserver','{\"p_restaurant_id\":\"$R\",\"p_cle\":\"cle$1aaaaaaaaaaaaaaaa\",\"p_donnees\":{\"nom\":\"Awa Test\",\"telephone\":\"+221 77 000 00 0$2\",\"date\":\"$3\",\"heure\":\"$4\",\"personnes\":$5}}'::jsonb)"; }
# Décision du 24/12 : réservation ACTIVÉE par défaut (aucun réglage enregistré = activée, toute heure pendant l'ouverture).
t "activée par défaut (aucun réglage)" '"numero": "R-' "$(res 1 1 $J 20:00 2)"
t "config publique active par défaut" '"actif": true' "select banc.appel(null,'tr_reservation_config','{\"p_restaurant_id\":\"$R\"}')"
$Q -c "set session_replication_role=replica; delete from tr_reservations"
t "réglages refusés à un anonyme" "42501" "select banc.appel(null,'tr_reservation_reglages_maj','{\"p_restaurant_id\":\"$R\",\"p_reglages\":{\"actif\":true}}')"
t "réglages refusés à un étranger" "Accès refusé" "select banc.appel('$X','tr_reservation_reglages_maj','{\"p_restaurant_id\":\"$R\",\"p_reglages\":{\"actif\":true}}')"
t "créneau invalide refusé" "Créneau invalide" "select banc.appel('$P','tr_reservation_reglages_maj','{\"p_restaurant_id\":\"$R\",\"p_reglages\":{\"creneaux\":[\"25:00\"]}}')"
t "activation par le propriétaire" '"actif": true' "select banc.appel('$P','tr_reservation_reglages_maj','{\"p_restaurant_id\":\"$R\",\"p_reglages\":{\"actif\":true,\"creneaux\":[\"20:00\",\"12:30\"],\"personnes_max\":8,\"capacite_creneau\":10,\"delai_minutes\":60,\"jours_max\":30}}')"
t "config publique active + créneaux triés" '"creneaux": \["12:30", "20:00"\]' "select banc.appel(null,'tr_reservation_config','{\"p_restaurant_id\":\"$R\"}')"
t "réservation valide" '"numero": "R-' "$(res 2 2 $J 20:00 4)"
t "double envoi = même numéro" '"deja": true' "$(res 2 2 $J 20:00 4)"
t "créneau non proposé" "pas proposé" "$(res 3 3 $J 21:15 2)"
t "groupe trop grand" "plus de 8 personnes" "$(res 4 4 $J 20:00 9)"
t "au-delà de jours_max" "30 jours" "$(res 5 5 $JL 20:00 2)"
t "capacité du créneau" "complet" "$(res 6 6 $J 20:00 7)"
t "capacité restante ok" '"numero"' "$(res 7 7 $J 20:00 6)"
$Q -c "update restaurants set hours=(select jsonb_agg(jsonb_build_object('open', i<>0,'from','11:00','to','23:00')) from generate_series(0,6) i) where id='$R'"
t "jour fermé (lundi)" "fermé ce jour-là" "$(res 8 8 $LUN 12:30 2)"
t "désactivation" '"actif": false' "select banc.appel('$P','tr_reservation_reglages_maj','{\"p_restaurant_id\":\"$R\",\"p_reglages\":{\"actif\":false}}')"
t "refus après désactivation" "ne reçoit pas" "$(res 9 9 $J 12:30 2)"
t "personnalisation : clé vivant conservée" '"vivant"' "select public.tr__theme_perso_valider('{\"v\":1,\"vivant\":{\"vedettes\":[\"a\"]},\"autre\":1}')"
t "personnalisation : vivant invalide refusé" "invalides" "select public.tr__theme_perso_valider('{\"vivant\":[1]}')"
t "personnalisation : clé inconnue retirée" "^{\"v\": 1}" "select public.tr__theme_perso_valider('{\"v\":1,\"autre\":1}')"
$Q -c "update restaurants set hours=null where id='$R'"
echo "== $ok réussis, $ko échoués"
