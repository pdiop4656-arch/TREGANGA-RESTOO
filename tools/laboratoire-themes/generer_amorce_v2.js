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

const sections = [
  ['Bannière plein écran', 'Bannières', 'Grand titre sur fond sombre dégradé, deux boutons (menu, appel).', sec('Bannière', [cont([
    el('badge', {texte: 'Bienvenue', forme: 'pilule'}), titre('{{restaurant.nom}}', 'h1', S({couleur: '#ffffff', taillePolice: '64px'}, {taillePolice: '48px'}, {taillePolice: '36px'}), apparition('glisser_haut')),
    texte('<p>Une cuisine généreuse, préparée chaque jour avec des produits frais.</p>', S({couleur: 'rgba(255,255,255,.88)', taillePolice: '19px', largeurMax: '620px'})),
    cont([bouton('Voir le menu', 'menu', 'plein', {icone: 'fa-solid fa-utensils', taille: 'g'}), bouton('Appeler', 'appeler', 'contour', {icone: 'fa-solid fa-phone', taille: 'g'})], {direction: 'row', envelopper: true, espace: 12})])],
    S({pt: '120px', pb: '120px', degrade: 'linear-gradient(135deg, #1f1a17, #5a2a14)', hauteurMin: '80vh'}, {}, {pt: '80px', pb: '80px', hauteurMin: '70vh'}), {hauteur: 'auto'})],
  ['Bannière centrée', 'Bannières', 'Titre centré, sous-titre et bouton de commande.', sec('Bannière centrée', [cont([
    titre('{{restaurant.nom}}', 'h1', S({alignement: 'center', taillePolice: '56px'}, {}, {taillePolice: '34px'}), apparition('zoom_avant')),
    texte('<p>Commandez en ligne, à emporter ou en livraison.</p>', S({alignement: 'center', taillePolice: '18px'})),
    bouton('Commander maintenant', 'menu', 'plein', {alignement: 'center', taille: 'g', icone: 'fa-solid fa-bag-shopping'})], {aligner: 'center'})], S({pt: '96px', pb: '96px', fond: '#faf6ef'}))],
  ['Notre histoire (image à gauche)', 'Présentation', 'Image et texte côte à côte : histoire, valeurs, savoir-faire.', sec('Notre histoire', [col(2, [
    [el('image', {src: '', alt: 'Notre restaurant', ajustement: 'cover', ratio: '4/3'}, S({rayon: '20px'}), {anim: apparition('glisser_droite')})],
    [el('badge', {texte: 'Notre histoire'}), titre('Une passion transmise de génération en génération', 'h2'), texte('<p>Racontez ici l’histoire de votre restaurant, vos origines et ce qui rend votre cuisine unique.</p><p>Chaque plat est préparé sur place, avec soin.</p>'), bouton('Découvrir le menu', 'menu', 'contour')]])])],
  ['Nos engagements (3 colonnes)', 'Présentation', 'Trois cartes à icône : fraîcheur, fait maison, livraison.', sec('Engagements', [titre('Pourquoi nous choisir', 'h2', S({alignement: 'center'})), col(3, [
    el('carte', {icone: 'fa-solid fa-leaf', titre: 'Produits frais', texte: 'Sélectionnés chaque matin au marché.', disposition: 'haut'}, S({}), {anim: apparition('glisser_haut', 0)}),
    el('carte', {icone: 'fa-solid fa-fire', titre: 'Fait maison', texte: 'Recettes préparées sur place, à la commande.', disposition: 'haut'}, S({}), {anim: apparition('glisser_haut', 150)}),
    el('carte', {icone: 'fa-solid fa-motorcycle', titre: 'Livraison rapide', texte: 'Vos plats encore chauds, chez vous.', disposition: 'haut'}, S({}), {anim: apparition('glisser_haut', 300)})])], S({pt: '72px', pb: '72px', fond: '#f7f3ed'}))],
  ['Le chef', 'Présentation', 'Portrait du chef avec citation.', sec('Le chef', [col(2, [
    [el('badge', {texte: 'Le chef'}), titre('Une cuisine signée', 'h2'), texte('<p><em>« Écrivez ici la philosophie de votre chef. »</em></p>'), el('liste', {elements: [{icone: 'fa-solid fa-check', texte: 'Spécialité de la maison'}, {icone: 'fa-solid fa-check', texte: 'Formation et parcours'}]})],
    [el('image', {src: '', alt: 'Le chef', ratio: '3/4'}, S({rayon: '24px'}))]])])],
  ['Nos plats (grille de produits)', 'Menu et produits', 'Grille des produits réels avec filtres par catégorie.', sec('Nos plats', [el('grille_produits', {titre: 'Notre carte', sousTitre: 'Choisissez, ajoutez au panier, commandez.', source: 'tous', limite: 12, colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', afficherPrix: true, afficherDescription: true, afficherBouton: true, filtres: true, recherche: true, vide: 'Aucun produit à afficher pour le moment.'})], S({pt: '64px', pb: '64px'}), {ancre: 'menu'})],
  ['Meilleures ventes', 'Menu et produits', 'Les produits les plus commandés (commandes réelles).', sec('Meilleures ventes', [el('grille_produits', {titre: 'Les plus commandés', source: 'meilleures_ventes', limite: 4, colonnes: {d: 4, t: 2, m: 2}, modele: 'image', afficherBouton: true})])],
  ['Plat du moment', 'Menu et produits', 'Un produit mis en avant (meilleure vente réelle).', sec('Plat du moment', [el('produit_vedette', {source: 'meilleures_ventes', surTitre: 'Le plat du moment', disposition: 'gauche', texteBouton: 'Ajouter au panier'})], S({pt: '72px', pb: '72px', fond: '#fff8ee'}))],
  ['Menu façon carte (liste)', 'Menu et produits', 'Liste élégante groupée par catégorie, avec pointillés.', sec('Menu', [el('liste_produits', {titre: 'Le menu', source: 'tous', grouper: true, pointilles: true, photos: false})], S({pt: '72px', pb: '72px', largeurMax: '900px'}))],
  ['Catégories en cartes', 'Menu et produits', 'Catégories réelles avec image, filtrent les grilles.', sec('Catégories', [el('categories', {titre: 'Explorer le menu', modele: 'cartes', accueilSeulement: true, action: 'filtrer'})])],
  ['Infos pratiques', 'Informations', 'Horaires, coordonnées et localisation réels.', sec('Infos pratiques', [col(3, [[el('horaires', {titre: 'Horaires', surligner: true})], [el('contact', {titre: 'Contact', telephone: true, adresse: true, whatsapp: true})], [el('localisation', {titre: 'Nous trouver', texteBouton: 'Itinéraire'}), el('livraison', {titre: 'Retrait et livraison'})]])], S({pt: '64px', pb: '64px', fond: '#f7f3ed'}), {ancre: 'contact'})],
  ['Avis clients (réels)', 'Informations', 'Section avis d’origine : uniquement les avis réellement publiés.', sec('Avis', [el('natif_avis', {})], S({}), {largeur: 'pleine'})],
  ['Appel à commander', 'Appels à l’action', 'Bandeau coloré avec bouton de commande.', sec('Appel à commander', [cont([titre('Une petite faim ?', 'h2', S({couleur: '#ffffff', alignement: 'center'})), texte('<p>Commandez en quelques secondes, payez à la livraison ou en ligne.</p>', S({couleur: 'rgba(255,255,255,.9)', alignement: 'center'})),
    cont([bouton('Commander', 'commander', 'plein', {taille: 'g', alignement: 'center'}), bouton('WhatsApp', 'whatsapp', 'contour', {icone: 'fa-brands fa-whatsapp', taille: 'g', alignement: 'center'})], {direction: 'row', justifier: 'center', envelopper: true})], {aligner: 'center'})],
    S({pt: '64px', pb: '64px', degrade: 'linear-gradient(120deg, #c1440e, #e07b39)'}))],
  ['En-tête moderne', 'En-têtes', 'Logo, navigation, bouton commander et panier, menu téléphone.', sec('En-tête', [el('entete', {variante: 'collant', logoSource: 'restaurant', afficherNom: true, liens: [{texte: 'Accueil', cible: '#accueil'}, {texte: 'Menu', cible: '#menu'}, {texte: 'Contact', cible: '#contact'}], boutonTexte: 'Commander', boutonAction: 'menu', panier: true})], S({}), {largeur: 'pleine'})],
  ['Pied de page 4 colonnes', 'Pieds de page', 'Présentation, liens, contact et horaires réels.', sec('Pied de page', [el('pied_de_page', {colonnes: [{type: 'logo', texte: 'Une cuisine généreuse, préparée chaque jour.'}, {type: 'liens', titre: 'Navigation', texte: 'Accueil|#accueil\nMenu|#menu\nContact|#contact'}, {type: 'contact', titre: 'Contact'}, {type: 'horaires', titre: 'Horaires'}], copyright: '© {{annee}} {{restaurant.nom}}'})], S({}), {largeur: 'pleine'})],
  ['Annonce défilante', 'En-têtes', 'Barre d’annonce en haut de page.', sec('Annonce', [el('barre_annonce', {texte: 'Livraison disponible · commandez en ligne', icone: 'fa-solid fa-truck-fast', defilement: true})], S({}), {largeur: 'pleine'})],
  ['Bloc de code d’exemple', 'Code', 'Section HTML/CSS personnalisable (aucun JavaScript).', sec('Code', [el('code', {nom: 'Encart personnalisé', html: '<div class="encart">\n  <h2>{{restaurant.nom}}</h2>\n  <p>Modifiez ce bloc dans l’éditeur de code.</p>\n</div>', css: '.encart{padding:48px;text-align:center;border-radius:20px;background:#fdf3e6}\n.encart h2{margin:0 0 8px}', js: '', hauteur: 300})])],
];

const S1 = () => sections.find(s => s[0] === 'Bannière plein écran')[3];
const pick = nom => JSON.parse(JSON.stringify(sections.find(s => s[0] === nom)[3]));
const natifs = (...t) => t.map(x => sec(x, [el(x, {})], S(), {largeur: 'pleine'}));
const modeles = [
  ['Restaurant traditionnel', 'Pages complètes', 'En-tête, bannière, histoire, engagements, menu réel, infos, avis, pied.', ['En-tête moderne', 'Bannière plein écran', 'Notre histoire (image à gauche)', 'Nos engagements (3 colonnes)', 'Nos plats (grille de produits)', 'Infos pratiques', 'Avis clients (réels)', 'Pied de page 4 colonnes'], {primary: '#C1440E', secondary: '#E9B949', dark: '#2B1D14', fontHeading: 'Playfair Display', fontBody: 'Manrope'}],
  ['Fast-food et livraison', 'Pages complètes', 'Annonce, bannière centrée, catégories, meilleures ventes, menu, appel à commander.', ['Annonce défilante', 'En-tête moderne', 'Bannière centrée', 'Catégories en cartes', 'Meilleures ventes', 'Nos plats (grille de produits)', 'Appel à commander', 'Pied de page 4 colonnes'], {primary: '#E63946', secondary: '#FFB703', dark: '#1D1D1D', fontHeading: 'Poppins', fontBody: 'Inter'}],
  ['Gastronomique', 'Pages complètes', 'Sobre et élégant : chef, plat du moment, menu en liste.', ['En-tête moderne', 'Bannière plein écran', 'Le chef', 'Plat du moment', 'Menu façon carte (liste)', 'Infos pratiques', 'Pied de page 4 colonnes'], {primary: '#8C6A3F', secondary: '#C9A66B', dark: '#121212', fontHeading: 'Fraunces', fontBody: 'Lora'}],
  ['Site TerangaResto classique', 'Pages complètes', 'Les sections d’origine (fonctionnement complet), à réorganiser librement.', null, null],
].map(([nom, cat, desc, noms, tokens]) => [nom, cat, desc, noms ? {sections: noms.map(pick), tokens} : {sections: natifs('natif_entete', 'natif_hero', 'natif_categories', 'natif_menu', 'natif_meilleures_ventes', 'natif_infos', 'natif_avis')}]);

const composants = [
  ['Bouton principal', 'Boutons', bouton('Commander', 'commander', 'plein', {icone: 'fa-solid fa-bag-shopping', taille: 'g'})],
  ['Bouton contour', 'Boutons', bouton('Voir le menu', 'menu', 'contour')],
  ['Bouton WhatsApp', 'Boutons', bouton('Écrire sur WhatsApp', 'whatsapp', 'plein', {icone: 'fa-brands fa-whatsapp'})],
  ['Bouton panier avec total', 'Boutons', el('bouton_panier', {texte: 'Mon panier', afficherTotal: true, style: 'plein'})],
  ['Carte avantage', 'Cartes', el('carte', {icone: 'fa-solid fa-award', titre: 'Qualité garantie', texte: 'Un court texte rassurant.', disposition: 'haut'})],
  ['Badge « Nouveau »', 'Badges', el('badge', {texte: 'Nouveau', forme: 'pilule', fond: '#16a34a'})],
  ['Liste à coches', 'Listes', el('liste', {elements: [{icone: 'fa-solid fa-check', texte: 'Premier atout'}, {icone: 'fa-solid fa-check', texte: 'Deuxième atout'}]})],
  ['Réseaux sociaux', 'Restaurant', el('reseaux_sociaux', {style: 'rond', taille: 22})],
  ['Résumé du panier', 'Commande', el('resume_panier', {titre: 'Votre commande'})],
  ['Séparateur décoratif', 'Mise en page', el('separateur', {style: 'dotted', epaisseur: 3, largeur: 20})],
];
const animations = [['Apparition douce', {entree: {type: 'fondu', duree: 900}}], ['Glissement vers le haut', {entree: {type: 'glisser_haut', duree: 800, distance: 40}}],
  ['Arrivée depuis la gauche', {entree: {type: 'glisser_droite', duree: 800, distance: 60}}], ['Arrivée depuis la droite', {entree: {type: 'glisser_gauche', duree: 800, distance: 60}}],
  ['Zoom avant', {entree: {type: 'zoom_avant', duree: 700}}], ['Rebond', {entree: {type: 'rebond', duree: 900}}], ['Netteté progressive', {entree: {type: 'flou', duree: 1000}}],
  ['Soulever au survol', {survol: {type: 'soulever', duree: 250}}], ['Agrandir au survol', {survol: {type: 'agrandir', duree: 300}}],
  ['Flottement continu', {continue: {type: 'flotter', duree: 3200}}], ['Pulsation (bouton)', {continue: {type: 'pulsation', duree: 1800}}],
  ['Bascule 3D', {entree: {type: 'basculer', duree: 900}}]];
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
const ins = (b, nom, cat, desc, contenu) => lignes.push(`insert into public.tr_theme_ressources (bibliotheque, nom, categorie, description, contenu, origine)
select ${q(b)}, ${q(nom)}, ${q(cat)}, ${q(desc)}, ${q(JSON.stringify(contenu))}::jsonb, 'systeme'
where not exists (select 1 from public.tr_theme_ressources where bibliotheque = ${q(b)} and nom = ${q(nom)} and origine = 'systeme');`);
sections.forEach(([nom, cat, desc, noeud]) => ins('section', nom, cat, desc, {noeud}));
modeles.forEach(([nom, cat, desc, c]) => ins('modele', nom, cat, desc, c));
composants.forEach(([nom, cat, noeud]) => ins('composant', nom, cat, '', {noeud}));
animations.forEach(([nom, anim]) => ins('animation', nom, anim.entree ? 'Apparition' : anim.survol ? 'Survol' : 'Continue', '', {anim}));
palettes.forEach(([nom, tokens]) => ins('palette', nom, 'Palettes', '', {tokens}));
typos.forEach(([nom, h, b]) => ins('typographie', nom, 'Paires de polices', `${h} / ${b}`, {tokens: {fontHeading: h, fontBody: b}}));
styles.forEach(([nom, st]) => ins('style', nom, 'Styles', '', {styles: st}));
const sql = `-- TerangaResto — Laboratoire de thèmes v2 : ressources fournies (« systeme ») de la bibliothèque.
-- Généré par tools/laboratoire-themes/generer_amorce_v2.js — idempotent, n'écrit que dans tr_theme_ressources.
begin;
${lignes.join('\n')}
commit;
`;
const cible = path.join(__dirname, '../../supabase/migrations-preparees/20261215_laboratoire_themes_v2_amorce.sql');
fs.writeFileSync(cible, sql);
console.log(`${lignes.length} ressources -> ${cible}`);
