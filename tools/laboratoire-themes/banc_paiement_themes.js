// Banc LOCAL (base tl_ui) — paiement PayTech des thèmes, côté base de données.
// Scénarios : activation sans achat, double clic, retour navigateur sans confirmation, en attente, échec,
// montant falsifié, succès, IPN répétée, déjà acheté, paiement tardif d'une ancienne tentative, droits, isolement des abonnements.
// Les signatures IPN sont testées par supabase/functions/paytech-theme-webhook/logique_test.ts (Deno).
const { sql, ADMIN, PROPRIO, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1';
const res = [];
const test = (nom, ok, detail) => { res.push({ nom, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); };
const refuse = r => r && r.ok === false;
const msg = r => (r && (r.message || r.error)) || '';
const service = (fn, args) => { const t = psql(`select public.${fn}(${args})::text`); return t ? JSON.parse(t) : null; };

const THEME = psql(`select id from public.tr_themes where slug = 'neo'`);
psql(`update public.tr_theme_reglages set laboratoire_actif = true, exposition_restaurants = true, module_actif = true, achats_autorises = true, boutique_active = true, utilisation_active = true where id = 1`);
psql(`update public.tr_theme_commerce set type_acces = 'payant', prix_fcfa = 100, promo_prix_fcfa = null, achat_autorise = true, commercialisation_arretee = false,
      disponible_catalogue = true, utilisation_autorisee = true, formules_autorisees = '{}', formules_incluses = '{}' where theme_id = '${THEME}'`);
sql(ADMIN, 'tr_admin_theme_publier', { p_theme: THEME, p_confirmation: 'je confirme que je publie' });
psql(`delete from public.tr_theme_affectations where restaurant_id = '${RESTO}' and theme_id = '${THEME}'`);
const abonnementsAvant = psql(`select count(*) || ':' || coalesce(sum(amount), 0) || ':' || count(*) filter (where status = 'confirmed') from public.payments`);

let r = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: THEME });
test('Activation d\'un thème payant sans achat refusée', refuse(r), r.error || r);

const p1 = sql(PROPRIO, 'tr_theme_paiement_preparer', { p_restaurant: RESTO, p_theme: THEME });
test('Préparation : référence THM- et montant exact 100 FCFA', p1.ok && /^THM-[A-Z0-9]{16}$/.test(p1.data.ref_commande) && p1.data.montant_fcfa === 100, p1);
r = sql(PROPRIO, 'tr_theme_paiement_preparer', { p_restaurant: RESTO, p_theme: THEME });
test('Double clic pendant la préparation : refusé, aucune seconde demande PayTech', refuse(r) && /préparation/.test(msg(r)), msg(r) || r);
service('tr_theme_paiement_demande', `'${p1.data.ref_commande}', 'envoye', 'tok_1', 'https://paytech.sn/payment/checkout/tok_1', null`);
r = sql(PROPRIO, 'tr_theme_paiement_preparer', { p_restaurant: RESTO, p_theme: THEME });
test('Double clic après envoi : même tentative et même page PayTech renvoyées', r.ok && r.data.reprise === true && r.data.ref_commande === p1.data.ref_commande && /tok_1/.test(r.data.redirect_url), r);
test('Une seule tentative et un seul achat en attente', psql(`select count(*) from public.tr_theme_paiements where theme_id = '${THEME}'`) === '1' && psql(`select count(*) from public.tr_theme_achats where theme_id = '${THEME}' and statut = 'en_attente'`) === '1', '');

r = sql(PROPRIO, 'tr_theme_paiement_etat', { p_restaurant: RESTO, p_theme: THEME });
test('Retour navigateur sans confirmation : état « en attente »', r.ok && r.data.etat === 'en_attente', r);
r = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: THEME });
test('Retour navigateur sans confirmation : activation toujours refusée', refuse(r), r.error || r);

r = service('tr_theme_paiement_finaliser', `'${p1.data.ref_commande}', 'sale_pending', 100`);
test('IPN « en attente » : ignorée, aucun droit', r.resultat === 'ignore' && refuse(sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: THEME })), r);
r = service('tr_theme_paiement_finaliser', `'${p1.data.ref_commande}', 'sale_complete', 50`);
test('IPN avec montant falsifié (50 au lieu de 100) : rien confirmé', r.resultat === 'montant_invalide' && psql(`select count(*) from public.tr_theme_achats where theme_id = '${THEME}' and statut = 'confirme'`) === '0', r);
r = service('tr_theme_paiement_finaliser', `'THM-INCONNUE00000', 'sale_complete', 100`);
test('IPN d\'une référence inconnue : aucun effet', r.resultat === 'inconnu', r);
r = service('tr_theme_paiement_finaliser', `'${p1.data.ref_commande}', 'sale_canceled', 100`);
const e1 = sql(PROPRIO, 'tr_theme_paiement_etat', { p_restaurant: RESTO, p_theme: THEME });
test('Paiement échoué : tentative « échouée », état visible, aucun droit', r.resultat === 'echoue' && e1.data.etat === 'echoue' && refuse(sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: THEME })), { r, e1: e1.data });

const p2 = sql(PROPRIO, 'tr_theme_paiement_preparer', { p_restaurant: RESTO, p_theme: THEME });
test('Nouvel essai après échec : nouvelle référence, même achat', p2.ok && p2.data.ref_commande !== p1.data.ref_commande && p2.data.achat_id === p1.data.achat_id, p2);
service('tr_theme_paiement_demande', `'${p2.data.ref_commande}', 'envoye', 'tok_2', 'https://paytech.sn/payment/checkout/tok_2', null`);

test('Le gestionnaire ne peut pas confirmer lui-même un paiement', refuse(sql(PROPRIO, 'tr_theme_paiement_finaliser', { p_ref: p2.data.ref_commande, p_evenement: 'sale_complete', p_montant: 100 })), '');
test('Le gestionnaire ne peut pas modifier une tentative', refuse(sql(PROPRIO, 'tr_theme_paiement_demande', { p_ref: p2.data.ref_commande, p_etat: 'envoye', p_token: 'x', p_redirect: 'https://evil.example', p_erreur: null })), '');

r = service('tr_theme_paiement_finaliser', `'${p2.data.ref_commande}', 'sale_complete', 100`);
const droit = JSON.parse(psql(`select public.tr__theme_droit('${RESTO}', '${THEME}')::text`));
test('IPN authentifiée réussie : achat confirmé, droit « acheté »', r.resultat === 'confirme' && droit.ok && droit.acces === 'achete', { r, droit });
r = service('tr_theme_paiement_finaliser', `'${p2.data.ref_commande}', 'sale_complete', 100`);
test('IPN répétée : idempotente, compteur de réceptions à 2, un seul achat confirmé', r.resultat === 'deja_confirme' && psql(`select ipn_nombre from public.tr_theme_paiements where ref_commande = '${p2.data.ref_commande}'`) === '2'
  && psql(`select count(*) from public.tr_theme_achats where theme_id = '${THEME}' and statut = 'confirme'`) === '1', r);
r = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: THEME });
test('Activation après confirmation : acceptée', r.ok && r.data.acces === 'achete', r);
r = sql(PROPRIO, 'tr_theme_paiement_preparer', { p_restaurant: RESTO, p_theme: THEME });
test('Déjà acheté : aucune nouvelle demande de paiement', r.ok && r.data.deja_achete === true, r);
r = service('tr_theme_paiement_finaliser', `'${p1.data.ref_commande}', 'sale_complete', 100`);
test('Paiement tardif d\'une ancienne tentative : conservé « à rapprocher », pas de second achat', r.resultat === 'a_rapprocher' && psql(`select count(*) from public.tr_theme_achats where theme_id = '${THEME}' and statut = 'confirme'`) === '1', r);

r = sql(ADMIN, 'tr_admin_theme_paiements', {});
test('Suivi administration : 2 tentatives listées', r.ok && r.data.length === 2, r.ok ? r.data.map(x => x.etat) : r);
test('Suivi administration : refusé au gestionnaire', refuse(sql(PROPRIO, 'tr_admin_theme_paiements', {})), '');
let sup = ''; try { psql(`delete from public.tr_theme_paiements`); } catch (e) { sup = String(e.stderr || e.message); }
test('Un paiement de thème ne peut pas être supprimé', /ne peut pas être supprimé/.test(sup), sup.slice(0, 120));
test('Abonnements : table payments strictement inchangée', psql(`select count(*) || ':' || coalesce(sum(amount), 0) || ':' || count(*) filter (where status = 'confirmed') from public.payments`) === abonnementsAvant, abonnementsAvant);
test('Lecture directe des tentatives impossible pour un gestionnaire (aucun droit sur la table)', psql(`select has_table_privilege('authenticated', 'public.tr_theme_paiements', 'select')`) === 'f', '');

for (const x of res) console.log((x.ok ? 'OK    ' : 'ÉCHEC ') + x.nom + (x.ok ? '' : '  → ' + x.detail));
console.log(`${res.filter(x => x.ok).length}/${res.length} vérifications réussies`);
process.exit(res.every(x => x.ok) ? 0 : 1);
