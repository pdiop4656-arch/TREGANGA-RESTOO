// Banc LOCAL (base tl_ui) — Phase 1 : libellés, présence, Centre de contrôle, Sections, suppression définitive protégée.
// Chaque appel passe par banc.appel(utilisateur, fonction, arguments) : mêmes droits qu'en production (auth.uid simulé).
// Usage : node banc_phase1.js <dossier_sortie>
const { sql, ADMIN, PROPRIO, fs, path, OUT, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1', INCONNU = '00000000-0000-0000-0000-0000000000ee';
const res = [];
const test = (nom, ok, detail) => { res.push({ nom, ok: !!ok, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }); };
const refuse = r => r && r.ok === false;

// ---------- Libellés ----------
let r = sql(ADMIN, 'tr_admin_theme_libelles', { p_libelles: { label_voir_site: 'Découvrir le restaurant', label_acheter: '  Acheter maintenant ', label_ajouter: '' } });
test('Libellés : enregistrement administrateur (vide = valeur par défaut, espaces retirés)', r.ok && r.data.label_voir_site === 'Découvrir le restaurant' && r.data.label_acheter === 'Acheter maintenant' && !('label_ajouter' in r.data), r);
test('Libellés : clé inconnue refusée', refuse(sql(ADMIN, 'tr_admin_theme_libelles', { p_libelles: { voir: 'x' } })), '');
test('Libellés : plus de 40 caractères refusé', refuse(sql(ADMIN, 'tr_admin_theme_libelles', { p_libelles: { label_acheter: 'x'.repeat(41) } })), '');
test('Libellés : un gestionnaire ne peut pas les modifier', refuse(sql(PROPRIO, 'tr_admin_theme_libelles', { p_libelles: { label_acheter: 'Gratuit !' } })), '');
r = sql(PROPRIO, 'tr_theme_libelles', {});
test('Libellés : lus par le gestionnaire', r.ok && r.data.label_voir_site === 'Découvrir le restaurant', r);

// ---------- Présence ----------
psql(`delete from public.tr_presence_gestionnaires`);
r = sql(PROPRIO, 'tr_presence_signal', { p_restaurant: RESTO, p_page: 'commandes' });
test('Présence : signal du propriétaire enregistré', r.ok && !r.data.ignore, r);
r = sql(PROPRIO, 'tr_presence_signal', { p_restaurant: RESTO, p_page: 'commandes' });
test('Présence : second signal dans la minute ignoré (économie d\'écritures)', r.ok && r.data.ignore === true, r);
test('Présence : signal pour un restaurant d\'un autre compte refusé', refuse(sql(PROPRIO, 'tr_presence_signal', { p_restaurant: psql(`select id from public.restaurants where owner_id <> '${PROPRIO}' limit 1`) || INCONNU })), '');
let p = sql(ADMIN, 'tr_admin_presence', { p_restaurant: RESTO });
test('Présence : vue administrateur « en ligne »', p.ok && p.data.length === 1 && p.data[0].statut === 'en_ligne', p);
psql(`update public.tr_presence_gestionnaires set dernier_signal_le = now() - interval '10 minutes'`);
p = sql(ADMIN, 'tr_admin_presence', { p_restaurant: RESTO });
test('Présence : plus de signal depuis 10 min → « activité récente » (jamais « en ligne » inventé)', p.ok && p.data[0].statut === 'activite_recente', p.data[0]);
sql(PROPRIO, 'tr_presence_signal', { p_restaurant: RESTO }); sql(PROPRIO, 'tr_presence_signal', { p_restaurant: RESTO, p_fin: true });
p = sql(ADMIN, 'tr_admin_presence', { p_restaurant: RESTO });
test('Présence : déconnexion signalée → plus « en ligne »', p.ok && p.data[0].statut !== 'en_ligne' && p.data[0].fin_le, p.data[0]);
test('Présence : lecture réservée à l\'administration', refuse(sql(PROPRIO, 'tr_admin_presence', {})), '');

// ---------- Centre de contrôle ----------
const debut = new Date(Date.now() - 30 * 864e5).toISOString(), fin = new Date().toISOString();
r = sql(ADMIN, 'tr_admin_controle_stats', { p_debut: debut, p_fin: fin });
const attendu = { restaurants: Number(psql(`select count(*) from public.restaurants`)), commandes: Number(psql(`select count(*) from public.orders where created_at >= '${debut}' and created_at < '${fin}'`)),
  encaisse: Number(psql(`select coalesce(sum(amount),0) from public.payments where status='confirmed' and confirmed_at >= '${debut}' and confirmed_at < '${fin}'`)) };
test('Centre de contrôle : chiffres identiques aux tables d\'origine (restaurants, commandes, encaissé)', r.ok && r.data.restaurants.total === attendu.restaurants && r.data.commandes.total === attendu.commandes && Number(r.data.paiements.encaisse_fcfa) === attendu.encaisse,
  { obtenu: r.ok && { r: r.data.restaurants.total, c: r.data.commandes.total, e: r.data.paiements.encaisse_fcfa }, attendu });
test('Centre de contrôle : série quotidienne de 30 jours, somme = total', r.ok && r.data.commandes.serie.length >= 30 && r.data.commandes.serie.reduce((a, x) => a + x.nombre, 0) === r.data.commandes.total, '');
test('Centre de contrôle : réservé à l\'administration', refuse(sql(PROPRIO, 'tr_admin_controle_stats', { p_debut: debut, p_fin: fin })), '');
test('Centre de contrôle : CSS avec url() refusé', refuse(sql(ADMIN, 'tr_admin_controle_reglages', { p_reglages: {}, p_css: '.x{background:url(https://mal.example/a.png)}' })), '');
r = sql(ADMIN, 'tr_admin_controle_reglages', { p_reglages: { couleur_accent: '#c9962f', animations: false }, p_css: '@keyframes x{from{opacity:0}to{opacity:1}}', p_motif: 'essai' });
const versionAvant = r.ok && r.data.versions[0] && r.data.versions[0].id;
r = sql(ADMIN, 'tr_admin_controle_reglages', { p_reglages: { couleur_accent: '#000000' }, p_css: '', p_motif: 'essai 2' });
const vId = r.ok && r.data.versions[0].id;
r = sql(ADMIN, 'tr_admin_controle_restaurer', { p_version: vId });
test('Centre de contrôle : personnalisation enregistrée, versionnée et restaurée', r.ok && r.data.control_center_settings.couleur_accent === '#c9962f' && r.data.control_center_settings.animations === false && versionAvant, r.ok && r.data.control_center_settings);

// ---------- Sections ----------
psql(`delete from public.tr_sections`);
const AUTRE = psql(`select id from public.restaurants where id <> '${RESTO}' limit 1`);
r = sql(ADMIN, 'tr_admin_section_enregistrer', { p_id: null, p_valeurs: { nom: 'Promo du week-end', type: 'code', contenu: { html: '<div class="promo">-20 %</div>', css: '.promo{color:red}' }, portee: 'ciblee', restaurants: [RESTO], section_position: 'avant_produits' } });
const S1 = r.ok && r.data.id;
test('Sections : création en brouillon', r.ok && r.data.statut === 'brouillon', r);
let v = sql(PROPRIO, 'tr_sections_vitrine', { p_restaurant: RESTO });
test('Sections : un brouillon n\'apparaît sur aucun site', v.ok && v.data.length === 0, v);
r = sql(ADMIN, 'tr_admin_section_action', { p_id: S1, p_action: 'publier' });
v = sql(PROPRIO, 'tr_sections_vitrine', { p_restaurant: RESTO });
const vAutre = AUTRE ? sql(PROPRIO, 'tr_sections_vitrine', { p_restaurant: AUTRE }) : { ok: true, data: [] };
test('Sections : publiée et ciblée → visible sur le restaurant ciblé seulement', r.ok && v.ok && v.data.length === 1 && v.data[0].section_position === 'avant_produits' && vAutre.data.length === 0, { cible: v.data.length, autre: vAutre.data.length });
const lu = sql(ADMIN, 'tr_admin_sections_lister', { p_section: S1 }).data;
sql(ADMIN, 'tr_admin_section_enregistrer', { p_id: S1, p_valeurs: { contenu: { html: '<div class="promo">-30 %</div>', css: '' }, maj_le_lu: lu.maj_le } });
v = sql(PROPRIO, 'tr_sections_vitrine', { p_restaurant: RESTO });
test('Sections : une modification non publiée ne touche pas le site (version figée)', v.data[0].contenu.html.includes('-20 %'), v.data[0].contenu);
test('Sections : écrasement d\'une version plus récente refusé (conflit)', refuse(sql(ADMIN, 'tr_admin_section_enregistrer', { p_id: S1, p_valeurs: { nom: 'x', maj_le_lu: lu.maj_le } })), '');
test('Sections : image collée en base64 refusée', refuse(sql(ADMIN, 'tr_admin_section_enregistrer', { p_id: null, p_valeurs: { nom: 'b64', type: 'code', contenu: { html: '<img src="data:image/png;base64,AAAA">' } } })), '');
test('Sections : placement relatif sans repère refusé', refuse(sql(ADMIN, 'tr_admin_section_enregistrer', { p_id: null, p_valeurs: { nom: 'rel', type: 'code', contenu: {}, section_position: 'relatif' } })), '');
sql(ADMIN, 'tr_admin_section_action', { p_id: S1, p_action: 'desactiver' });
v = sql(PROPRIO, 'tr_sections_vitrine', { p_restaurant: RESTO });
const ver = sql(ADMIN, 'tr_admin_sections_lister', { p_section: S1 }).data.versions;
const avantModif = ver.find(x => x.motif === 'publication');
sql(ADMIN, 'tr_admin_section_action', { p_id: S1, p_action: 'restaurer', p_version: avantModif.id });
const apresRest = sql(ADMIN, 'tr_admin_sections_lister', { p_section: S1 }).data;
r = sql(ADMIN, 'tr_admin_section_action', { p_id: S1, p_action: 'reactiver' });
test('Sections : désactivation retire du site sans rien perdre ; restauration d\'une version ; réactivation', v.data.length === 0 && apresRest.contenu.html.includes('-20 %') && r.ok && r.data.statut === 'publiee', { v: v.data.length, contenu: apresRest.contenu });
test('Sections : une section publiée ne se supprime pas directement', refuse(sql(ADMIN, 'tr_admin_section_action', { p_id: S1, p_action: 'supprimer' })), '');
test('Sections : un gestionnaire ne peut rien créer', refuse(sql(PROPRIO, 'tr_admin_section_enregistrer', { p_id: null, p_valeurs: { nom: 'pirate', type: 'code', contenu: {} } })), '');
test('Sections : lecture publique d\'un identifiant inexistant → vide', sql(PROPRIO, 'tr_sections_vitrine', { p_restaurant: INCONNU }).data.length === 0, '');

// ---------- Suppression définitive des thèmes ----------
const tid = s => psql(`select id from public.tr_themes where slug='${s}'`);
const neo = tid('neo'), gazette = tid('gazette'), ker = tid('ker-cafe');
sql(ADMIN, 'tr_admin_theme_publier', { p_theme: neo, p_confirmation: 'je confirme que je publie' });
psql(`delete from public.tr_theme_affectations where restaurant_id='${RESTO}'`);
psql(`insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces) select '${RESTO}', id, version_publiee_id, 'gratuit' from public.tr_themes where id='${neo}'`);
psql(`set session_replication_role=replica; insert into public.tr_theme_achats (theme_id, restaurant_id, prix_fcfa, statut, confirme_le) values ('${neo}', '${RESTO}', 500, 'confirme', now())`);
let a = sql(ADMIN, 'tr_admin_theme_suppression_analyse', { p_themes: [neo, ker] });
test('Suppression : analyse (restaurants concernés, achats, thème protégé signalé)', a.ok && a.data.find(x => x.id === neo).restaurants.length === 1 && a.data.find(x => x.id === ker).protege === true, a.data && a.data.map(x => ({ nom: x.nom, protege: x.protege, restos: x.restaurants.length, achats: x.achats_confirmes })));
test('Suppression : phrase incorrecte refusée', refuse(sql(ADMIN, 'tr_admin_theme_supprimer', { p_themes: [neo], p_confirmation: 'oui' })), '');
test('Suppression : thème protégé refusé sans case explicite', refuse(sql(ADMIN, 'tr_admin_theme_supprimer', { p_themes: [ker], p_confirmation: 'supprimer definitivement' })), '');
test('Suppression : interdite à un gestionnaire', refuse(sql(PROPRIO, 'tr_admin_theme_supprimer', { p_themes: [gazette], p_confirmation: 'supprimer definitivement' })), '');
const avant = psql(`select count(*) from public.tr_themes`);
r = sql(ADMIN, 'tr_admin_theme_supprimer', { p_themes: [gazette, '00000000-0000-4000-8000-00000000dead'], p_confirmation: 'supprimer définitivement 2 thèmes' });
test('Suppression multiple : tout ou rien (un thème introuvable → rien supprimé)', refuse(r) && psql(`select count(*) from public.tr_themes`) === avant, r.message);
r = sql(ADMIN, 'tr_admin_theme_supprimer', { p_themes: [neo, gazette], p_confirmation: 'Supprimer définitivement 2 thèmes' });
const etat = { themes: psql(`select count(*) from public.tr_themes where id in ('${neo}','${gazette}')`), affect: psql(`select count(*) from public.tr_theme_affectations where restaurant_id='${RESTO}'`),
  achat: psql(`select statut||'|'||theme_id::text||'|'||theme_nom_archive from public.tr_theme_achats where restaurant_id='${RESTO}' and prix_fcfa=500`), vitrine: psql(`select coalesce(public.tr_theme_vitrine('${RESTO}')::text,'classique')`) };
test('Suppression multiple : thèmes supprimés, restaurant ramené à l\'apparence classique, achat conservé', r.ok && etat.themes === '0' && etat.affect === '0' && new RegExp('^confirme\\|' + neo + '\\|').test(etat.achat) && /classique|null/.test(etat.vitrine), etat);
const supp = sql(ADMIN, 'tr_admin_themes_supprimes', {}).data.find(x => x.nom === psql(`select nom from public.tr_themes_supprimes where theme_id='${neo}'`)) || {};
r = sql(ADMIN, 'tr_admin_theme_restaurer_suppression', { p_suppression: supp.id || 0 });
const rest = { theme: psql(`select statut||'|'||(version_publiee_id is not null) from public.tr_themes where id='${neo}'`), versions: psql(`select count(*) from public.tr_theme_versions where theme_id='${neo}'`), achat: psql(`select coalesce(theme_id::text,'null') from public.tr_theme_achats where prix_fcfa=500`) };
test('Restauration d\'un thème supprimé : thème, versions et achat rattachés', r.ok && rest.theme === 'publie|true' && Number(rest.versions) >= 1 && rest.achat === neo, rest);
psql(`set session_replication_role=replica; delete from public.tr_theme_achats where prix_fcfa=500`);

for (const x of res) console.log(`${x.ok ? 'OK    ' : 'ECHEC '}${x.nom}${x.ok ? '' : ' — ' + x.detail.slice(0, 400)}`);
fs.writeFileSync(path.join(OUT, 'phase1.json'), JSON.stringify(res, null, 1));
console.log(`${res.filter(x => x.ok).length}/${res.length} vérifications réussies`);
