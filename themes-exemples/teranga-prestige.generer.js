// Thème « Teranga Prestige » — format d'export TerangaResto v2 (importable dans Studio → Mode code → Importer).
'use strict';
let n = 0; const id = p => `${p}${(++n).toString(36).padStart(3, '0')}`;
const S = (d, t, m) => ({d: d || {}, t: t || {}, m: m || {}});
const el = (type, props, styles, extra) => Object.assign({id: id(type.slice(0, 2)), type, props: props || {}, styles: styles || S()}, extra || {});
const sec = (nom, enfants, styles, props) => el('section', Object.assign({nom, largeur: 'boite', contenuMax: 1200, hauteur: 'auto'}, props || {}), styles || S({pt: '96px', pb: '96px'}, {pt: '72px', pb: '72px'}, {pt: '56px', pb: '56px'}), {children: enfants});
const cont = (enfants, props, styles, extra) => el('conteneur', Object.assign({direction: 'column', espace: 16}, props || {}), styles || S(), Object.assign({children: enfants}, extra || {}));
const cols = (c, enfants, props) => el('colonnes', Object.assign({colonnes: c, espace: 28, aligner: 'stretch'}, props || {}), S(), {children: enfants});
const app = (type, delai, extra) => ({entree: Object.assign({type, duree: 900, delai: delai || 0, easing: 'cubic-bezier(.34,1.56,.64,1)'}, extra || {})});
const douce = (type, delai) => ({entree: {type, duree: 850, delai: delai || 0, easing: 'ease-out', distance: 36}});
const surtitre = (t, clair) => el('badge', {texte: t, forme: 'pilule', fond: clair ? 'rgba(255,255,255,.12)' : 'rgba(181,83,42,.10)', couleur: clair ? '#F3D9A4' : '#B5532A'}, S({espacementLettres: '1.5px', casse: 'uppercase'}));
const titre = (t, b, st, anim) => el('titre', {texte: t, balise: b || 'h2'}, st, anim ? {anim} : undefined);
const texte = (h, st) => el('texte', {html: h}, st);
const btn = (t, action, style, extra, anim) => el('bouton', Object.assign({texte: t, action, style, taille: 'g', alignement: 'flex-start'}, extra || {}), S(), anim ? {anim} : undefined);
const atout = (icone, t, x, d) => el('carte', {icone, titre: t, texte: x, disposition: 'haut'},
  S({fond: '#FFFFFF', rayon: '22px', ombre: 's', bordureLargeur: '1px', bordureCouleur: '#EFE5D8', bordureStyle: 'solid'}), {anim: Object.assign(douce('glisser_haut', d), {survol: {type: 'soulever', duree: 260}})});

const sections = [
  // 1. Annonce
  sec('Annonce', [el('barre_annonce', {texte: 'Commandez en ligne en une minute · Sur place, à emporter ou en livraison selon le restaurant', icone: 'fa-solid fa-bag-shopping', defilement: true},
    S({fond: '#1C1410', couleur: '#F3D9A4', taillePolice: '13.5px', graisse: '600'}))], S(), {largeur: 'pleine'}),
  // 2. En-tête
  sec('En-tête', [el('entete', {variante: 'collant', logoSource: 'restaurant', afficherNom: true,
    liens: [{texte: 'Accueil', cible: '#accueil'}, {texte: 'La carte', cible: '#menu'}, {texte: 'Notre maison', cible: '#maison'}, {texte: 'Infos', cible: '#contact'}],
    boutonTexte: 'Commander', boutonAction: 'menu', panier: true, telephone: true}, S({ombre: 's'}))], S(), {largeur: 'pleine'}),
  // 3. Bannière
  sec('Bannière', [cols({d: 2, t: 1, m: 1}, [
    cont([
      surtitre('Cuisine généreuse · faite maison', true),
      titre('{{restaurant.nom}}', 'h1', S({couleur: '#FFF8EE', taillePolice: '72px', interligne: 1.02, espacementLettres: '-1.5px'}, {taillePolice: '56px'}, {taillePolice: '42px'}), app('glisser_haut', 100)),
      texte('<p>Des recettes de famille, des produits frais et le goût de la Teranga. Choisissez vos plats, nous les préparons à la commande.</p>',
        S({couleur: 'rgba(255,248,238,.82)', taillePolice: '19px', interligne: 1.6, largeurMax: '540px'}, {}, {taillePolice: '17px'})),
      cont([btn('Découvrir la carte', 'menu', 'plein', {icone: 'fa-solid fa-utensils'}, douce('glisser_haut', 350)),
        Object.assign(btn('Commander sur WhatsApp', 'whatsapp', 'contour', {icone: 'fa-brands fa-whatsapp'}, douce('glisser_haut', 450)), {css: '.trb-btn{color:#FFF8EE;border-color:rgba(255,248,238,.55);box-shadow:none}.trb-btn:hover{background:rgba(255,248,238,.1)}'})],
        {direction: 'row', envelopper: true, espace: 12}, S({mt: '10px'})),
      cont([
        el('liste', {elements: [{icone: 'fa-solid fa-leaf', texte: 'Produits frais'}], couleurIcone: '#D9A441'}, S({couleur: '#F3E6D2', taillePolice: '14px'})),
        el('liste', {elements: [{icone: 'fa-solid fa-fire-burner', texte: 'Préparé à la commande'}], couleurIcone: '#D9A441'}, S({couleur: '#F3E6D2', taillePolice: '14px'})),
        el('liste', {elements: [{icone: 'fa-solid fa-bolt', texte: 'Commande rapide'}], couleurIcone: '#D9A441'}, S({couleur: '#F3E6D2', taillePolice: '14px'}))],
        {direction: 'row', envelopper: true, espace: 22}, S({mt: '18px'}), {anim: douce('fondu', 650)})
    ], {justifier: 'center', espace: 18}),
    cont([el('produit_vedette', {source: 'meilleures_ventes', surTitre: 'Notre suggestion', disposition: 'fond', texteBouton: 'Ajouter au panier'},
      S({rayon: '28px', ombre: 'xl', hauteurMin: '460px'}, {hauteurMin: '380px'}, {hauteurMin: '320px'}), {anim: Object.assign(app('zoom_avant', 250), {continue: {type: 'flotter', duree: 6000}})})],
      {justifier: 'center'}, S({}, {}, {mt: '8px'}))
  ], {aligner: 'center', espace: 56})],
    S({pt: '120px', pb: '120px', degrade: 'radial-gradient(circle at 85% 15%, rgba(217,164,65,.28), transparent 45%), linear-gradient(140deg, #1C1410 0%, #3A2016 55%, #6E2E16 100%)', hauteurMin: '88vh'},
      {pt: '88px', pb: '88px', hauteurMin: 'auto'}, {pt: '64px', pb: '72px'}), {ancre: 'accueil'}),
  // 4. Atouts
  sec('Nos engagements', [
    cont([surtitre('Pourquoi nous'), titre('Le goût du fait maison, la simplicité en plus', 'h2', S({alignement: 'center', largeurMax: '720px'}), douce('glisser_haut'))], {aligner: 'center', espace: 12}),
    cols({d: 4, t: 2, m: 1}, [
      atout('fa-solid fa-leaf', 'Produits frais', 'Sélectionnés avec soin pour des plats pleins de saveurs.', 0),
      atout('fa-solid fa-fire-burner', 'Préparé à la commande', 'Chaque plat est cuisiné au moment où vous le commandez.', 120),
      atout('fa-solid fa-bag-shopping', 'Commande facile', 'Ajoutez au panier, validez : c’est prêt en quelques clics.', 240),
      atout('fa-solid fa-heart', 'L’esprit Teranga', 'Un accueil chaleureux, sur place comme à distance.', 360)], {espace: 20})
  ], S({pt: '96px', pb: '96px', fond: '#FBF7F1'}, {pt: '72px', pb: '72px'}, {pt: '56px', pb: '56px'})),
  // 5. Catégories
  sec('Catégories', [
    cont([surtitre('Explorer'), titre('Que voulez-vous goûter aujourd’hui ?', 'h2', S({alignement: 'center'}))], {aligner: 'center', espace: 10}),
    el('categories', {titre: '', modele: 'cartes', accueilSeulement: true, action: 'filtrer'}, S({mt: '12px'}), {anim: douce('glisser_haut', 100)})
  ], S({pt: '88px', pb: '40px'}, {pt: '64px', pb: '32px'}, {pt: '48px', pb: '24px'})),
  // 6. La carte
  sec('La carte', [
    el('grille_produits', {titre: 'Notre carte', sousTitre: 'Touchez un plat pour voir les détails et les options, ou ajoutez-le directement au panier.',
      source: 'tous', limite: 0, colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', afficherPrix: true, afficherDescription: true, afficherBouton: true,
      filtres: true, recherche: true, tri: 'ordre', vide: 'La carte arrive très bientôt.'}, S(), {anim: douce('fondu')})
  ], S({pt: '48px', pb: '96px'}, {pt: '40px', pb: '72px'}, {pt: '24px', pb: '56px'}), {ancre: 'menu'}),
  // 7. Les plus commandés
  sec('Les plus commandés', [
    cont([surtitre('Coups de cœur', true), titre('Les plus commandés', 'h2', S({couleur: '#FFF8EE'})),
      texte('<p>Calculé à partir des vraies commandes du restaurant.</p>', S({couleur: 'rgba(255,248,238,.7)'}))], {espace: 10}),
    el('grille_produits', {titre: '', source: 'meilleures_ventes', limite: 4, colonnes: {d: 4, t: 2, m: 2}, modele: 'image', afficherPrix: true, afficherDescription: false, afficherBouton: true,
      vide: 'Les meilleures ventes apparaîtront ici avec les premières commandes.'}, S({mt: '16px'}), {anim: douce('glisser_haut', 120)})
  ], S({pt: '96px', pb: '96px', fond: '#1C1410', couleur: '#F3E6D2'}, {pt: '72px', pb: '72px'}, {pt: '56px', pb: '56px'})),
  // 8. Notre maison
  sec('Notre maison', [cols({d: 2, t: 1, m: 1}, [
    cont([surtitre('Notre maison'), titre('Une cuisine qui rassemble', 'h2', S({taillePolice: '44px'}, {}, {taillePolice: '32px'})),
      texte('<p>Chez <strong>{{restaurant.nom}}</strong>, chaque plat raconte une histoire : celle des recettes transmises, des marchés du matin et des repas partagés.</p><p>Que vous passiez nous voir ou que vous commandiez en ligne, nous mettons le même soin dans chaque assiette.</p>',
        S({taillePolice: '17px', interligne: 1.75, couleur: '#4A3B30'})),
      btn('Voir la carte', 'menu', 'texte', {icone: 'fa-solid fa-arrow-right', taille: 'm'})], {justifier: 'center', espace: 16}, S(), {anim: douce('glisser_droite')}),
    cont([
      el('carte', {icone: 'fa-solid fa-award', titre: 'Notre promesse', texte: 'Des portions généreuses, des prix clairs et un service attentionné, à chaque commande.', disposition: 'haut'},
        S({fond: '#FFFFFF', rayon: '24px', ombre: 'm', pt: '8px', pb: '8px'})),
      el('liste', {couleurIcone: '#B5532A', elements: [{icone: 'fa-solid fa-check', texte: 'Commande en ligne simple et rapide'}, {icone: 'fa-solid fa-check', texte: 'Paiement selon les moyens proposés par le restaurant'},
        {icone: 'fa-solid fa-check', texte: 'Suivi de votre commande'}, {icone: 'fa-solid fa-check', texte: 'Contact direct par téléphone ou WhatsApp'}]},
        S({fond: '#FFFFFF', rayon: '24px', ombre: 's', pt: '26px', pb: '26px', pl: '26px', pr: '26px', taillePolice: '15.5px'}))
    ], {justifier: 'center', espace: 18}, S(), {anim: douce('glisser_gauche', 150)})
  ], {aligner: 'center', espace: 56})], S({pt: '104px', pb: '104px', fond: '#F4ECE1'}, {pt: '72px', pb: '72px'}, {pt: '56px', pb: '56px'}), {ancre: 'maison'}),
  // 9. Avis réels
  sec('Avis clients', [el('natif_avis', {})], S(), {largeur: 'pleine'}),
  // 10. Infos pratiques
  sec('Infos pratiques', [
    cont([surtitre('Infos pratiques'), titre('Venez nous voir ou commandez', 'h2', S({alignement: 'center'}))], {aligner: 'center', espace: 10}),
    cols({d: 3, t: 1, m: 1}, [
      cont([el('horaires', {titre: 'Horaires', surligner: true})], {}, S({fond: '#FFFFFF', rayon: '22px', ombre: 's', pt: '28px', pb: '28px', pl: '28px', pr: '28px'}), {anim: douce('glisser_haut', 0)}),
      cont([el('contact', {titre: 'Nous joindre', telephone: true, adresse: true, whatsapp: true}), el('reseaux_sociaux', {style: 'rond', taille: 20})], {espace: 18},
        S({fond: '#FFFFFF', rayon: '22px', ombre: 's', pt: '28px', pb: '28px', pl: '28px', pr: '28px'}), {anim: douce('glisser_haut', 120)}),
      cont([el('localisation', {titre: 'Nous trouver', texteBouton: 'Itinéraire'}), el('livraison', {titre: 'Comment commander'})], {espace: 18},
        S({fond: '#FFFFFF', rayon: '22px', ombre: 's', pt: '28px', pb: '28px', pl: '28px', pr: '28px'}), {anim: douce('glisser_haut', 240)})], {espace: 20})
  ], S({pt: '96px', pb: '96px', fond: '#FBF7F1'}, {pt: '72px', pb: '72px'}, {pt: '56px', pb: '56px'}), {ancre: 'contact'}),
  // 11. Appel final
  sec('Appel à commander', [cont([
    titre('Une petite faim ?', 'h2', S({couleur: '#FFFFFF', alignement: 'center', taillePolice: '48px'}, {}, {taillePolice: '34px'}), app('zoom_avant')),
    texte('<p>Votre commande est prête en quelques clics.</p>', S({couleur: 'rgba(255,255,255,.88)', alignement: 'center', taillePolice: '18px'})),
    cont([Object.assign(btn('Commander maintenant', 'commander', 'plein', {icone: 'fa-solid fa-bag-shopping', alignement: 'center'}, {continue: {type: 'perso:lueur', duree: 2600}}), {css: '.trb-btn{background:#1C1410;color:#FFF8EE}'}),
      Object.assign(btn('Appeler', 'appeler', 'contour', {icone: 'fa-solid fa-phone', alignement: 'center'}), {css: '.trb-btn{color:#FFFFFF;border-color:rgba(255,255,255,.7);box-shadow:none}.trb-btn:hover{background:rgba(255,255,255,.12)}'})], {direction: 'row', justifier: 'center', envelopper: true, espace: 12})
  ], {aligner: 'center', espace: 14})],
    S({pt: '88px', pb: '88px', degrade: 'linear-gradient(120deg, #93401E 0%, #B5532A 45%, #D9A441 120%)'}, {pt: '72px', pb: '72px'}, {pt: '56px', pb: '56px'})),
  // 12. Pied de page
  sec('Pied de page', [el('pied_de_page', {colonnes: [
    {type: 'logo', texte: 'Cuisine généreuse et faite maison. Commandez en ligne, nous nous occupons du reste.'},
    {type: 'liens', titre: 'Navigation', texte: 'Accueil|#accueil\nLa carte|#menu\nNotre maison|#maison\nInfos pratiques|#contact'},
    {type: 'contact', titre: 'Contact'}, {type: 'horaires', titre: 'Horaires'}],
    copyright: '© {{annee}} {{restaurant.nom}} · Tous droits réservés'}, S({fond: '#140E0B'}))], S(), {largeur: 'pleine'})
];
// Les boutons de la bannière s'alignent au centre sur téléphone.
const theme = {
  schema: 2,
  tokens: {primary: '#B5532A', primaryHover: '#93401E', secondary: '#D9A441', dark: '#1C1410', lightBg: '#FBF7F1', cardBg: '#FFFFFF',
    textMain: '#231A14', textMuted: '#7A6B5E', border: '#EADFD2', headerBg: '#FFFFFF', headerText: '#231A14', footerBg: '#140E0B', footerText: '#E9DCCB',
    fontHeading: 'Fraunces', fontBody: 'Manrope', radiusSm: '10px', radiusMd: '18px', radiusLg: '28px'},
  boutons: {forme: 'pilule'}, ombres: 'douces',
  animations: {niveau: 'douces', css: '@keyframes lueur {\n  0%, 100% { box-shadow: 0 0 0 0 rgba(255,255,255,.0) }\n  50% { box-shadow: 0 0 0 10px rgba(255,255,255,.18) }\n}'},
  page: {sections}
};
const css = `/* Teranga Prestige — finitions */
.trb-titre { letter-spacing: -0.02em; }
.trb-badge { font-size: 11.5px; letter-spacing: .14em; padding: 7px 14px; }
.trb-btn-g { padding: 15px 30px; box-shadow: 0 10px 24px rgba(181,83,42,.22); }
.trb-btn-contour { border-width: 1.5px; }
.trb-p { border: 1px solid #EFE5D8; border-radius: 20px; }
.trb-p-prix { font-family: 'Fraunces', Georgia, serif; font-size: 1.08rem; }
.trb-p-btn { box-shadow: 0 6px 14px rgba(181,83,42,.25); }
.trb-filtres button { padding: 9px 18px; }
.trb-carte-icone { color: #B5532A; }
.trb-carte-icone i { background: rgba(181,83,42,.09); width: 56px; height: 56px; border-radius: 16px; display: inline-flex; align-items: center; justify-content: center; font-size: 22px; }
.trb-cats-cartes .trb-cat { border-radius: 22px; }
.trb-vedette-fond .trb-vedette-txt { padding: 40px 32px; }
.trb-annonce { letter-spacing: .02em; }
.trb-pied { padding-top: 72px; }
@media (max-width: 640px) {
  .trb-bouton-zone { justify-content: center !important; }
  .trb-btn-g { width: 100%; }
}`;
const exportTheme = {format: 'terangaresto-theme', format_version: 2, exporte_le: new Date().toISOString(),
  theme: {nom: 'Teranga Prestige', slug: 'teranga-prestige', description: 'Thème élégant et chaleureux : bannière sombre dorée avec le plat le plus commandé, carte complète filtrable, meilleures ventes réelles, histoire de la maison, avis réels, infos pratiques et appel à commander. Animations douces, entièrement adapté au téléphone.',
    caracteristiques: ['Bannière plein écran avec le produit le plus commandé', 'Carte complète avec recherche et filtres', 'Meilleures ventes calculées sur les vraies commandes', 'Avis clients réels', 'Horaires, contact et localisation automatiques', 'Animations douces (désactivées si le visiteur le demande)', 'Optimisé ordinateur, tablette et téléphone'],
    presentation: {ordinateur: {disposition: 'image_droite', titre: 'Teranga Prestige', sous_titre: 'Élégant, chaleureux, prêt à vendre', fond: '#FBF7F1', bouton_texte: 'Découvrir', bouton_couleur: '#B5532A', police: 'Fraunces'}, telephone: {disposition: 'maquette_telephone', fond: '#1C1410', couleur_titre: '#FFF8EE', couleur_texte: 'rgba(255,248,238,.8)'}}},
  version: 1, definition: theme, css};
require('fs').writeFileSync(__dirname + '/teranga-prestige.theme.json', JSON.stringify(exportTheme, null, 2));
console.log('ok', JSON.stringify(theme).length, 'octets');
