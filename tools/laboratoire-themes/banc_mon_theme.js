// Banc LOCAL (base tl_ui) — « Mon thème » : éditeur visuel du gestionnaire, de bout en bout.
// Parcours imposé (19 étapes) + erreurs : lien/image invalides, conflit, permissions, contenu refusé,
// isolation entre deux restaurants utilisant le même thème, définition commune jamais modifiée,
// thème « bloc de code » (comme NAYA) modifiable élément par élément.
// Usage : node banc_mon_theme.js <dossier_sortie>
const { chromium, fs, path, OUT, HOTE, ADMIN, PROPRIO, journal, sql, contexte, etape, attendre, debordement, execFileSync } = require('./banc_commun');
const psql = q => execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const RESTO = '00000000-0000-4000-8000-0000000000a1', RESTO2 = '00000000-0000-4000-8000-0000000000b2';
const IMG = 'https://images.exemple.sn/banniere-banc.webp', LOGO = 'https://images.exemple.sn/logo-banc.webp';
let TH, TH_CODE;
const SANS_PAGE = { waitForTimeout: async () => {} };
function publier(id) { const p = sql(ADMIN, 'tr_admin_theme_publier', { p_theme: id, p_confirmation: 'je confirme que je publie' }); if (!p.ok && !/déjà/.test(p.message || '')) for (const a of ['demander_validation', 'valider', 'publier', 'rendre_disponible']) sql(ADMIN, 'tr_admin_theme_action', { p_theme: id, p_action: a }); const r = sql(ADMIN, 'tr_admin_theme_commerce', { p_theme: id, p_reglages: { type_acces: 'gratuit', visible_boutique: true, utilisation_autorisee: true } }); if (!r.ok) throw new Error(r.message); }
function preparer() {
  psql(`update public.tr_theme_reglages set laboratoire_actif=true, exposition_restaurants=true, module_actif=true, boutique_active=true, utilisation_active=true, personnalisation_active=true, previsualisations_autorisees=true, consultations_autorisees=true where id=1`);
  TH = psql(`select id from public.tr_themes where slug='prestige'`); publier(TH);
  const c = sql(ADMIN, 'tr_admin_theme_creer', { p_meta: { nom: 'Bloc de code banc', slug: 'code-banc' }, p_definition: { schema: 2, tokens: {}, pages: [{ id: 'pgb', nom: 'Accueil', chemin: '', sections: [{ id: 'cdbanc', type: 'code', styles: { d: {}, t: {}, m: {} },
    props: { rendu: 'isole', hauteur: 420, css: 'h1{color:#123456;font-size:40px}', js: 'document.body.dataset.ok="1";',
      html: '<header><img src="https://images.exemple.sn/logo-code.webp" alt="logo" width="80" height="80"><h1>Titre du bloc de code</h1><p>Paragraphe du bloc</p><a class="btn" href="#menu">Voir le menu</a><nav><a href="https://instagram.com/banc">IG</a> <a href="https://facebook.com/banc">FB</a></nav></header>' } }] }] } });
  if (!c.ok) throw new Error('création thème code : ' + c.message);
  TH_CODE = c.data.id || c.data.theme_id || psql(`select id from public.tr_themes where slug='code-banc'`); publier(TH_CODE);
  psql(`set session_replication_role = replica; delete from public.tr_theme_perso_versions; delete from public.tr_theme_perso_sites; delete from public.tr_theme_affectations where restaurant_id in ('${RESTO}','${RESTO2}')`);
  psql(`insert into public.restaurants (id, name, slug, owner_id) values ('${RESTO2}', 'Second restaurant banc', 'second-banc', '00000000-0000-0000-0000-00000000c0c0') on conflict do nothing`);
  const u = sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: TH }); if (!u.ok) throw new Error('application : ' + u.message);
  psql(`insert into public.tr_theme_affectations (restaurant_id, theme_id, version_id, acces) select '${RESTO2}', id, version_publiee_id, 'gratuit' from public.tr_themes where id='${TH}'`);
  // Le second restaurant a SA personnalisation publiée (doit rester intacte).
  psql(`insert into public.tr_theme_perso_sites (restaurant_id, theme_id, brouillon, publie, publie_le) values ('${RESTO2}', '${TH}', '{"v":1,"tokens":{"primary":"#00aa55"}}', '{"v":1,"tokens":{"primary":"#00aa55"}}', now())`);
}
const empreinteTheme = () => psql(`select md5(string_agg(definition::text, '|' order by id)) from public.tr_theme_versions where theme_id='${TH}'`);
(async () => {
  preparer();
  const empreinte0 = empreinteTheme(), autre0 = psql(`select publie::text from public.tr_theme_perso_sites where restaurant_id='${RESTO2}'`);
  const browser = await chromium.launch();
  let { ctx, page } = await contexte(browser, 'gestionnaire', false);
  const dialogues = []; page.on('dialog', d => { dialogues.push(d.message().slice(0, 60)); d.accept(); });
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  const apercu = () => page.frames().find(f => /tr_editeur=perso/.test(f.url()));
  const ev = (fn, a) => apercu().evaluate(fn, a);
  const noeuds = type => page.evaluate(t => trpTousNoeuds(t).map(n => n.id), type);
  const attendreApercu = async (fn, a, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { try { if (await ev(fn, a)) return true; } catch (e) {} await page.waitForTimeout(250); } throw new Error('aperçu : condition non atteinte'); };
  const ouvrir = async () => { await page.evaluate(() => trpOuvrir()); await attendre(page, () => trp.arbre && trp.arbre.length > 0, null, 30000); await page.waitForTimeout(400); };

  await etape(page, '01 Ouvrir « Mon thème » puis l’éditeur visuel : vrai site affiché, arborescence chargée', async () => {
    await attendre(page, () => typeof setDashSection === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id, null, 30000);
    await page.waitForTimeout(1200); await page.evaluate(() => { setDashSection('themes'); });
    await attendre(page, () => trThemesG && trThemesG.donnees && trThemesG.donnees.actuel, null, 20000);
    await page.evaluate(() => trThAller('actuel')); await page.waitForTimeout(500);
    const bouton = await page.evaluate(() => !!document.querySelector('.trth-editeur-carte button'));
    await page.click('.trth-editeur-carte button'); await attendre(page, () => trp.arbre && trp.arbre.length > 0, null, 30000);
    const r = await page.evaluate(() => ({ elements: trp.arbre.length, theme: trp.nomTheme }));
    if (!bouton || !r.elements) throw new Error(JSON.stringify(r)); return `${r.theme} : ${r.elements} sections sélectionnables`;
  }, 'mt01_editeur');
  const sections = await noeuds('section'), titres = await noeuds('titre'), boutons = await noeuds('bouton'), textes = await noeuds('texte'), logos = await noeuds('logo');
  const banniere = await page.evaluate(ids => ids.find(id => { const n = trpNoeud(id); const t = JSON.stringify(n); return /"type":"titre"/.test(t) && /"type":"bouton"/.test(t); }) || ids[0], sections);
  const titre = await page.evaluate(([b]) => { let r = null; const v = n => { if (!n || r) return; if (n.type === 'titre') r = n.id; (n.children || []).forEach(v); }; v(trpNoeud(b)); return r; }, [banniere]);
  const bouton = await page.evaluate(([b]) => { let r = null; const v = n => { if (!n || r) return; if (n.type === 'bouton') r = n.id; (n.children || []).forEach(v); }; v(trpNoeud(b)); return r; }, [banniere]);

  await etape(page, '02 Sélectionner la bannière : survol encadré puis clic précis sur le titre ; « Parent » remonte à la section', async () => {
    const f = apercu(); await f.hover(`[data-trb="${titre}"]`); await page.waitForTimeout(200);
    const survol = await ev(() => { const c = document.querySelector('.trp-cadre.survol'); return c && c.style.display === 'block' && c.textContent; });
    await f.click(`[data-trb="${titre}"]`); await attendre(page, () => trp.sel && trp.sel.kind === 'noeud', null, 5000);
    const sel = await page.evaluate(() => trp.sel.id);
    await ev(() => { const b = document.querySelector('.trp-etiquette [data-a="parent"]'); if (b) b.click(); }); await page.waitForTimeout(400);
    let p = await page.evaluate(() => trp.sel.id);
    for (let k = 0; k < 6 && p !== banniere; k++) { await ev(() => { const b = document.querySelector('.trp-cadre:not(.survol) [data-a="parent"]'); if (b) b.click(); }); await page.waitForTimeout(300); p = await page.evaluate(() => trp.sel.id); }
    const panneau = await page.evaluate(() => document.querySelector('.trp-sel-tete strong').textContent);
    if (!survol || sel !== titre || p !== banniere) throw new Error(JSON.stringify({ survol, sel, titre, p, banniere }));
    return `survol « ${survol} », titre sélectionné seul, puis section (${panneau})`;
  }, 'mt02_selection');
  await etape(page, '03 Remplacer la photo de la bannière (médiathèque) : visible immédiatement', async () => {
    await page.evaluate(([id, u]) => { trp.sel = { kind: 'noeud', id }; trpMajPanneau(); return trpMediatheque(x => trpSetStyle(id, 'fondImage', x)).then(() => trpChoisirImage(u)); }, [banniere, IMG]);
    await attendreApercu(([id, u]) => getComputedStyle(document.querySelector(`[data-trb="${id}"]`)).backgroundImage.includes(u), [banniere, IMG]);
    return 'image de fond remplacée';
  }, 'mt03_photo');
  await etape(page, '04 Modifier le titre et la description de la bannière (panneau + double-clic dans l’aperçu)', async () => {
    await page.evaluate(id => { trp.sel = { kind: 'noeud', id }; trpMajPanneau(); }, titre);
    await page.fill('#trpPanneau .trp-acc textarea', 'Bienvenue chez nous — banc'); await page.waitForTimeout(500);
    await attendreApercu(id => document.querySelector(`[data-trb="${id}"]`).innerText.includes('Bienvenue chez nous — banc'), titre);
    const desc = await page.evaluate(([b]) => { let r = null; const v = n => { if (!n || r) return; if (n.type === 'texte') r = n.id; (n.children || []).forEach(v); }; v(trpNoeud(b)); return r; }, [banniere]);
    if (desc) { await page.evaluate(id => trpSetProp(id, 'html', trpTexteEnHtml('Cuisine du jour, fraîche et généreuse.')), desc); await attendreApercu(id => document.querySelector(`[data-trb="${id}"]`).innerText.includes('fraîche et généreuse'), desc); }
    return desc ? 'titre et description modifiés' : 'titre modifié (pas de description dans cette bannière)';
  }, 'mt04_textes');
  await etape(page, '05 Bouton : texte, destination externe (lien invalide refusé)', async () => {
    await page.evaluate(id => { trp.sel = { kind: 'noeud', id }; trpMajPanneau(); trpSetProp(id, 'texte', 'Réserver une table'); trpSetProp(id, 'action', 'lien'); trpMajPanneau(); }, bouton);
    const champ = page.locator('#trpPanneau input[placeholder="https://…"]').first();
    await champ.fill('javascript:alert(1)'); await champ.dispatchEvent('change'); await page.waitForTimeout(200);
    const refuse = await page.evaluate(id => !trpVProp(id, 'cible') || trpVProp(id, 'cible') !== 'javascript:alert(1)', bouton);
    await champ.fill('https://reservation.exemple.sn/table'); await champ.dispatchEvent('change');
    await attendreApercu(id => { const a = document.querySelector(`[data-trb="${id}"] a, a[data-trb="${id}"]`); return a && a.getAttribute('href') === 'https://reservation.exemple.sn/table' && /Réserver une table/.test(a.textContent); }, bouton);
    const options = await page.evaluate(() => [...document.querySelectorAll('#trpPanneau select')][0].options.length);
    if (!refuse) throw new Error('lien javascript accepté'); return `lien sûr appliqué, lien javascript refusé, ${options} actions réelles proposées`;
  }, 'mt05_bouton');
  await etape(page, '06 Sélectionner un paragraphe et remplacer son texte', async () => {
    const t = textes.find(x => x) ; await apercu().click(`[data-trb="${t}"]`); await attendre(page, () => trp.sel && trp.sel.kind === 'noeud', null, 5000);
    await page.fill('#trpPanneau .trp-acc textarea', 'Nouveau paragraphe de présentation du restaurant.'); await page.waitForTimeout(400);
    await attendreApercu(id => document.querySelector(`[data-trb="${id}"]`).innerText.includes('Nouveau paragraphe de présentation'), t);
    return 'paragraphe remplacé';
  });
  await etape(page, '07 Sélectionner le logo (dans l’en-tête) et le remplacer : tous les logos du site suivent', async () => {
    await apercu().click('.trb-logo'); await attendre(page, () => trp.sel && trp.sel.kind === 'logo', null, 6000);
    const titreP = await page.evaluate(() => document.querySelector('.trp-sel-tete strong').textContent);
    await page.evaluate(u => trpMediatheque(x => { trpModifier(S => { S.logo = Object.assign({}, S.logo, { src: x, taille: 60 }); }); }).then(() => trpChoisirImage(u)), LOGO);
    await attendreApercu(u => { const l = [...document.querySelectorAll('.trb-logo img')]; return l.length && l.every(i => i.getAttribute('src') === u && i.style.height === '60px'); }, LOGO);
    const n = await ev(() => document.querySelectorAll('.trb-logo img').length);
    return `panneau « ${titreP} » ; ${n} logo(s) remplacé(s), hauteur 60 px`;
  }, 'mt07_logo');
  await etape(page, '08-10 Réseaux : ajouter X, modifier son lien, supprimer un autre réseau', async () => {
    // Le bloc réseaux de ce thème est sur la page « Infos » : changement de page dans l'éditeur.
    const chemin = await page.evaluate(() => { const p = trp.def.pages.find(p => JSON.stringify(p).includes('"reseaux_sociaux"')); return p ? p.chemin : ''; });
    await page.evaluate(c => trpAllerPage(c), chemin); await attendreApercu(() => !!document.querySelector('[data-trb-type="reseaux_sociaux"]'), null, 10000);
    await page.evaluate(() => { trp.sel = null; trp.onglet = 'site'; trpMajPanneau(); trpReseauAjouter(); });
    await page.click('.trp-icones button[data-r="x"]'); await page.fill('#trpNouvUrl', 'https://x.com/restaurant_banc'); await page.evaluate(() => trpReseauValider());
    await attendreApercu(() => !!document.querySelector('[data-trb-reseau="x"][href="https://x.com/restaurant_banc"]'));
    const avant = await page.evaluate(() => trpReseauxActuels().length);
    const i = await page.evaluate(() => trpReseauxActuels().findIndex(r => r.reseau === 'x'));
    await page.evaluate(i => trpReseauModifier(i, 'https://x.com/restaurant_banc_2'), i);
    await attendreApercu(() => !!document.querySelector('[data-trb-reseau="x"][href="https://x.com/restaurant_banc_2"]'));
    const autre = await page.evaluate(() => trpReseauxActuels().find(r => r.reseau !== 'x'));
    if (autre) { await page.evaluate(k => trpReseauSupprimer(trpReseauxActuels().findIndex(r => r.reseau === k)), autre.reseau); await attendreApercu(k => !document.querySelector(`[data-trb-reseau="${k}"]`) && !!document.querySelector('[data-trb-reseau="x"]'), autre.reseau); }
    return `${avant} réseau(x) après ajout ; lien modifié ; ${autre ? autre.reseau + ' supprimé, X conservé' : 'aucun autre réseau à supprimer'}`;
  }, 'mt08_reseaux');
  await etape(page, '11 Masquer puis rétablir le bloc réseaux (données conservées)', async () => {
    await page.evaluate(() => trpReseauxBloc(true));
    await attendreApercu(() => [...document.querySelectorAll('[data-trb-type="reseaux_sociaux"]')].every(e => getComputedStyle(e).display === 'none'));
    const conserve = await page.evaluate(() => trpReseauxActuels().some(r => r.reseau === 'x'));
    await page.evaluate(() => trpReseauxBloc(false));
    await attendreApercu(() => [...document.querySelectorAll('[data-trb-type="reseaux_sociaux"]')].some(e => getComputedStyle(e).display !== 'none'));
    if (!conserve) throw new Error('liste perdue'); return 'masqué, liste conservée, rétabli';
  });
  await page.evaluate(() => trpAllerPage('')); await page.waitForTimeout(1200);
  await etape(page, '12 Polices et couleurs : couleur principale + police des titres par rôle', async () => {
    await page.evaluate(() => { trpModifier(S => { S.tokens = Object.assign({}, S.tokens, { primary: '#7a1fa2' }); S.typo = { titres: { police: 'Bebas Neue', graisse: '700' } }; }); });
    await attendreApercu(id => { const n = document.querySelector(`[data-trb="${id}"]`); const h = n.matches('h1,h2') ? n : n.querySelector('h1,h2'); return h && /Bebas Neue/.test(getComputedStyle(h).fontFamily); }, titre);
    return 'police « Bebas Neue » sur les titres, couleur principale modifiée';
  }, 'mt12_typo');
  await etape(page, 'Couleurs réelles : le sélecteur affiche la vraie couleur de fond ; il reste ouvert pendant les réglages', async () => {
    await page.evaluate(() => { trp.sel = null; trp.reel = null; }); await ev(id => document.querySelector(`[data-trb="${id}"]`).click(), banniere); await attendre(page, () => trp.sel && trp.reel && trp.reel.fond, null, 6000);
    const r = await page.evaluate(() => { const i = [...document.querySelectorAll('#trpPanneau input[type=color]')].find(x => x.closest('.trp-champ') && /fond/i.test(x.closest('.trp-champ').textContent)); return { val: i && i.value, reel: trpHex(trp.reel.fond) }; });
    const vraie = await ev(id => getComputedStyle(document.querySelector(`[data-trb="${id}"]`)).backgroundColor, banniere);
    const ok1 = r.val && r.val === r.reel && r.val !== '#000000';
    // le champ couleur et le curseur d'opacité ne sont pas recréés pendant les réglages
    const meme = await page.evaluate(async () => { const c = [...document.querySelectorAll('#trpPanneau input[type=color]')].find(x => /fond/i.test(x.closest('.trp-champ').textContent)), o = [...document.querySelectorAll('#trpPanneau input[type=range]')].find(x => /Opacité/.test(x.closest('.trp-champ').textContent));
      c.value = '#3366cc'; c.dispatchEvent(new Event('input', { bubbles: true })); for (const v of [80, 60, 40]) { o.value = v; o.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 300)); }
      await new Promise(r => setTimeout(r, 900)); return document.contains(c) && document.contains(o); });
    try { await attendreApercu(id => { const e = document.querySelector(`[data-trb="${id}"]`); return getComputedStyle(e).backgroundColor === 'rgb(51, 102, 204)' && getComputedStyle(e).opacity === '0.4'; }, banniere); } catch (e) { throw new Error(JSON.stringify(await ev(id => { const e = document.querySelector(`[data-trb="${id}"]`); return [getComputedStyle(e).backgroundColor, getComputedStyle(e).opacity]; }, banniere)) + ' ' + JSON.stringify(await page.evaluate(id => (trp.S.noeuds[id] || {}).styles, banniere))); }
    if (!ok1 || !meme) throw new Error(JSON.stringify({ r, vraie, meme })); return `couleur affichée ${r.val} (réelle ${vraie}) ; champs conservés pendant 4 réglages ; aperçu à jour`;
  }, 'mt_couleurs');
  await etape(page, 'Listes d’images / diapositives : chaque image se remplace seule, ajout, ordre, suppression', async () => {
    const g = await page.evaluate(() => { const n = trpTousNoeuds().find(n => (TRB.widgets[n.type].champs || []).some(c => c.type === 'liste' && (c.sousChamps || []).some(x => x.type === 'image'))); if (!n) return null; const c = TRB.widgets[n.type].champs.find(c => c.type === 'liste' && c.sousChamps.some(x => x.type === 'image')); return { id: n.id, cle: c.cle, img: c.sousChamps.find(x => x.type === 'image').cle }; });
    if (!g) return 'aucun élément à images multiples dans ce thème (non applicable)';
    const avant = await page.evaluate(g => JSON.stringify(trpVProp(g.id, g.cle)), g);
    await page.evaluate(g => { trpListe(g.id, g.cle, l => { if (!l.length) l.push({}); l.push(JSON.parse(JSON.stringify(l[0]))); }); trpListe(g.id, g.cle, l => { l[1][g.img] = 'https://images.exemple.sn/diapo-2.webp'; }); }, g);
    const l = await page.evaluate(g => trpVProp(g.id, g.cle), g);
    const ind = l[1][g.img] === 'https://images.exemple.sn/diapo-2.webp' && l[0][g.img] !== l[1][g.img];
    await page.evaluate(g => trpListe(g.id, g.cle, l => { [l[0], l[1]] = [l[1], l[0]]; }), g);
    const ordre = await page.evaluate(g => trpVProp(g.id, g.cle)[0][g.img], g);
    await page.evaluate(g => trpListe(g.id, g.cle, l => { l.splice(0, 1); }), g);
    const n = await page.evaluate(g => trpVProp(g.id, g.cle).length, g);
    if (!ind || ordre !== 'https://images.exemple.sn/diapo-2.webp' || n !== l.length - 1) throw new Error(JSON.stringify({ ind, ordre, n }));
    return `${g.cle} : remplacement indépendant, ordre et suppression OK (avant ${JSON.parse(avant || '[]').length} élément(s))`;
  });
  await etape(page, '13 Ordinateur → téléphone → tablette : la zone d’aperçu est réellement redimensionnée', async () => {
    const l = {};
    for (const k of ['m', 't', 'd']) { await page.evaluate(x => trpAppareil(x), k); await page.waitForTimeout(500); l[k] = await ev(() => innerWidth); }
    if (l.m !== 390 || l.t !== 820 || l.d !== 1280) throw new Error(JSON.stringify(l));
    await page.evaluate(() => trpAppareil('m')); await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, 'mt13_telephone.png') }); await page.evaluate(() => trpAppareil('d'));
    return `largeurs : téléphone ${l.m}, tablette ${l.t}, ordinateur ${l.d}`;
  });
  await etape(page, '14 Brouillon enregistré automatiquement (rien publié)', async () => {
    await page.evaluate(() => trpSauverMaintenant());
    const r = psql(`select (brouillon->'noeuds') is not null, publie is null, jsonb_array_length(brouillon->'reseaux') from public.tr_theme_perso_sites where restaurant_id='${RESTO}'`);
    if (!r.startsWith('t|t|')) throw new Error(r); return 'brouillon en base, aucune publication : ' + r;
  });
  await etape(page, '15-16 Quitter (modifications non publiées → brouillon) puis rouvrir : brouillon retrouvé', async () => {
    await page.evaluate(() => trpQuitter()); await attendre(page, () => /non publiées/.test((document.querySelector('#trpModale h3') || {}).textContent || ''), null, 5000);
    const choix = await page.evaluate(() => [...document.querySelectorAll('.trp-choix button')].map(b => b.textContent));
    await page.click('.trp-choix button:nth-child(2)'); await attendre(page, () => !document.getElementById('trpEditeur'), null, 8000);
    await ouvrir();
    try { await attendreApercu(id => document.querySelector(`[data-trb="${id}"]`).innerText.includes('Bienvenue chez nous — banc'), titre, 20000); } catch (e) { throw new Error(JSON.stringify(await ev(id => { const n = document.querySelector(`[data-trb="${id}"]`); return n ? n.innerText.slice(0, 80) : 'absent'; }, titre)) + ' S=' + JSON.stringify(await page.evaluate(id => (trp.S.noeuds || {})[id], titre)).slice(0, 200)); }
    const r = await page.evaluate(() => ({ modifie: trp.modifie, reseaux: trpReseauxActuels().length }));
    if (choix.length !== 4 || !r.modifie) throw new Error(JSON.stringify({ choix, r })); return `4 choix proposés ; brouillon retrouvé (${r.reseaux} réseaux)`;
  }, 'mt16_reouverture');
  await etape(page, 'Erreurs : image http refusée, conflit de modification détecté, enregistrement suspendu', async () => {
    const avant = await page.evaluate(() => JSON.stringify(trp.S));
    await page.evaluate(() => { trp.choixImage = () => { throw new Error('ne doit pas être appelé'); }; trpChoisirImage('http://non-securise.exemple/a.png'); });
    const inchange = await page.evaluate(a => JSON.stringify(trp.S) === a, avant);
    psql(`update public.tr_theme_perso_sites set brouillon_maj_le = now() + interval '1 minute' where restaurant_id='${RESTO}'`);
    await page.evaluate(id => trpSetProp(id, 'texte', 'Conflit ?'), titre); await page.evaluate(() => trpSauverMaintenant());
    const conflit = await page.evaluate(() => /modifié ailleurs/.test((document.querySelector('#trpModale') || {}).innerText || ''));
    const enBase = psql(`select brouillon::text like '%Conflit ?%' from public.tr_theme_perso_sites where restaurant_id='${RESTO}'`);
    if (!inchange || !conflit || enBase !== 'f') throw new Error(JSON.stringify({ inchange, conflit, enBase }));
    await page.evaluate(() => { trpFermerModale(); trpFermer(true); }); await ouvrir();
    return 'image non sécurisée refusée ; conflit affiché, rien écrasé';
  }, 'mt_conflit');
  await etape(page, '17 Publier : vérification, confirmation, version publique de CE restaurant', async () => {
    await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 8000);
    const resume = await page.evaluate(() => document.querySelector('#trpModale').innerText.slice(0, 200));
    await page.click('#trpPublierOk'); await attendre(page, () => !trp.modifie && trp.publieLe, null, 8000);
    const r = psql(`select publie is not null and publie = brouillon, (select count(*) from public.tr_theme_perso_versions where restaurant_id='${RESTO}') from public.tr_theme_perso_sites where restaurant_id='${RESTO}'`);
    if (r !== 't|1') throw new Error(r); return 'publié (1 version) — ' + resume.replace(/\s+/g, ' ').slice(0, 120);
  }, 'mt17_publier');
  await ctx.close();

  // 18 — Site public : lecture anonyme de la version publiée, rendu par le même moteur.
  ({ ctx, page } = await contexte(browser, 'vitrine', false));
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await etape(page, '18 Site public : les modifications publiées s’affichent (lecture anonyme)', async () => {
    await attendre(page, () => typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id && typeof trThemeCharger === 'function', null, 30000);
    await page.evaluate(() => { if (typeof setView === 'function') setView('storefront'); }); await page.waitForTimeout(800);
    await page.evaluate(async id => { const t = await trThemeCharger(id); trThemeEtat.theme = t; trThemeAppliquerDom(t); }, RESTO);
    // Page « Infos » (réseaux) : même lien que celui d'un visiteur (#/chemin).
    const cheminInfos = await page.evaluate(() => { const p = (trThemeEtat.theme.definition.pages || []).find(p => JSON.stringify(p).includes('"reseaux_sociaux"')); return p ? p.chemin : ''; });
    await attendre(page, ([t, b]) => { const e = document.querySelector(`[data-trb="${t}"]`); return e && e.innerText.includes('Bienvenue chez nous — banc') && getComputedStyle(document.querySelector(`[data-trb="${b}"]`)).backgroundImage.includes('banniere-banc'); }, [titre, banniere], 15000);
    await page.evaluate(c => { location.hash = '#/' + c; trThemeAppliquerDom(trThemeEtat.theme); }, cheminInfos);
    await page.waitForTimeout(800);
    const x = await page.evaluate(() => !!document.querySelector('[data-trb-reseau="x"]'));
    const d = await debordement(page);
    if (!x) throw new Error('réseau X absent'); return `titre, bannière et réseaux publiés visibles ; débordement ${d}px`;
  }, 'mt18_public');
  await ctx.close();

  await etape(SANS_PAGE, '19 Isolation : le second restaurant (même thème) garde sa personnalisation ; le thème commun est intact', async () => {
    const autre = psql(`select publie::text from public.tr_theme_perso_sites where restaurant_id='${RESTO2}'`);
    const pub2 = sql(null, 'tr_theme_perso_public', { p_restaurant: RESTO2 }).data;
    const lire2 = sql(PROPRIO, 'tr_theme_perso_lire', { p_restaurant: RESTO2 }), ecrire2 = sql(PROPRIO, 'tr_theme_perso_enregistrer', { p_restaurant: RESTO2, p_theme: TH, p_contenu: { v: 1 } });
    if (autre !== autre0 || pub2.surcharges.tokens.primary !== '#00aa55' || empreinteTheme() !== empreinte0 || lire2.ok || ecrire2.ok) throw new Error(JSON.stringify({ autre, lire2: lire2.ok, ecrire2: ecrire2.ok }));
    return 'restaurant B inchangé ; lecture/écriture de B refusées au gestionnaire de A ; définition du thème identique (empreinte)';
  });
  await etape(SANS_PAGE, 'Serveur : contenus dangereux refusés (javascript:, image collée, script), anonyme refusé', async () => {
    const r1 = sql(PROPRIO, 'tr_theme_perso_enregistrer', { p_restaurant: RESTO, p_theme: TH, p_contenu: { noeuds: { a: { props: { cible: 'javascript:alert(1)' } } } } });
    const r2 = sql(PROPRIO, 'tr_theme_perso_enregistrer', { p_restaurant: RESTO, p_theme: TH, p_contenu: { noeuds: { a: { props: { src: 'data:image/png;base64,AAAA' } } } } });
    const r3 = sql(PROPRIO, 'tr_theme_perso_enregistrer', { p_restaurant: RESTO, p_theme: TH, p_contenu: { noeuds: { a: { props: { texte: '<script>x</script>' } } } } });
    const r4 = sql(null, 'tr_theme_perso_lire', { p_restaurant: RESTO }), r5 = sql(PROPRIO, 'tr_theme_perso_enregistrer', { p_restaurant: RESTO, p_theme: TH_CODE, p_contenu: {} });
    let sup = ''; try { psql(`delete from public.tr_theme_perso_versions`); } catch (e) { sup = String(e.stderr || ''); }
    if (r1.ok || r2.ok || r3.ok || r4.ok || r5.ok || !/ni modifiée ni supprimée/.test(sup)) throw new Error(JSON.stringify([r1.ok, r2.ok, r3.ok, r4.ok, r5.ok, sup.slice(0, 80)]));
    return 'les 5 tentatives refusées ; versions publiées non effaçables';
  });

  // Thème « bloc de code » (même structure que NAYA) : sélection et retouches DANS le cadre isolé.
  sql(PROPRIO, 'tr_theme_utiliser', { p_restaurant: RESTO, p_theme: TH_CODE });
  ({ ctx, page } = await contexte(browser, 'gestionnaire', false)); page.on('dialog', d => d.accept());
  await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
  await attendre(page, () => typeof trpOuvrir === 'function' && typeof RESTAURANT !== 'undefined' && RESTAURANT && RESTAURANT.id, null, 30000); await page.waitForTimeout(1200);
  const cadreCode = () => page.frames().find(f => f.url() === 'about:srcdoc' && f.parentFrame() && /tr_editeur=perso/.test(f.parentFrame().url()));
  await etape(page, 'Bloc de code (type NAYA) : arborescence, sélection du titre, texte et réseau modifiés dans le cadre isolé', async () => {
    await ouvrir();
    await page.evaluate(() => trpPoster({ type: 'trp-arbre-code', code: 'cdbanc' })); await attendre(page, () => (trp.arbreCode.cdbanc || []).length > 3, null, 10000);
    const h1 = await page.evaluate(() => trp.arbreCode.cdbanc.find(x => x.balise === 'h1').chemin);
    await cadreCode().click('h1'); await attendre(page, () => trp.sel && trp.sel.kind === 'code' && trp.sel.info.balise === 'h1', null, 6000);
    await page.fill('#trpPanneau .trp-acc textarea', 'Titre personnalisé dans le code');
    await attendre(page, () => true, null, 300);
    const t0 = Date.now(); let ok = false; while (Date.now() - t0 < 6000 && !ok) { ok = await cadreCode().evaluate(() => document.querySelector('h1').textContent === 'Titre personnalisé dans le code'); await page.waitForTimeout(250); }
    const ig = await page.evaluate(() => trp.arbreCode.cdbanc.find(x => x.balise === 'a' && /IG/.test(x.texte)).chemin);
    await page.evaluate(c => trpPoster({ type: 'trp-selectionner', code: 'cdbanc', chemin: c }), ig);
    await cadreCode().click('nav a:first-child'); await attendre(page, () => trp.sel && trp.sel.info && trp.sel.info.reseau, null, 6000);
    await page.evaluate(c => trpSetCode('cdbanc', c, 'masque', true), ig); await page.waitForTimeout(600);
    const masque = await cadreCode().evaluate(() => getComputedStyle(document.querySelector('nav a:first-child')).display === 'none' && getComputedStyle(document.querySelector('nav a:last-child')).display !== 'none');
    const js = await cadreCode().evaluate(() => document.body.dataset.ok === '1');
    const p = await page.evaluate(() => trp.arbreCode.cdbanc.find(x => x.balise === 'p').chemin);
    await page.evaluate(c => trpSetCode('cdbanc', c, 'image', 'https://images.exemple.sn/logo-image.webp'), p); await page.waitForTimeout(600);
    const logoImg = await cadreCode().evaluate(() => { const i = document.querySelector('p img.trp-logo-img'); return !!i && i.getAttribute('src') === 'https://images.exemple.sn/logo-image.webp'; });
    await page.evaluate(c => trpSetCode('cdbanc', c, 'image', ''), p); await page.waitForTimeout(600);
    const retour = await cadreCode().evaluate(() => document.querySelector('p').textContent === 'Paragraphe du bloc');
    if (!logoImg || !retour) throw new Error(JSON.stringify({ logoImg, retour }));
    if (!ok || !masque || !js) throw new Error(JSON.stringify({ ok, masque, js, h1 })); return 'titre modifié, Instagram retiré (Facebook conservé), JavaScript du thème toujours actif';
  }, 'mt_code');
  await etape(page, 'Bloc de code : publication puis rendu public avec les retouches', async () => {
    await page.evaluate(() => trpPublier()); await attendre(page, () => document.getElementById('trpPublierOk'), null, 8000); await page.click('#trpPublierOk');
    await attendre(page, () => !trp.modifie && trp.publieLe, null, 8000);
    const pub = sql(null, 'tr_theme_perso_public', { p_restaurant: RESTO }).data;
    if (!pub || pub.theme_id !== TH_CODE || !JSON.stringify(pub.surcharges.code).includes('Titre personnalisé')) throw new Error(JSON.stringify(pub).slice(0, 200));
    return 'version publiée lue par le site public pour le thème code';
  });
  await ctx.close(); await browser.close();
  psql(`set session_replication_role = replica; delete from public.tr_theme_affectations where restaurant_id in ('${RESTO}','${RESTO2}')`);
  for (const e of journal.etapes) console.log(`${e.ok ? 'OK    ' : 'ECHEC '}${e.nom} — ${e.detail}${e.erreurs && e.erreurs.length ? ' | ' + e.erreurs.join(' | ') : ''}`);
  console.log(`${journal.etapes.filter(e => e.ok).length}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
