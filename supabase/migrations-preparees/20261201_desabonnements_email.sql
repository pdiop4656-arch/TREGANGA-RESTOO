-- TerangaResto — Désabonnements des e-mails collectifs (PRÉPARÉ, NON APPLIQUÉ).
-- Les campagnes Gmail excluent ces adresses (admin-console-api, eligibleCampaignContacts) et la préparation
-- d'une campagne échoue si la liste est illisible (aucun envoi « à l'aveugle »).
-- Chaque campagne réelle se termine par : « Pour ne plus recevoir ces messages de TerangaResto, répondez
-- simplement « STOP » à cet e-mail. » ; l'administration enregistre la demande ici.
begin;
create table if not exists public.tr_desabonnements_email (
  email text primary key check (email = lower(email)),
  source text not null default 'reponse_stop',
  par uuid,
  cree_le timestamptz not null default now()
);
alter table public.tr_desabonnements_email enable row level security;
revoke all on table public.tr_desabonnements_email from anon, authenticated;
commit;
