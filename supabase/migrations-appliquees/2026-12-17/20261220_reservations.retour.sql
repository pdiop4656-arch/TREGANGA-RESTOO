-- Retour arrière des réservations (à n'exécuter qu'après avoir exporté la table si elle contient des demandes réelles).
drop function if exists public.tr_reservation_statut(uuid, text);
drop function if exists public.tr_reservations_liste(uuid, integer);
drop function if exists public.tr_reserver(uuid, jsonb, text);
drop table if exists public.tr_reservations;
