// TerangaResto — DIX THÈMES COMPLETS de démonstration (schéma 2, multi-pages).
// Chaque thème a sa propre identité : palette, typographies, formes, mise en page, sections, interactions.
// Construits à partir des propositions du Studio (assets/js/admin/26-studio-propositions.js), puis
// recolorés et réagencés. Aucun produit, prix ou avis n'est inventé : les produits, catégories, horaires,
// coordonnées et avis sont des éléments dynamiques lus chez le restaurant qui utilise le thème.
'use strict';
const path = require('path');
const CAT = require(path.join(__dirname, '../../assets/js/admin/26-studio-propositions.js'));

let n = 0;
const nid = p => `${p}${(++n).toString(36).padStart(3, '0')}`;
function cloner(x) { const c = JSON.parse(JSON.stringify(x)); (function re(o) { o.id = nid((o.type || 'n').slice(0, 2)); (o.children || []).forEach(re); })(c); return c; }
function pick(nom) { const p = CAT.propositions.find(x => x.nom === nom); if (!p) throw new Error('proposition absente : ' + nom); return cloner(p.noeud); }
const S = (d, t, m) => ({d: d || {}, t: t || {}, m: m || {}});
function el(type, props, styles, extra) { return Object.assign({id: nid(type.slice(0, 2)), type, props: props || {}, styles: styles || S()}, extra || {}); }
function sec(nom, enfants, styles, props) { return el('section', Object.assign({nom, largeur: 'boite', contenuMax: 1200, hauteur: 'auto'}, props || {}), styles || S({pt: '80px', pb: '80px'}, {}, {pt: '52px', pb: '52px'}), {children: enfants}); }
function parcourir(x, f) { f(x); (x.children || []).forEach(c => parcourir(c, f)); }
// Recoloration : les fonds clairs, les fonds sombres et les dégradés des propositions prennent les couleurs du thème.
function lum(h) { const m = /^#([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const v = parseInt(m[1], 16); return (0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255; }
function teinter(noeud, t) {
  parcourir(noeud, x => {
    ['d', 't', 'm'].forEach(k => { const st = (x.styles || {})[k]; if (!st) return;
      if (st.fond) { const l = lum(st.fond); if (l != null) st.fond = l > 0.86 ? (t.alterne || t.fond) : l < 0.25 ? t.sombre : st.fond; }
      if (st.degrade) st.degrade = t.degrade;
      if (st.couleur && lum(st.couleur) != null && lum(st.couleur) > 0.86 && t.texteSurSombre) st.couleur = t.texteSurSombre;
    });
    if (x.type === 'badge' && x.props) x.props.fond = x.props.fond && /#111|rgba/.test(x.props.fond) ? x.props.fond : '';
  });
  return noeud;
}
const liens = (pages) => pages.map(p => ({texte: p[0], cible: p[1]}));
const NAV = liens([['Accueil', '#/'], ['La carte', '#/carte'], ['Infos', '#/infos']]);
function avecNav(noeud, l) { parcourir(noeud, x => { if (x.type === 'entete' || x.type === 'navigation') x.props.liens = JSON.parse(JSON.stringify(l || NAV)); if (x.type === 'pied_de_page') { (x.props.colonnes || []).forEach(c => { if (c.type === 'liens') c.texte = 'Accueil|#/\nLa carte|#/carte\nInfos et contact|#/infos'; }); } }); return noeud; }
function styler(noeud, k, val) { noeud.styles = noeud.styles || S(); noeud.styles.d = Object.assign({}, noeud.styles.d, val); return noeud; }
function page(id, nom, chemin, sections) { return {id, nom, chemin, sections}; }
// Sections pages internes communes (avec le style du thème)
function pageCarte(t, entete, pied, variante) {
  const titre = sec('Titre de page', [el('titre', {texte: t.titreCarte || 'La carte', balise: 'h1'}, S({alignement: 'center', taillePolice: '54px'}, {}, {taillePolice: '36px'})),
    el('texte', {html: '<p>Tous nos produits, mis à jour en direct par le restaurant.</p>'}, S({alignement: 'center', opacite: 0.8}))], S({pt: '72px', pb: '24px', fond: t.alterne}));
  const corps = variante === 'liste' ? pick('Menu façon carte') : variante === 'photos' ? pick('Menu avec photos') : pick('Grille de la carte');
  return [entete(), titre, teinter(pick('Catégories en pastilles'), t), teinter(corps, t), pied()];
}
function pageInfos(t, entete, pied) {
  return [entete(), teinter(pick('Infos pratiques'), t), teinter(pick('Localisation'), t), teinter(pick('Questions fréquentes'), t), teinter(pick('Contact WhatsApp'), t), pied()];
}

const THEMES = [];
function theme(o) { THEMES.push(o); }

/* 1. ÉPURE — minimaliste */
(() => { const t = {fond: '#ffffff', alterne: '#f6f6f4', sombre: '#111111', degrade: 'linear-gradient(180deg,#ffffff,#f3f3f1)'};
  const E = () => avecNav(pick('Navigation mobile')), P = () => avecNav(teinter(pick('Pied simple'), t));
  theme({slug: 'epure', nom: 'Épure', categorie: 'Minimaliste', etiquettes: ['Nouveau', 'Recommandé'], design: 'Minimaliste',
    description: 'Blanc, noir et beaucoup d’espace. Typographie Inter, un seul accent graphite, des produits en vignettes compactes : l’essentiel, sans décor.',
    caracteristiques: ['Page vide de tout superflu', 'Typographie Inter très lisible', 'Produits en affichage compact', 'Navigation repliable sur téléphone', 'Trois pages : accueil, carte, infos'],
    tokens: {primary: '#111111', primaryHover: '#000000', secondary: '#9a9a9a', dark: '#111111', lightBg: '#ffffff', cardBg: '#ffffff', textMain: '#111111', textMuted: '#6b6b6b', border: '#e8e8e8', fontHeading: 'Inter', fontBody: 'Inter', fontButton: 'Inter', radiusSm: '2px', radiusMd: '4px', radiusLg: '6px', graisseTitres: '800', espacementTitres: '-1px'},
    interactions: {panier: {ouverture: 'fondu', ajout: 'pulsation', confirmation: 'toast', message: 'Ajouté'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Minimaliste animé'), t), teinter(pick('Affichage compact'), t), teinter(pick('Horaires'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'liste')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 2. PRESTIGE — premium noir et or */
(() => { const t = {fond: '#14110f', alterne: '#1c1815', sombre: '#0b0908', degrade: 'linear-gradient(135deg,#0b0908,#2a2118)', texteSurSombre: '#f3ead8'};
  const E = () => avecNav(styler(pick('En-tête transparent'), 'd', {})), P = () => avecNav(teinter(pick('Quatre colonnes'), t));
  theme({slug: 'prestige', nom: 'Prestige', categorie: 'Luxe', etiquettes: ['Premium', 'Exclusif'], design: 'Premium',
    description: 'Noir profond et or. Titres Playfair Display, cartes produits à cadre doré, galerie en mosaïque et grandes photographies : pour les maisons haut de gamme.',
    caracteristiques: ['Bannière plein écran sous un en-tête transparent', 'Cartes produits « premium » à cadre doré', 'Section chef et galerie mosaïque', 'Animations lentes et élégantes', 'Panier qui glisse en douceur'],
    tokens: {primary: '#C9A45C', primaryHover: '#B08A40', secondary: '#E9D9B4', dark: '#0B0908', lightBg: '#14110F', cardBg: '#1C1815', textMain: '#F3EAD8', textMuted: '#B9AC93', border: '#3A3128', headerBg: '#0B0908', headerText: '#F3EAD8', footerBg: '#0B0908', footerText: '#E9D9B4', fontHeading: 'Playfair Display', fontBody: 'Manrope', fontButton: 'Manrope', radiusSm: '2px', radiusMd: '6px', radiusLg: '10px', casseBoutons: 'uppercase'},
    css: '.trb-btn{letter-spacing:.12em}',
    interactions: {panier: {ouverture: 'glisser', ajout: 'rebond', confirmation: 'toast', message: 'Ajouté à votre sélection'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Image en arrière-plan'), t), teinter(pick('Présentation premium'), t), teinter(pick('Le chef'), t), teinter(pick('Mosaïque'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'liste')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 3. MAISON GASTRONOMIQUE */
(() => { const t = {fond: '#fbf7f1', alterne: '#f3ebe0', sombre: '#2a1215', degrade: 'linear-gradient(135deg,#6e1f2a,#a33b3b)', texteSurSombre: '#fbf3ea'};
  const E = () => avecNav(pick('Menu déroulant'), [{texte: 'Accueil', cible: '#/'}, {texte: 'La carte', cible: '#/carte', sous: 'Entrées|#/carte\nPlats|#/carte\nDesserts|#/carte'}, {texte: 'Infos', cible: '#/infos'}]);
  const P = () => avecNav(teinter(pick('Pied clair deux colonnes'), t));
  theme({slug: 'maison-gastronomique', nom: 'Maison Gastronomique', categorie: 'Gastronomie', etiquettes: ['Gastronomique', 'Édition spéciale'], design: 'Gastronomique',
    description: 'Ivoire et bordeaux, Fraunces et Lora. Accueil éditorial, chef, plat du moment et menu façon carte avec pointillés : la tenue d’une grande table.',
    caracteristiques: ['Accueil éditorial à empattements', 'Menu déroulant « La carte »', 'Plat du moment (meilleure vente réelle)', 'Menu façon carte avec pointillés', 'Questions fréquentes'],
    tokens: {primary: '#6E1F2A', primaryHover: '#52151F', secondary: '#C9A66B', dark: '#2A1215', lightBg: '#FBF7F1', cardBg: '#FFFFFF', textMain: '#2A1215', textMuted: '#7A6460', border: '#E8DCCF', fontHeading: 'Fraunces', fontBody: 'Lora', fontButton: 'Manrope', radiusSm: '4px', radiusMd: '8px', radiusLg: '12px'},
    interactions: {panier: {ouverture: 'fondu', ajout: 'pulsation', confirmation: 'toast', message: 'Ajouté à votre commande'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Éditorial'), t), teinter(pick('Le chef'), t), teinter(pick('Produit vedette'), t), teinter(pick('Menu façon carte'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'liste')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 4. NÉO — moderne */
(() => { const t = {fond: '#f6f5ff', alterne: '#efedff', sombre: '#17132b', degrade: 'linear-gradient(120deg,#6c4cf5,#18c6b2)', texteSurSombre: '#ffffff'};
  const E = () => avecNav(pick('En-tête flottant arrondi')), P = () => avecNav(teinter(pick('Pied navigation'), t));
  theme({slug: 'neo', nom: 'Néo', categorie: 'Moderne', etiquettes: ['Tendance', 'Nouveau'], design: 'Moderne',
    description: 'Violet électrique et turquoise, Poppins, coins très arrondis. En-tête flottant, accueil en dégradé, carrousel de produits et catégories à icônes.',
    caracteristiques: ['En-tête flottant en pilule', 'Accueil en dégradé avec produit réel', 'Carrousel de produits avec flèches', 'Catégories à icônes', 'Effets au clic sur les boutons'],
    tokens: {primary: '#6C4CF5', primaryHover: '#5638D6', secondary: '#18C6B2', dark: '#17132B', lightBg: '#F6F5FF', cardBg: '#FFFFFF', textMain: '#17132B', textMuted: '#6B6785', border: '#E4E0FF', fontHeading: 'Poppins', fontBody: 'Plus Jakarta Sans', fontButton: 'Poppins', radiusSm: '12px', radiusMd: '20px', radiusLg: '28px'},
    interactions: {panier: {ouverture: 'zoom', ajout: 'rebond', confirmation: 'toast', message: 'C’est dans le panier !'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Moderne dégradé'), t), teinter(pick('Catégories avec icônes'), t), teinter(pick('Carrousel de produits'), t), teinter(pick('Commander en 3 étapes'), t), teinter(pick('Appel à commander'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'grille')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();
THEMES[THEMES.length - 1].pages[0].sections.forEach(s => parcourir(s, x => { if (x.type === 'bouton') x.anim = Object.assign({}, x.anim, {clic: {type: 'pression', duree: 400}}); }));

/* 5. TERANGA — traditionnel revisité */
(() => { const t = {fond: '#fbf3e7', alterne: '#f4e6d1', sombre: '#2b1d14', degrade: 'linear-gradient(120deg,#b5532a,#d9a441)', texteSurSombre: '#fbf3e7'};
  const E = () => avecNav(pick('Barre d’informations')), P = () => avecNav(teinter(pick('Quatre colonnes'), t));
  theme({slug: 'teranga-revisite', nom: 'Teranga revisité', categorie: 'Cuisine africaine', etiquettes: ['Populaire', 'Recommandé'], design: 'Traditionnel revisité',
    description: 'Terre cuite, ocre et wax revisité : Marcellus et Manrope, diaporama d’accueil, catégories en cartes, histoire de la maison et galerie. La tradition, en moderne.',
    caracteristiques: ['Barre d’informations (adresse, téléphone, réseaux)', 'Diaporama d’accueil', 'Catégories en cartes illustrées', 'Histoire de la maison et valeurs', 'Galerie en carrousel'],
    tokens: {primary: '#B5532A', primaryHover: '#93421F', secondary: '#D9A441', dark: '#2B1D14', lightBg: '#FBF3E7', cardBg: '#FFFFFF', textMain: '#2B1D14', textMuted: '#7A6455', border: '#EADBC6', fontHeading: 'Marcellus', fontBody: 'Manrope', fontButton: 'Manrope', radiusSm: '6px', radiusMd: '14px', radiusLg: '22px'},
    css: '.trb-t-section:nth-of-type(odd)>.trb-voile{background-image:repeating-linear-gradient(45deg,rgba(181,83,42,.05) 0 14px,transparent 14px 28px)}',
    interactions: {panier: {ouverture: 'glisser', ajout: 'secousse', confirmation: 'toast', message: 'Ajouté — jërëjëf !'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Diaporama (slider)'), t), teinter(pick('Catégories en cartes'), t), teinter(pick('Meilleures ventes'), t), teinter(pick('Notre histoire — image à gauche'), t), teinter(pick('Nos valeurs'), t), teinter(pick('Carrousel'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'photos')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 6. ÉLÉGANCE — sauge et ivoire */
(() => { const t = {fond: '#f7f5ef', alterne: '#eef0e7', sombre: '#26302a', degrade: 'linear-gradient(135deg,#55705e,#8aa38f)', texteSurSombre: '#f7f5ef'};
  const E = () => avecNav(pick('Logo centré')), P = () => avecNav(teinter(pick('Pied centré'), t));
  theme({slug: 'elegance', nom: 'Élégance', categorie: 'Haut de gamme', etiquettes: ['Exclusif'], design: 'Élégant',
    description: 'Vert sauge, ivoire et Cormorant Garamond. Logo centré, image pleine largeur, présentation du restaurant et produits en liste verticale raffinée.',
    caracteristiques: ['Logo centré', 'Image d’accueil pleine largeur', 'Produits en liste verticale', 'Horaires mis en valeur', 'Pied de page centré avec réseaux'],
    tokens: {primary: '#55705E', primaryHover: '#43594A', secondary: '#C7B48A', dark: '#26302A', lightBg: '#F7F5EF', cardBg: '#FFFFFF', textMain: '#26302A', textMuted: '#6F776F', border: '#E1E3D8', fontHeading: 'Cormorant Garamond', fontBody: 'Manrope', fontButton: 'Manrope', radiusSm: '0px', radiusMd: '2px', radiusLg: '4px', tailleTexte: '17px'},
    interactions: {panier: {ouverture: 'fondu', ajout: 'pulsation', confirmation: 'toast', message: 'Ajouté'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Image pleine largeur'), t), teinter(pick('Présentation du restaurant'), t), teinter(pick('Liste verticale'), t), teinter(pick('Horaires'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'liste')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 7. AUDACE — jaune et noir */
(() => { const t = {fond: '#fffbea', alterne: '#fff3b8', sombre: '#0d0d0d', degrade: 'linear-gradient(120deg,#ffd60a,#ff7b00)', texteSurSombre: '#ffffff'};
  const E = () => avecNav(pick('En-tête sombre + annonce')), P = () => avecNav(teinter(pick('Pied navigation'), t));
  theme({slug: 'audace', nom: 'Audace', categorie: 'Fast-food', etiquettes: ['Tendance', 'Promotion'], design: 'Audacieux',
    description: 'Jaune vif, noir et Bebas Neue en très grand. Formes animées, prix en pastille, boutons qui pulsent : un site qui ne passe pas inaperçu.',
    caracteristiques: ['Titres Bebas Neue géants', 'Formes décoratives animées', 'Prix mis en évidence et boutons qui pulsent', 'Bannière promotion', 'Annonce défilante'],
    tokens: {primary: '#111111', primaryHover: '#000000', secondary: '#FFD60A', dark: '#0D0D0D', lightBg: '#FFFBEA', cardBg: '#FFFFFF', textMain: '#0D0D0D', textMuted: '#4A4A4A', border: '#111111', fontHeading: 'Bebas Neue', fontBody: 'Archivo', fontButton: 'Archivo', radiusSm: '0px', radiusMd: '0px', radiusLg: '0px', graisseTitres: '400', casseBoutons: 'uppercase'},
    css: '.trb-p{border:2px solid #111;box-shadow:6px 6px 0 #111}.trb-btn{box-shadow:4px 4px 0 #111}h1.trb-titre{font-size:clamp(3rem,9vw,7rem)}',
    interactions: {panier: {ouverture: 'zoom', ajout: 'secousse', confirmation: 'toast', message: 'BOUM ! Ajouté.'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Formes animées'), t), teinter(pick('Prix et bouton mis en avant'), t), teinter(pick('Bannière promotion'), t), teinter(pick('Catégories en carrousel'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'grille')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 8. GAZETTE — éditorial */
(() => { const t = {fond: '#f5f1e8', alterne: '#ece5d6', sombre: '#1d1b18', degrade: 'linear-gradient(180deg,#f5f1e8,#ece5d6)', texteSurSombre: '#f5f1e8'};
  const E = () => avecNav(pick('En-tête classique')), P = () => avecNav(teinter(pick('Pied clair deux colonnes'), t));
  theme({slug: 'gazette', nom: 'La Gazette', categorie: 'Café', etiquettes: ['Édition spéciale'], design: 'Éditorial',
    description: 'Mise en page de magazine : papier crème, Libre Baskerville, grands titres, disposition éditoriale des produits et filets noirs. Idéal pour cafés et bistrots.',
    caracteristiques: ['Accueil éditorial façon magazine', 'Produits en disposition éditoriale', 'Filets et séparateurs typographiques', 'Onglets « Midi / Soir »', 'Galerie en grille'],
    tokens: {primary: '#1D1B18', primaryHover: '#000000', secondary: '#B23A2B', dark: '#1D1B18', lightBg: '#F5F1E8', cardBg: '#FBF8F1', textMain: '#1D1B18', textMuted: '#5E574C', border: '#1D1B18', fontHeading: 'Libre Baskerville', fontBody: 'Work Sans', fontButton: 'Work Sans', radiusSm: '0px', radiusMd: '0px', radiusLg: '0px'},
    css: '.trb-t-section{border-top:1px solid #1D1B18}.trb-p{box-shadow:none;border-bottom:1px solid #1D1B18;border-radius:0}',
    interactions: {panier: {ouverture: 'glisser', ajout: 'pulsation', confirmation: 'toast', message: 'Ajouté à la commande'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Éditorial'), t), teinter(pick('Disposition éditoriale'), t), sec('Au menu', [el('titre', {texte: 'Au menu aujourd’hui', balise: 'h2'}), el('onglets', {elements: [{titre: 'Midi', texte: 'Décrivez ici vos formules du midi.'}, {titre: 'Soir', texte: 'Décrivez ici la carte du soir.'}, {titre: 'Week-end', texte: 'Vos spécialités du week-end.'}]})]), teinter(pick('Grille d’images'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'liste')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 9. EXPRESS — orienté livraison */
(() => { const t = {fond: '#fff7f2', alterne: '#ffeadf', sombre: '#1c1c1c', degrade: 'linear-gradient(120deg,#e63946,#ff8f3a)', texteSurSombre: '#ffffff'};
  const E = () => avecNav(pick('En-tête fixe en haut')), P = () => avecNav(teinter(pick('Pied simple'), t));
  theme({slug: 'express', nom: 'Express Livraison', categorie: 'Fast-food', etiquettes: ['Populaire', 'Nouveau'], design: 'Orienté livraison',
    description: 'Tout est pensé pour commander vite : en-tête fixe avec panier, modes de commande en boutons, catégories en carrousel, liste horizontale et panier latéral en direct.',
    caracteristiques: ['En-tête fixe avec panier toujours visible', 'Retrait et livraison en boutons', 'Liste horizontale des produits', 'Panier latéral en direct', 'Confirmation animée à chaque ajout'],
    tokens: {primary: '#E63946', primaryHover: '#C62D39', secondary: '#FFB703', dark: '#1C1C1C', lightBg: '#FFF7F2', cardBg: '#FFFFFF', textMain: '#1C1C1C', textMuted: '#6B6B6B', border: '#F1E2D8', fontHeading: 'Outfit', fontBody: 'Nunito', fontButton: 'Outfit', radiusSm: '10px', radiusMd: '16px', radiusLg: '24px'},
    interactions: {panier: {ouverture: 'glisser', ajout: 'rebond', confirmation: 'toast', message: 'Ajouté au panier ✓'}},
    pages: [page('accueil', 'Accueil', '', [E(), teinter(pick('Boutons d’action multiples'), t), teinter(pick('Retrait et livraison (boutons)'), t), teinter(pick('Catégories en carrousel'), t), teinter(pick('Liste horizontale'), t), teinter(pick('Panier latéral'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'grille')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

/* 10. GRAND ÉCRAN — visuel, grandes photographies */
(() => { const t = {fond: '#ffffff', alterne: '#f2f2f2', sombre: '#0f1215', degrade: 'linear-gradient(135deg,#0f1215,#2b3640)', texteSurSombre: '#ffffff'};
  const E = () => avecNav(pick('En-tête transparent')), P = () => avecNav(teinter(pick('Pied avec grande image'), t));
  theme({slug: 'grand-ecran', nom: 'Grand Écran', categorie: 'Moderne', etiquettes: ['Recommandé'], design: 'Visuel grandes photographies',
    description: 'Les photographies d’abord : diaporama plein écran, image pleine largeur, produits à image dominante, galerie en carrousel et pied de page sur photo.',
    caracteristiques: ['Diaporama plein écran', 'Produits à image dominante', 'Galerie en carrousel', 'Pied de page sur grande photo', 'Typographie Syne contemporaine'],
    tokens: {primary: '#F25C2A', primaryHover: '#D44A1C', secondary: '#2B3640', dark: '#0F1215', lightBg: '#FFFFFF', cardBg: '#FFFFFF', textMain: '#0F1215', textMuted: '#5D6670', border: '#E6E8EA', fontHeading: 'Syne', fontBody: 'Inter', fontButton: 'Syne', radiusSm: '6px', radiusMd: '12px', radiusLg: '18px'},
    interactions: {panier: {ouverture: 'glisser', ajout: 'rebond', confirmation: 'toast', message: 'Ajouté'}},
    pages: [page('accueil', 'Accueil', '', [E(), (() => { const d = teinter(pick('Diaporama (slider)'), t); d.children[0].props.hauteur = 'ecran'; return d; })(), teinter(pick('Meilleures ventes'), t), teinter(pick('Image pleine largeur'), t), teinter(pick('Carrousel'), t), P()]),
      page('carte', 'La carte', 'carte', pageCarte(t, E, P, 'photos')), page('infos', 'Infos', 'infos', pageInfos(t, E, P))]});
})();

// Définitions finales (schéma 2)
for (const t of THEMES) {
  t.definition = {schema: 2, tokens: t.tokens, pages: t.pages, interactions: t.interactions || {}, animations: {}};
  t.css = t.css || '';
}
module.exports = THEMES;
if (require.main === module) {
  for (const t of THEMES) { let c = 0; t.pages.forEach(p => p.sections.forEach(s => parcourir(s, () => c++))); console.log(t.slug, t.pages.length, 'pages', c, 'éléments', JSON.stringify(t.definition).length, 'octets'); }
}
