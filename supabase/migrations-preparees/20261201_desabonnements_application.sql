-- TerangaResto — Désabonnements appliqués PAR LA BASE (sans redéployer admin-console-api).
-- 1. Une adresse désabonnée ajoutée à une campagne est enregistrée « failed / DESABONNE » : le worker n'envoie
--    que les lignes « pending », elle ne reçoit donc rien, et le motif apparaît dans le détail de la campagne.
-- 2. Toute campagne réelle (non test) reçoit le pied de page « répondez STOP » (texte et HTML).
-- 3. tr_admin_desabonnements : liste / ajout / retrait, réservé aux administrateurs de la plateforme.
begin;
create or replace function public.tr_exclure_desabonnes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.tr_desabonnements_email d where d.email = lower(btrim(new.recipient_email))) then
    new.status := 'failed'; new.error_code := 'DESABONNE'; new.completed_at := now();
  end if;
  return new;
end $$;
drop trigger if exists zz_tr_exclure_desabonnes on public.tr_admin_campaign_recipients;
create trigger zz_tr_exclure_desabonnes before insert on public.tr_admin_campaign_recipients
  for each row execute function public.tr_exclure_desabonnes();

create or replace function public.tr_pied_desabonnement() returns trigger language plpgsql security definer set search_path = public as $$
declare pied text := 'Pour ne plus recevoir ces messages de TerangaResto, répondez simplement « STOP » à cet e-mail.';
begin
  if coalesce(new.is_test, false) or position('répondez simplement « STOP »' in coalesce(new.body_text, '')) > 0 then return new; end if;
  new.body_text := coalesce(new.body_text, '') || E'\n\n—\n' || pied;
  if new.body_html ~* '</body>' then
    new.body_html := regexp_replace(new.body_html, '</body>', '<p style="font-size:12px;color:#777;text-align:center;margin:16px 0">' || pied || '</p></body>', 'i');
  else
    new.body_html := coalesce(new.body_html, '') || '<p style="font-size:12px;color:#777;text-align:center;margin:16px 0">' || pied || '</p>';
  end if;
  return new;
end $$;
drop trigger if exists zz_tr_pied_desabonnement on public.tr_admin_campaigns;
create trigger zz_tr_pied_desabonnement before insert on public.tr_admin_campaigns
  for each row execute function public.tr_pied_desabonnement();

create or replace function public.tr_admin_desabonnements(p_action text, p_email text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e text := lower(btrim(coalesce(p_email, '')));
begin
  perform public.tr_exiger_admin_plateforme();
  if p_action in ('ajouter', 'retirer') then
    if e !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Adresse e-mail invalide.' using errcode = '22023'; end if;
    if p_action = 'ajouter' then
      insert into public.tr_desabonnements_email (email, source, par) values (e, 'reponse_stop', auth.uid()) on conflict (email) do nothing;
    else
      delete from public.tr_desabonnements_email where email = e;
    end if;
    perform public.tr_journaliser('configuration', 'desabonnement:' || p_action, null, jsonb_build_object('email', e));
  end if;
  return jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('email', email, 'source', source, 'cree_le', cree_le) order by cree_le desc)
    from public.tr_desabonnements_email), '[]'::jsonb));
end $$;
revoke all on function public.tr_admin_desabonnements(text, text) from public, anon;
grant execute on function public.tr_admin_desabonnements(text, text) to authenticated;
commit;
