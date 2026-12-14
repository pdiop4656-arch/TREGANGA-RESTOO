// Génère supabase/migrations-preparees/20261215_laboratoire_themes_v2_amorce.sql : ressources « systeme »
// de la bibliothèque (sections, modèles, composants, animations, palettes, typographies, styles).
// Idempotent : une ressource système déjà présente (même bibliothèque + nom) n'est pas dupliquée.
// Aucune image inventée, aucun produit, aucun avis : les contenus réels viennent des éléments dynamiques.
'use strict';
const fs = require('fs'), path = require('path');
let n = 0; const id = p => `${p}${(++n).toString(36).padStart(3, '0')}`;
const S = (d, t, m) => ({d: d || {}, t: t || {}, m: m || {}});
const el = (type, props, styles, extra) => Object.assign({id: id(type.slice(0, 2)), type, props: props || {}, styles: styles || S()}, extra || {});
const sec = (nom, enfants, styles, props) => el('section', Object.assign({nom, largeur: 'boite', contenuMax: 1200, hauteur: 'auto'}, props || {}), styles || S({pt: '72px', pb: '72px'}, {}, {pt: '48px', pb: '48px'}), {children: enfants});
const col = (n, enfants, props) => el('colonnes', Object.assign({colonnes: {d: n, t: Math.min(n, 2), m: 1}, espace: 28, aligner: 'center'}, props || {}), S(), {children: enfants.map(e => Array.isArray(e) ? el('conteneur', {direction: 'column', espace: 14}, S(), {children: e}) : e)});
const cont = (enfants, props, styles) => el('conteneur', Object.assign({direction: 'column', espace: 14}, props || {}), styles || S(), {children: enfants});
const titre = (texte, balise, styles, anim) => el('titre', {texte, balise: balise || 'h2'}, styles, anim ? {anim} : undefined);
const texte = (html, styles) => el('texte', {html}, styles);
const bouton = (t, action, style, extra) => el('bouton', Object.assign({texte: t, action, style: style || 'plein', taille: 'm', alignement: 'flex-start'}, extra || {}));
const apparition = (type, delai) => ({entree: {type: type || 'glisser_haut', duree: 800, delai: delai || 0}});

// Source unique : le catalogue des propositions du Studio (assets/js/admin/26-studio-propositions.js).
const CAT = require(path.join(__dirname, '../../assets/js/admin/26-studio-propositions.js'));
const sections = CAT.propositions.filter(p => p.noeud.type === 'section').map(p => [p.nom, p.categorie, p.description, p.noeud]);
const composants = CAT.propositions.filter(p => p.noeud.type !== 'section').map(p => [p.nom, p.categorie, p.noeud, p.description]);
const animations = CAT.animations.map(a => [a.nom, a.anim]);
const pick = nom => { const x = CAT.propositions.find(p => p.nom === nom); if (!x) throw new Error('proposition absente : ' + nom); return JSON.parse(JSON.stringify(x.noeud)); };
// Modèles de pages : les pages complètes des dix thèmes de démonstration (accueil, carte, infos).
const THEMES = require(path.join(__dirname, 'themes10.js'));
const modeles = [];
THEMES.forEach(t => t.pages.forEach(pg => modeles.push([`${t.nom} — ${pg.nom}`, t.design, `Page « ${pg.nom} » du thème ${t.nom} (${t.design.toLowerCase()}).`, {sections: pg.sections, tokens: t.tokens}])));
const palettes = [['Teranga Soleil', {primary: '#C1440E', primaryHover: '#9E3509', secondary: '#E9B949', dark: '#2B1D14', lightBg: '#FBF6EE', cardBg: '#FFFFFF', textMain: '#2B1D14', textMuted: '#7A6A5C', border: '#EADFCF'}],
  ['Océan Dakar', {primary: '#0E6BA8', primaryHover: '#0A5283', secondary: '#F4A259', dark: '#0B2135', lightBg: '#F3F8FB', cardBg: '#FFFFFF', textMain: '#0B2135', textMuted: '#5B6B7A', border: '#D8E4EC'}],
  ['Bissap', {primary: '#8E1B3A', primaryHover: '#6D142C', secondary: '#E8A0B4', dark: '#2A0A14', lightBg: '#FCF4F6', cardBg: '#FFFFFF', textMain: '#2A0A14', textMuted: '#7D5B66', border: '#F0D9DF'}],
  ['Thiéboudienne', {primary: '#D94F04', primaryHover: '#B03F02', secondary: '#2E7D32', dark: '#2B2118', lightBg: '#FFF8F0', cardBg: '#FFFFFF', textMain: '#2B2118', textMuted: '#7B6B5B', border: '#F1E2D0'}],
  ['Nuit élégante', {primary: '#C9A66B', primaryHover: '#A88850', secondary: '#E5D3B3', dark: '#0F0F10', lightBg: '#151517', cardBg: '#1E1E21', textMain: '#F3EFE8', textMuted: '#A9A39A', border: '#2E2E33'}],
  ['Baobab', {primary: '#5D7B3A', primaryHover: '#48602C', secondary: '#D9A441', dark: '#23281A', lightBg: '#F6F6EE', cardBg: '#FFFFFF', textMain: '#23281A', textMuted: '#6C7160', border: '#E2E4D3'}],
  ['Street food', {primary: '#E63946', primaryHover: '#C62D39', secondary: '#FFB703', dark: '#1D1D1D', lightBg: '#FFFDF7', cardBg: '#FFFFFF', textMain: '#1D1D1D', textMuted: '#6B6B6B', border: '#EEEAE0'}],
  ['Café crème', {primary: '#6F4E37', primaryHover: '#573C2A', secondary: '#C8A27A', dark: '#2C1E15', lightBg: '#FAF5EF', cardBg: '#FFFFFF', textMain: '#2C1E15', textMuted: '#7E6B5C', border: '#EADCCB'}]];
const typos = [['Élégance classique', 'Playfair Display', 'Manrope'], ['Moderne et net', 'Poppins', 'Inter'], ['Chaleureux', 'Fraunces', 'Plus Jakarta Sans'], ['Bistrot', 'Lora', 'Montserrat'], ['Gastronomie', 'Fraunces', 'Lora'], ['Énergique', 'Montserrat', 'Inter']];
const styles = [['Carte flottante', S({fond: '#ffffff', rayon: '20px', ombre: 'l', pt: '28px', pb: '28px', pl: '28px', pr: '28px'}, {}, {pt: '18px', pb: '18px', pl: '18px', pr: '18px'})],
  ['Fond crème', S({fond: '#faf6ef'})], ['Fond sombre texte clair', S({fond: '#1f1a17', couleur: '#f5efe6'})], ['Titre majuscule espacé', S({casse: 'uppercase', espacementLettres: '2px'})], ['Coins très arrondis', S({rayon: '28px'})]];

const q = v => `'${String(v).replace(/'/g, "''")}'`;
const lignes = [];
const paquet = [];
const ins = (b, nom, cat, desc, contenu) => paquet.push({bibliotheque: b, nom, categorie: cat, description: desc, contenu}) && lignes.push(`insert into public.tr_theme_ressources (bibliotheque, nom, categorie, description, contenu, origine)
select ${q(b)}, ${q(nom)}, ${q(cat)}, ${q(desc)}, ${q(JSON.stringify(contenu))}::jsonb, 'systeme'
where not exists (select 1 from public.tr_theme_ressources where bibliotheque = ${q(b)} and nom = ${q(nom)} and origine = 'systeme');`);
sections.forEach(([nom, cat, desc, noeud]) => ins('section', nom, cat, desc, {noeud}));
modeles.forEach(([nom, cat, desc, c]) => ins('modele', nom, cat, desc, c));
composants.forEach(([nom, cat, noeud, desc]) => ins('composant', nom, cat, desc || '', {noeud}));
animations.forEach(([nom, anim]) => ins('animation', nom, anim.entree ? 'Apparition' : anim.survol ? 'Survol' : anim.clic ? 'Clic' : 'Continue', '', {anim}));
palettes.forEach(([nom, tokens]) => ins('palette', nom, 'Palettes', '', {tokens}));
typos.forEach(([nom, h, b]) => ins('typographie', nom, 'Paires de polices', `${h} / ${b}`, {tokens: {fontHeading: h, fontBody: b, fontButton: b}}));
THEMES.forEach(t => ins('typographie', 'Typographie ' + t.nom, 'Issues des thèmes', `${t.tokens.fontHeading} / ${t.tokens.fontBody}`, {tokens: {fontHeading: t.tokens.fontHeading, fontBody: t.tokens.fontBody, fontButton: t.tokens.fontButton || t.tokens.fontBody}}));
THEMES.forEach(t => ins('palette', 'Palette ' + t.nom, 'Issues des thèmes', t.design, {tokens: Object.fromEntries(Object.entries(t.tokens).filter(([k, v]) => /^#/.test(String(v))))}));
styles.forEach(([nom, st]) => ins('style', nom, 'Styles', '', {styles: st}));
// Dix thèmes complets, créés en état « test » (administration uniquement, jamais disponibles ni publiés).
const themesSql = THEMES.map(t => `do $t$ declare th uuid; v bigint; cat uuid; d jsonb := ${q(JSON.stringify(t.definition))}::jsonb; c text := ${q(t.css)};
begin
  if exists (select 1 from public.tr_themes where slug = ${q(t.slug)}) then return; end if;
  perform public.tr__theme_valider(d, c);
  select id into cat from public.tr_theme_categories where nom = ${q(t.categorie)};
  insert into public.tr_themes (slug, nom, categorie_id, description, caracteristiques, statut, auteur, version_libelle)
  values (${q(t.slug)}, ${q(t.nom)}, cat, ${q(t.description)}, ${q(JSON.stringify(t.caracteristiques))}::jsonb, 'test', 'TerangaResto', '1.0') returning id into th;
  insert into public.tr_theme_commerce (theme_id) values (th);
  insert into public.tr_theme_versions (theme_id, numero, etat, definition, css, empreinte, note, figee_le)
  values (th, 1, 'test', d, c, public.tr__theme_empreinte(d, c), 'Thème de démonstration TerangaResto (design ${t.design.toLowerCase()})', now()) returning id into v;
  update public.tr_themes set version_test_id = v where id = th;
  insert into public.tr_theme_revisions (theme_id, version_id, definition, css, empreinte, action, auteur_email)
  values (th, v, d, c, public.tr__theme_empreinte(d, c), 'theme_initial', 'systeme');
  insert into public.tr_theme_etiquettes_liens (theme_id, etiquette_id) select th, e.id from public.tr_theme_etiquettes e where e.nom = any(${q('{' + t.etiquettes.map(x => '"' + x + '"').join(',') + '}')}::text[]) on conflict do nothing;
  perform public.tr_journaliser('theme', 'theme_initial:' || ${q(t.slug)}, null, jsonb_build_object('id', th, 'statut', 'test'));
end $t$;`).join('\n');
const sql = `-- TerangaResto — Laboratoire de thèmes v2 : ressources fournies (« systeme ») de la bibliothèque + 10 thèmes de démonstration.
-- Généré par tools/laboratoire-themes/generer_amorce_v2.js — idempotent. N'écrit que dans les tables du Laboratoire.
begin;
${lignes.join('\n')}
${themesSql}
commit;
`;
const cible = path.join(__dirname, '../../supabase/migrations-preparees/20261215_laboratoire_themes_v2_amorce.sql');
fs.writeFileSync(cible, sql);
// Même contenu pour l'installation depuis l'interface (Paramètres avancés > Ressources fournies).
const dossier = path.join(__dirname, '../../assets/data'); fs.mkdirSync(dossier, {recursive: true});
fs.writeFileSync(path.join(dossier, 'laboratoire-fournis.json'), JSON.stringify({format: 'terangaresto-fournis', version: 3, genere_le: '2026-12-14',
  ressources: paquet, themes: THEMES.map(t => ({slug: t.slug, nom: t.nom, categorie: t.categorie, description: t.description, caracteristiques: t.caracteristiques, etiquettes: t.etiquettes, design: t.design, definition: t.definition, css: t.css}))}));
console.log(`${lignes.length} ressources + ${THEMES.length} thèmes -> ${cible}`);
