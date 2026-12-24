-- Retour arrière de 20261225_communications.sql (+ _cron). ATTENTION : supprime les communications, leur historique et
-- leurs statistiques. Avant exécution, réactiver les restaurants suspendus par Communications (tr_comm_suspension 'reactiver')
-- pour leur rendre leur état de publication d'origine. Aucune autre table n'est touchée.
select cron.unschedule('tr-communications-echeances') where exists (select 1 from cron.job where jobname = 'tr-communications-echeances');
drop trigger if exists tr_comm_garde_publication on public.restaurants;
drop function if exists public.tr_comm_restaurants(jsonb, text, integer), public.tr_comm_enregistrer(uuid, jsonb), public.tr_comm_publier(uuid, boolean),
  public.tr_comm_changer_etat(uuid, text, text), public.tr_comm_dupliquer(uuid), public.tr_comm_lever_verrou(uuid, uuid, text), public.tr_comm_suspension(uuid, text, text),
  public.tr_comm_executer_echeances(), public.tr_comm_liste(jsonb), public.tr_comm_lire(uuid), public.tr_comm_tableau(timestamptz, timestamptz, uuid), public.tr_comm_historique(jsonb),
  public.tr_comm_config_lire(), public.tr_comm_config_maj(boolean, text), public.tr_comm_modeles_liste(), public.tr_comm_modele_enregistrer(uuid, text, text, text, jsonb),
  public.tr_comm_modele_supprimer(uuid), public.tr_comm_mes_messages(uuid), public.tr_comm_signaler(uuid, text, uuid[]),
  public.tr__comm_suspendre(uuid, uuid, text), public.tr__comm_reactiver(uuid, uuid, text), public.tr__comm_garde_publication(),
  public.tr__comm_journal(text, uuid, uuid, jsonb), public.tr__comm_signal(), public.tr__comm_cibles(jsonb), public.tr__comm_etat(public.tr_comm_messages);
drop table if exists public.tr_comm_lectures, public.tr_comm_destinataires, public.tr_comm_suspensions, public.tr_comm_journal, public.tr_comm_messages,
  public.tr_comm_modeles, public.tr_comm_config, public.tr_comm_signal;
