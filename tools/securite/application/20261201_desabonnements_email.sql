do $application$
begin
  execute $a0$create table if not exists public.tr_desabonnements_email (
  email text primary key check (email = lower(email)),
  source text not null default 'reponse_stop',
  par uuid,
  cree_le timestamptz not null default now()
)$a0$;
  execute $a1$alter table public.tr_desabonnements_email enable row level security$a1$;
  execute $a2$revoke all on table public.tr_desabonnements_email from anon, authenticated$a2$;
  raise notice 'APPLIQUE : 3 instructions';
end $application$;
