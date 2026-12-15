// Banc LOCAL : emplacement et présentation de l'entrée « Thèmes et personnalisation » du gestionnaire.
// Ordinateur : entrée du menu latéral entre « Personnel » et « Paramètres ».
// Téléphone / tablette : petit bouton blanc juste sous « Ajouter un nouveau plat », avant « Mon compte » (Paramètres).
// Vérifie aussi module activé / désactivé (contrôle serveur) et l'absence d'accès non autorisé.
// Aucune connexion distante : base PostgreSQL locale (tl_ui) + mode démonstration du site.
// Usage : node banc_entree_themes.js <dossier_sortie>
const { chromium, fs, path, execFileSync, OUT, HOTE, journal, contexte, etape, attendre, debordement } = require('./banc_commun');

function reglerModule(actif) {
  const v = actif ? 'true' : 'false';
  execFileSync('psql', ['-h', '/tmp/pgtl', '-p', '5499', '-U', 'postgres', '-d', 'tl_ui', '-qAt', '-c',
    `update public.tr_theme_reglages set laboratoire_actif = ${v}, exposition_restaurants = ${v}, module_actif = ${v} where id = 1`]);
}

const LARGEURS_MOBILES = [360, 390, 414, 768];

(async () => {
  const browser = await chromium.launch();
  const mesures = {};
  for (const actif of [true, false]) {
    reglerModule(actif);
    const tag = actif ? 'actif' : 'inactif';

    /* ------------------------------ ORDINATEUR ------------------------------ */
    {
      const { ctx, page } = await contexte(browser, 'gestionnaire');
      await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
      await etape(page, `[${tag}] ordinateur : menu latéral`, async () => {
        await attendre(page, () => document.querySelectorAll('#dashNav .nav-item').length > 3);
        await page.waitForTimeout(actif ? 2500 : 2500);
        const r = await page.evaluate(() => {
          const items = [...document.querySelectorAll('#dashNav .nav-item')];
          const info = b => { const q = b.getBoundingClientRect(), s = getComputedStyle(b); return { key: b.dataset.key, label: b.textContent.trim(), x: Math.round(q.left), w: Math.round(q.width), h: Math.round(q.height), icone: !!b.querySelector('.nav-icon svg, .nav-icon [data-icon], .nav-icon i'), police: s.fontSize }; };
          return items.map(info);
        });
        mesures[`ordinateur_${tag}`] = r;
        const keys = r.map(x => x.key), i = keys.indexOf('themes');
        if (actif) {
          if (i < 0) throw new Error('entrée absente : ' + keys.join(','));
          if (keys[i - 1] !== 'staff' || keys[i + 1] !== 'settings') throw new Error('mauvais emplacement : ' + keys.join(','));
          const t = r[i], ref = r[i - 1];
          if (t.x !== ref.x || t.w !== ref.w || t.h !== ref.h || t.police !== ref.police) throw new Error('alignement différent : ' + JSON.stringify([t, ref]));
          if (!t.icone) throw new Error('icône absente');
          if (!/Thème/.test(t.label)) throw new Error('libellé : ' + t.label);
        } else if (i >= 0) throw new Error('entrée visible alors que le module est désactivé');
        return keys.join(' > ');
      });
      await page.screenshot({ path: path.join(OUT, `ordinateur_${tag}_menu.png`), clip: { x: 0, y: 0, width: 520, height: 950 } });
      if (actif) {
        await etape(page, `[${tag}] ordinateur : le clic ouvre la rubrique`, async () => {
          await page.click('#dashNav .nav-item[data-key="themes"]');
          await page.waitForTimeout(1500);
          const r = await page.evaluate(() => ({ section: state.dashSection, actif: document.querySelector('#dashNav .nav-item.active')?.dataset.key, rubrique: !!document.querySelector('#dashContent .trth-tabs, #dashContent [class*="trth"]'), url: location.search }));
          if (r.section !== 'themes' || r.actif !== 'themes' || !r.rubrique) throw new Error(JSON.stringify(r));
          return r;
        }, `ordinateur_${tag}_rubrique`);
      } else {
        await etape(page, `[${tag}] ordinateur : adresse directe ?page=themes refusée, serveur refuse le catalogue`, async () => {
          await page.goto(`https://${HOTE}/?demo=gestionnaire&page=themes`, { waitUntil: 'load' }); await page.waitForTimeout(4000);
          const r = await page.evaluate(async () => { const { error } = await supabaseClient.rpc('tr_theme_catalogue', { p_restaurant: RESTAURANT.id }); return { section: state.dashSection, rubrique: !!document.querySelector('#dashContent .trth-tabs'), serveur: error ? 'refus' : 'accepté' }; });
          if (r.section === 'themes' || r.rubrique || r.serveur !== 'refus') throw new Error(JSON.stringify(r));
          return r;
        });
      }
      await ctx.close();
    }

    /* ------------------------------ TÉLÉPHONE / TABLETTE ------------------------------ */
    for (const largeur of LARGEURS_MOBILES) {
      const { ctx: c2, page } = await contexte(browser, 'gestionnaire', true);
      await page.setViewportSize({ width: largeur, height: largeur >= 700 ? 1024 : 844 });
      await page.goto(`https://${HOTE}/?demo=gestionnaire`, { waitUntil: 'load' });
      await etape(page, `[${tag}] mobile ${largeur}px : bouton sous « Ajouter un nouveau plat », avant « Mon compte »`, async () => {
        await attendre(page, () => !!document.querySelector('.tr-mobile-account'));
        await page.waitForTimeout(2500);
        const r = await page.evaluate(() => {
          const rect = el => { if (!el) return null; const q = el.getBoundingClientRect(); return q.width ? { x: Math.round(q.left), y: Math.round(q.top + scrollY), w: Math.round(q.width), h: Math.round(q.height), b: Math.round(q.bottom + scrollY) } : null; };
          const ajout = document.querySelector('.tr-mobile-add > button, .tr-mobile-add > .card');
          const theme = document.querySelector('.tr-mobile-themes > button');
          const compte = [...document.querySelectorAll('.tr-mobile-account > .card')].find(e => getComputedStyle(e).display !== 'none');
          const st = theme && getComputedStyle(theme), sa = ajout && getComputedStyle(ajout), lib = theme && theme.querySelector('.tr-mobile-themes-libelle');
          return { ajout: rect(ajout), theme: rect(theme), compte: rect(compte), fondTheme: st && st.backgroundColor, rayonTheme: st && st.borderRadius, rayonAjout: sa && sa.borderRadius,
            texte: theme && theme.textContent.replace(/\s+/g, ' ').trim(), policeTexte: lib && getComputedStyle(lib).fontSize, icone: !!(theme && theme.querySelector('svg, [data-icon]')),
            debord: document.documentElement.scrollWidth - innerWidth };
        });
        mesures[`mobile_${largeur}_${tag}`] = r;
        if (r.debord > 0) throw new Error('débordement horizontal ' + r.debord + ' px');
        if (!actif) { if (r.theme) throw new Error('bouton visible alors que le module est désactivé'); return r; }
        if (!r.theme) throw new Error('bouton absent');
        if (!r.ajout || !r.compte) throw new Error('repères absents ' + JSON.stringify(r));
        if (Math.abs(r.theme.w - r.ajout.w) > 1 || Math.abs(r.theme.h - r.ajout.h) > 1 || Math.abs(r.theme.x - r.ajout.x) > 1) throw new Error('taille ou alignement différent ' + JSON.stringify([r.ajout, r.theme]));
        if (r.rayonTheme !== r.rayonAjout) throw new Error('rayon différent ' + r.rayonTheme + ' / ' + r.rayonAjout);
        if (!(r.theme.y >= r.ajout.b && r.theme.y - r.ajout.b <= 24)) throw new Error('pas juste sous le bouton de référence ' + JSON.stringify([r.ajout, r.theme]));
        if (!(r.theme.b <= r.compte.y)) throw new Error('pas avant « Mon compte » ' + JSON.stringify([r.theme, r.compte]));
        if (r.fondTheme !== 'rgb(255, 255, 255)') throw new Error('fond non blanc : ' + r.fondTheme);
        if (!r.icone || !/Thème/.test(r.texte)) throw new Error('icône ou texte : ' + r.texte);
        if (parseFloat(r.policeTexte) < 13) throw new Error('texte trop petit ' + r.policeTexte);
        return r;
      });
      // Capture de la zone « Ajouter un nouveau plat » → « Mon compte ».
      const zone = await page.evaluate(() => { const a = document.querySelector('.tr-mobile-add'), c = document.querySelector('.tr-mobile-account'); if (!a || !c) return null; const ya = a.getBoundingClientRect().top + scrollY, yc = c.getBoundingClientRect().bottom + scrollY; return { y: Math.max(0, ya - 20), h: yc - ya + 40 }; });
      if (zone) { await page.evaluate(y => scrollTo(0, y), zone.y); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, `mobile_${largeur}_${tag}.png`), fullPage: true, clip: { x: 0, y: zone.y, width: largeur, height: Math.min(zone.h, 1400) } }); }
      if (actif && largeur === 390) {
        await etape(page, `[${tag}] mobile ${largeur}px : le clic ouvre la même rubrique`, async () => {
          await page.click('.tr-mobile-themes > button'); await page.waitForTimeout(1500);
          const r = await page.evaluate(() => ({ section: state.dashSection, rubrique: !!document.querySelector('#dashContent .trth-tabs') }));
          if (r.section !== 'themes' || !r.rubrique) throw new Error(JSON.stringify(r)); return r;
        }, `mobile_${largeur}_${tag}_rubrique`);
      }
      await c2.close();
    }
  }
  reglerModule(true);
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'mesures.json'), JSON.stringify(mesures, null, 1));
  fs.writeFileSync(path.join(OUT, 'journal.json'), JSON.stringify(journal, null, 1));
  const ok = journal.etapes.filter(e => e.ok).length;
  for (const e of journal.etapes) console.log((e.ok ? 'OK    ' : 'ECHEC ') + e.nom + (e.ok ? '' : ' — ' + e.detail + (e.erreurs.length ? ' | ' + e.erreurs.join(' ; ') : '')));
  console.log(`${ok}/${journal.etapes.length} étapes réussies`);
})().catch(e => { console.error(e); process.exit(1); });
