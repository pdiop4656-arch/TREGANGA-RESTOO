#!/bin/bash
# Tests serveur de Communications (base locale tl_ui). Restaurant de test A (propriétaire banc), restaurant B (autre propriétaire).
export PGHOST=${PGHOST:-/tmp/pgtl} PGPORT=${PGPORT:-5499}
Q="psql -U postgres -d tl_ui -qAt"
A=00000000-0000-4000-8000-0000000000a1; B=00000000-0000-4000-8000-0000000000b2
ADM=00000000-0000-0000-0000-00000000a001; P=00000000-0000-0000-0000-00000000b0b0; PB=00000000-0000-0000-0000-0000000000c3
ok=0; ko=0
t(){ local out; out=$($Q -c "$3" 2>&1 | tr '\n' ' '); if echo "$out" | sed 's/ *$//' | grep -q -- "$2"; then ok=$((ok+1)); echo "OK  $1"; else ko=$((ko+1)); echo "KO  $1 -> ${out:0:400}"; fi; }
c(){ echo "select banc.appel($1,'$2','$3'::jsonb)"; }
v(){ $Q -c "$1" | tr -d '\n'; }
$Q -c "insert into auth.users (id,email) values ('$PB','autre@banc.invalid') on conflict do nothing;
  insert into public.restaurants (id, owner_id, name, slug, plan, subscription_status, current_period_end, is_published) values ('$B','$PB','Autre resto (test)','autre-resto-test','starter','active', now()+interval '30 days', true) on conflict (id) do update set is_published = true;
  update public.restaurants set is_published = true where id = '$A';
  set session_replication_role = replica; delete from tr_comm_lectures; delete from tr_comm_destinataires; delete from tr_comm_suspensions; delete from tr_comm_journal; delete from tr_comm_messages; delete from tr_comm_modeles;
  update tr_comm_config set verrouillage_actif = true;" >/dev/null

# --- accès
t "anonyme refusé (administration)" "42501\|réservé" "$(c null tr_comm_liste '{}')"
t "propriétaire refusé (administration)" "42501\|réservé" "$(c "'$P'" tr_comm_liste '{}')"
t "verrouillage activé par défaut" '"verrouillage_actif": true' "$(c "'$ADM'" tr_comm_config_lire '{}')"
# --- message normal ciblé sur A
M1=$(v "select (banc.appel('$ADM','tr_comm_enregistrer','{\"p_id\":null,\"p_message\":{\"nom\":\"Info test\",\"position\":\"haut\",\"format\":\"bandeau\",\"contenu\":{\"blocs\":[{\"type\":\"titre\",\"texte\":\"Bonjour\"}],\"style\":{\"fond\":\"#123456\"}},\"ciblage\":{\"type\":\"selection\",\"ids\":[\"$A\"]}}}'::jsonb)->'data'->>'id')")
t "création d'un brouillon" "brouillon" "select statut from tr_comm_messages where id='$M1'"
t "brouillon invisible pour le restaurant" '"messages": \[\]' "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
t "publication (sélection)" '"nb_destinataires": 1' "$(c "'$ADM'" tr_comm_publier "{\"p_id\":\"$M1\"}")"
t "visible pour A" "Info test\|Bonjour" "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
t "B ne peut pas lire les messages de A" "Accès refusé" "$(c "'$PB'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
t "B ne reçoit rien" '"messages": \[\]' "$(c "'$PB'" tr_comm_mes_messages "{\"p_restaurant\":\"$B\"}")"
t "destinataires figés après publication" "figés" "$(c "'$ADM'" tr_comm_enregistrer "{\"p_id\":\"$M1\",\"p_message\":{\"ciblage\":{\"type\":\"tous\"}}}")"
t "affichage compté" '"ok": true' "$(c "'$P'" tr_comm_signaler "{\"p_restaurant\":\"$A\",\"p_evenement\":\"affichage\",\"p_messages\":[\"$M1\"]}")"
t "B ne peut pas fermer pour A" "Accès refusé" "$(c "'$PB'" tr_comm_signaler "{\"p_restaurant\":\"$A\",\"p_evenement\":\"fermeture\",\"p_messages\":[\"$M1\"]}")"
t "fermeture par A" '"n": 1' "$(c "'$P'" tr_comm_signaler "{\"p_restaurant\":\"$A\",\"p_evenement\":\"fermeture\",\"p_messages\":[\"$M1\"]}")"
t "fermé : n'apparaît plus (persistance)" '"messages": \[\]' "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
# --- diffusion générale : confirmation requise
M2=$(v "select (banc.appel('$ADM','tr_comm_enregistrer','{\"p_id\":null,\"p_message\":{\"nom\":\"Pour tous\",\"ciblage\":{\"type\":\"tous\"}}}'::jsonb)->'data'->>'id')")
t "tous : refus sans confirmation" "confirmation explicite" "$(c "'$ADM'" tr_comm_publier "{\"p_id\":\"$M2\"}")"
t "tous : publication confirmée, destinataires figés" '"statut": "publie"' "$(c "'$ADM'" tr_comm_publier "{\"p_id\":\"$M2\",\"p_confirmation\":true}")"
t "nouveau message visible même après une fermeture précédente" "$M2" "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
NB=$(v "select count(*) from tr_comm_destinataires where message_id='$M2'")
$Q -c "insert into public.restaurants (id, owner_id, name, slug) values ('00000000-0000-4000-8000-0000000000d4','$PB','Nouveau après publication','nouveau-apres') on conflict do nothing" >/dev/null
t "restaurant créé après publication : non ajouté (rétroactivité exclue)" "^$NB$" "select count(*) from tr_comm_destinataires where message_id='$M2'"
t "désactivation immédiate" '"statut": "desactive"' "$(c "'$ADM'" tr_comm_changer_etat "{\"p_id\":\"$M2\",\"p_action\":\"desactiver\"}")"
t "désactivé : disparu" '"messages": \[\]' "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
t "réactivation" '"statut": "publie"' "$(c "'$ADM'" tr_comm_changer_etat "{\"p_id\":\"$M2\",\"p_action\":\"reactiver\"}")"
$Q -c "select banc.appel('$ADM','tr_comm_changer_etat','{\"p_id\":\"$M2\",\"p_action\":\"desactiver\"}'::jsonb)" >/dev/null
# --- programmée
M3=$(v "select (banc.appel('$ADM','tr_comm_enregistrer',jsonb_build_object('p_id',null,'p_message',jsonb_build_object('nom','Plus tard','debut',(now()+interval '2 hours')::text,'ciblage',jsonb_build_object('type','selection','ids',jsonb_build_array('$A')))))->'data'->>'id')")
t "programmée : état programme" '"etat": "programme"' "$(c "'$ADM'" tr_comm_publier "{\"p_id\":\"$M3\"}")"
t "programmée : pas encore visible, prochain changement annoncé" '"prochain": "2' "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
$Q -c "update tr_comm_messages set debut = now() - interval '1 minute' where id='$M3'" >/dev/null
t "programmée : visible à l'heure prévue" "$M3" "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
# --- obligatoire + échéance + suspension (restaurant de test A uniquement)
t "action sans échéance refusée" "échéance" "$(c "'$ADM'" tr_comm_enregistrer "{\"p_id\":null,\"p_message\":{\"mode\":\"obligatoire\",\"action_echeance\":\"suspendre\"}}")"
M4=$(v "select (banc.appel('$ADM','tr_comm_enregistrer',jsonb_build_object('p_id',null,'p_message',jsonb_build_object('nom','Suspension test','mode','obligatoire','scenario','suspension','position','plein_ecran','action_echeance','suspendre','echeance',(now()+interval '1 hour')::text,'ciblage',jsonb_build_object('type','selection','ids',jsonb_build_array('$A')))))->'data'->>'id')")
t "obligatoire publié" '"mode": "obligatoire"' "$(c "'$ADM'" tr_comm_publier "{\"p_id\":\"$M4\"}")"
t "obligatoire visible avec échéance et heure serveur" '"echeance": "2' "$(c "'$P'" tr_comm_mes_messages "{\"p_restaurant\":\"$A\"}")"
t "obligatoire : fermeture refusée" "ne peut pas être fermé" "$(c "'$P'" tr_comm_signaler "{\"p_restaurant\":\"$A\",\"p_evenement\":\"fermeture\",\"p_messages\":[\"$M4\"]}")"
t "afficher le message ne suspend pas" "^t$" "select is_published from restaurants where id='$A'"
t "échéance non atteinte : aucune action" '"messages": 0' "$(c "'$ADM'" tr_comm_executer_echeances '{}')"
$Q -c "update tr_comm_messages set echeance = now() - interval '5 seconds' where id='$M4'" >/dev/null
t "échéance atteinte : action exécutée par le serveur" '"messages": 1' "select public.tr_comm_executer_echeances()"
t "suspension réelle : site hors ligne" "^f$" "select is_published from restaurants where id='$A'"
t "suspension enregistrée" "^1$" "select count(*) from tr_comm_suspensions where restaurant_id='$A' and active"
t "action exécutée une seule fois" '"messages": 0' "select public.tr_comm_executer_echeances()"
$Q -c "update restaurants set is_published = true where id='$A'" >/dev/null
t "garde : le restaurant ne peut pas se remettre en ligne pendant la suspension" "^f$" "select is_published from restaurants where id='$A'"
t "données conservées pendant la suspension" "^[1-9]" "select count(*) from products where restaurant_id='$A'"
t "le restaurant ne peut pas lever son verrouillage" "réservé\|42501" "$(c "'$P'" tr_comm_lever_verrou "{\"p_id\":\"$M4\"}")"
t "réactivation : motif obligatoire" "motif" "$(c "'$ADM'" tr_comm_suspension "{\"p_restaurant\":\"$A\",\"p_action\":\"reactiver\",\"p_motif\":\"\"}")"
t "réactivation administrative" '"ok": true' "$(c "'$ADM'" tr_comm_suspension "{\"p_restaurant\":\"$A\",\"p_action\":\"reactiver\",\"p_motif\":\"Test terminé\"}")"
t "site remis en ligne (état d'avant)" "^t$" "select is_published from restaurants where id='$A'"
t "levée du verrouillage par l'administration" '"leves": 1' "$(c "'$ADM'" tr_comm_lever_verrou "{\"p_id\":\"$M4\",\"p_motif\":\"Régularisé\"}")"
t "verrou levé : message retiré" "Suspension test" "select case when (banc.appel('$P','tr_comm_mes_messages','{\"p_restaurant\":\"$A\"}'::jsonb)->'data'->'messages')::text like '%$M4%' then 'encore' else 'Suspension test' end"
# --- configuration
t "désactivation sans la phrase : refusée" "Confirmation incorrecte" "$(c "'$ADM'" tr_comm_config_maj '{"p_verrouillage":false,"p_confirmation":"desactiver"}')"
t "désactivation avec « DÉSACTIVER LE VERROUILLAGE »" '"verrouillage_actif": false' "$(c "'$ADM'" tr_comm_config_maj '{"p_verrouillage":false,"p_confirmation":"DÉSACTIVER LE VERROUILLAGE"}')"
t "messages et échéances conservés" "^[1-9]" "select count(*) from tr_comm_messages"
t "réactivation du verrouillage" '"verrouillage_actif": true' "$(c "'$ADM'" tr_comm_config_maj '{"p_verrouillage":true}')"
t "propriétaire ne peut pas changer la configuration" "réservé\|42501" "$(c "'$P'" tr_comm_config_maj '{"p_verrouillage":false,"p_confirmation":"DÉSACTIVER LE VERROUILLAGE"}')"
# --- statistiques, historique, modèles, ciblage
t "statistiques réelles" '"fermetures": 1' "$(c "'$ADM'" tr_comm_tableau '{}')"
t "historique complet" "verrouillage_global_desactive" "$(c "'$ADM'" tr_comm_historique '{}')"
t "historique : suspension et réactivation tracées" "reactivation" "$(c "'$ADM'" tr_comm_historique '{"p_filtre":{"action":"reactivation"}}')"
t "ciblage par filtres (forfait starter)" "Autre resto" "$(c "'$ADM'" tr_comm_restaurants '{"p_ciblage":{"type":"filtres","filtres":{"plans":["starter"]}}}')"
t "recherche de restaurants" '"trouves": 1' "$(c "'$ADM'" tr_comm_restaurants '{"p_recherche":"autre resto"}')"
t "modèle personnel enregistré" '"nom": "Mon modèle"' "$(c "'$ADM'" tr_comm_modele_enregistrer '{"p_id":null,"p_nom":"Mon modèle","p_categorie":"perso","p_description":"x","p_modele":{"position":"centre"}}')"
echo "== $ok réussis, $ko échoués"
