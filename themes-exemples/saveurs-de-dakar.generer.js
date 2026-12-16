// Thème « Saveurs de Dakar » — paquet d'import TerangaResto (format terangaresto-theme-zip 1).
// Uniquement des éléments natifs du Studio : chaque texte, image, bouton et section reste modifiable.
// Produits, prix, catégories, avis, horaires et coordonnées viennent toujours des vraies données du restaurant.
// Usage : node saveurs-de-dakar.generer.js <dossier_sortie>   (puis empaquetage .zip : voir saveurs-de-dakar.empaqueter.py)
'use strict';
const fs = require('fs'), path = require('path');
const OUT = process.argv[2] || '/tmp/sdd';
const IMG = n => `/assets/themes/saveurs-de-dakar/${n}.webp`;   // adresses d'origine (remplacées à l'import par le stockage)

let n = 0; const id = p => `${p}${(++n).toString(36).padStart(3, '0')}`;
const S = (d, t, m) => ({d: d || {}, t: t || {}, m: m || {}});
const el = (type, props, styles, extra) => Object.assign({id: id(type.slice(0, 2)), type, props: props || {}, styles: styles || S()}, extra || {});
const sec = (nom, enfants, styles, props, extra) => el('section', Object.assign({nom, largeur: 'boite', contenuMax: 1240, hauteur: 'auto'}, props || {}),
  styles || S({pt: '112px', pb: '112px'}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'}), Object.assign({children: enfants}, extra || {}));
const cont = (enfants, props, styles, extra) => el('conteneur', Object.assign({direction: 'column', espace: 16}, props || {}), styles || S(), Object.assign({children: enfants}, extra || {}));
const cols = (c, enfants, props, styles) => el('colonnes', Object.assign({colonnes: c, espace: 32, aligner: 'stretch'}, props || {}), styles || S(), {children: enfants});

// Animations : entrées au défilement, survols et mouvements continus (désactivés si le visiteur réduit les animations).
const entree = (type, delai, extra) => ({entree: Object.assign({type, duree: 900, delai: delai || 0, easing: 'ease-out', distance: 40}, extra || {})});
const elastique = (type, delai) => ({entree: {type, duree: 1000, delai: delai || 0, easing: 'cubic-bezier(.34,1.56,.64,1)', distance: 48}});
const avec = (a, b) => Object.assign({}, a, b);

const OR = '#E3A63C', TERRE = '#C4512B', EBENE = '#16100C', SABLE = '#F7F0E5', CREME = '#FFF9F0', BAOBAB = '#2E5A3C';
const surtitre = (t, clair) => el('badge', {texte: t, forme: 'pilule', fond: clair ? 'rgba(227,166,60,.16)' : 'rgba(196,81,43,.10)', couleur: clair ? OR : TERRE},
  S({espacementLettres: '2px', casse: 'uppercase', taillePolice: '11.5px', graisse: '700'}));
const titre = (t, b, st, anim) => el('titre', {texte: t, balise: b || 'h2'}, st || S(), anim ? {anim} : undefined);
const texte = (h, st, anim) => el('texte', {html: h}, st || S(), anim ? {anim} : undefined);
const bouton = (t, action, style, extra, anim, css) => Object.assign(el('bouton', Object.assign({texte: t, action, style, taille: 'g', alignement: 'flex-start'}, extra || {}), S(), anim ? {anim} : undefined), css ? {css} : {});
const image = (nom, alt, props, st, anim) => el('image', Object.assign({src: IMG(nom), alt, ajustement: 'cover', ratio: '1/1', posX: 50, posY: 50, zoom: 1, opacite: 1}, props || {}), st || S({rayon: '28px'}), anim ? {anim} : undefined);
const entete2 = (t, sous, clair, align) => cont([surtitre(t[0], clair), titre(t[1], 'h2', S({alignement: align || 'center', couleur: clair ? CREME : EBENE, largeurMax: '760px'}), entree('glisser_haut')),
  sous ? texte(`<p>${sous}</p>`, S({alignement: align || 'center', couleur: clair ? 'rgba(255,249,240,.72)' : '#6E5F52', taillePolice: '17.5px', interligne: 1.7, largeurMax: '620px'}, {}, {taillePolice: '16px'}), entree('fondu', 150)) : null].filter(Boolean),
  {aligner: align === 'left' ? 'flex-start' : 'center', espace: 14});

// Carte « signature » : photo, nom, phrase. Survol : la carte se soulève.
const signature = (img, nom, phrase, delai) => el('carte', {image: IMG(img), titre: nom, texte: phrase, disposition: 'haut'},
  S({fond: '#FFFFFF', rayon: '26px', ombre: 'm', bordureLargeur: '1px', bordureCouleur: '#EFE3D3', bordureStyle: 'solid', debordement: 'hidden'}),
  {anim: avec(entree('glisser_haut', delai), {survol: {type: 'soulever', duree: 320}}),
   css: '.trb-carte-media{overflow:hidden}.trb-carte-media img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;transition:transform .9s cubic-bezier(.2,.7,.2,1)}.trb-carte:hover .trb-carte-media img{transform:scale(1.07)}'});
const engagement = (icone, t, x, delai) => el('carte', {icone, titre: t, texte: x, disposition: 'haut'},
  S({fond: 'rgba(255,255,255,.04)', rayon: '24px', bordureLargeur: '1px', bordureCouleur: 'rgba(227,166,60,.22)', bordureStyle: 'solid', couleur: CREME}),
  {anim: avec(entree('glisser_haut', delai), {survol: {type: 'soulever', duree: 350}}),
   css: '.trb-carte{background:transparent;box-shadow:none}.trb-carte h3{color:#FFF9F0}.trb-carte p{color:rgba(255,249,240,.72)}'});
const chiffre = (valeur, libelle, delai) => cont([titre(valeur, 'h3', S({couleur: OR, taillePolice: '38px', interligne: 1}, {}, {taillePolice: '30px'})),
  texte(`<p>${libelle}</p>`, S({couleur: 'rgba(255,249,240,.75)', taillePolice: '14px'}))], {espace: 4}, S(), {anim: entree('fondu', delai)});

const sections = [
  // 1. Bandeau défilant
  sec('Bandeau', [el('barre_annonce', {texte: 'Cuisine sénégalaise faite maison · Commande en ligne en une minute · Sur place, à emporter ou en livraison selon le restaurant', icone: 'fa-solid fa-star', defilement: true},
    S({fond: EBENE, couleur: OR, taillePolice: '13px', graisse: '600', espacementLettres: '.5px'}))], S(), {largeur: 'pleine'}),
  // 2. En-tête fixe
  sec('En-tête', [el('entete', {variante: 'collant', logoSource: 'restaurant', afficherNom: true,
    liens: [{texte: 'Accueil', cible: '#accueil'}, {texte: 'Signatures', cible: '#signatures'}, {texte: 'La carte', cible: '#menu'}, {texte: 'Notre histoire', cible: '#histoire'}, {texte: 'Infos', cible: '#contact'}],
    boutonTexte: 'Commander', boutonAction: 'menu', panier: true, telephone: true}, S({ombre: 's'}))], S(), {largeur: 'pleine'}),
  // 3. Bannière : photo plein cadre (thiéboudienne), voile ébène, texte en cascade, plat flottant
  sec('Bannière', [cols({d: 2, t: 1, m: 1}, [
    cont([
      surtitre('Le goût de la Teranga', true),
      titre('{{restaurant.nom}}', 'h1', S({couleur: CREME, taillePolice: '84px', interligne: 0.98, espacementLettres: '-2px'}, {taillePolice: '60px'}, {taillePolice: '44px', espacementLettres: '-1px'}), elastique('glisser_haut', 120)),
      texte('<p>Thiéboudienne du jour, yassa fondant, mafé généreux et bissap glacé : la cuisine de Dakar, préparée à la commande avec des produits frais.</p>',
        S({couleur: 'rgba(255,249,240,.86)', taillePolice: '20px', interligne: 1.6, largeurMax: '560px'}, {}, {taillePolice: '17px'}), entree('glisser_haut', 320)),
      cont([
        bouton('Découvrir la carte', 'menu', 'plein', {icone: 'fa-solid fa-utensils'}, avec(entree('glisser_haut', 480), {clic: {type: 'pression', duree: 450}})),
        bouton('Commander sur WhatsApp', 'whatsapp', 'contour', {icone: 'fa-brands fa-whatsapp'}, entree('glisser_haut', 580),
          '.trb-btn{color:#FFF9F0;border-color:rgba(255,249,240,.6);box-shadow:none;backdrop-filter:blur(6px)}.trb-btn:hover{background:rgba(255,249,240,.12)}')],
        {direction: 'row', envelopper: true, espace: 12}, S({mt: '12px'})),
      cont([chiffre('100 %', 'fait maison', 700), chiffre('15 min', 'préparation moyenne', 820), chiffre('7 j/7', 'en ligne', 940)], {direction: 'row', envelopper: true, espace: 36}, S({mt: '26px'}))
    ], {justifier: 'center', espace: 18}),
    cont([
      image('poisson-braise', 'Poisson braisé, crevettes et légumes grillés', {ratio: '1/1'}, S({rayon: '50%', ombre: 'xl', bordureLargeur: '10px', bordureCouleur: 'rgba(255,249,240,.14)', bordureStyle: 'solid', largeurMax: '520px', debordement: 'hidden'}, {largeurMax: '440px'}, {largeurMax: '300px'}),
        avec(elastique('zoom_avant', 260), {continue: {type: 'flotter', duree: 7000}})),
      el('badge', {texte: 'Plat signature du chef', forme: 'pilule', fond: OR, couleur: EBENE}, S({taillePolice: '13px', graisse: '800', mt: '-34px'}), {anim: avec(elastique('rebond', 900), {continue: {type: 'pulsation', duree: 3200}})})
    ], {aligner: 'center', justifier: 'center', espace: 0})
  ], {aligner: 'center', espace: 56})],
    S({pt: '132px', pb: '132px', fond: EBENE, fondImage: IMG('thieboudienne'), fondX: 50, fondY: 50, voile: 'rgba(22,16,12,1)', voileOpacite: 0.78, hauteurMin: '92vh'},
      {pt: '96px', pb: '96px', hauteurMin: 'auto'}, {pt: '72px', pb: '80px', fondY: 40}), {ancre: 'accueil'}),
  // 4. Ruban de spécialités
  sec('Ruban', [el('barre_annonce', {texte: 'Thiéboudienne ✦ Yassa poulet ✦ Mafé ✦ Poisson braisé ✦ Thiéré ✦ Accras ✦ Bissap ✦ Café Touba ✦ Thiakry', icone: 'fa-solid fa-pepper-hot', defilement: true},
    S({fond: OR, couleur: EBENE, taillePolice: '17px', graisse: '700', police: 'DM Serif Display'}))], S(), {largeur: 'pleine'}),
  // 5. Nos signatures (photos réelles, cartes animées en cascade)
  sec('Nos signatures', [
    entete2(['Nos signatures', 'Les plats qui font notre réputation'], 'Des recettes transmises de génération en génération, cuisinées chaque jour comme à la maison.'),
    cols({d: 3, t: 2, m: 2}, [
      signature('thieboudienne', 'Thiéboudienne', 'Riz rouge parfumé, poisson frais farci au roof, légumes fondants.', 0),
      signature('yassa', 'Yassa poulet', 'Poulet mariné au citron, oignons confits et riz safrané.', 140),
      signature('mafe', 'Mafé', 'Sauce onctueuse à l’arachide, viande tendre et riz blanc.', 280),
      signature('poisson-braise', 'Poisson braisé', 'Grillé au feu de bois, crevettes, légumes et sauce piquante.', 0),
      signature('thiere', 'Thiéré', 'Couscous de mil, sauce aux légumes et viande mijotée.', 140),
      signature('accras', 'Accras', 'Beignets dorés et croustillants, à partager… ou pas.', 280)
    ], {espace: 26}, S({mt: '28px'}))
  ], S({pt: '112px', pb: '112px', fond: SABLE}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'}), {ancre: 'signatures'}),
  // 6. Catégories réelles
  sec('Catégories', [
    entete2(['Explorer', 'Que voulez-vous goûter aujourd’hui ?']),
    el('categories', {titre: '', modele: 'ronds', accueilSeulement: true, action: 'filtrer'}, S({mt: '18px'}), {anim: entree('glisser_haut', 120)})
  ], S({pt: '96px', pb: '32px', fond: CREME}, {pt: '72px', pb: '24px'}, {pt: '56px', pb: '16px'})),
  // 7. La carte réelle (produits, prix, variantes du restaurant)
  sec('La carte', [
    el('grille_produits', {titre: 'Notre carte', sousTitre: 'Touchez un plat pour voir ses options, ou ajoutez-le directement au panier.', source: 'tous', limite: 0, tri: 'ordre',
      colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', prixEnAvant: false, effetImage: 'zoom', effetBouton: 'soulever', apparition: 'glisser',
      afficherPrix: true, afficherDescription: true, afficherBouton: true, texteBouton: 'Ajouter', filtres: true, recherche: true, vide: 'La carte arrive très bientôt.'}, S())
  ], S({pt: '32px', pb: '112px', fond: CREME}, {pt: '24px', pb: '80px'}, {pt: '16px', pb: '60px'}), {ancre: 'menu'}),
  // 8. Les plus commandés (calculés sur les vraies commandes)
  sec('Les plus commandés', [cols({d: 2, t: 1, m: 1}, [
    cont([entete2(['Coups de cœur', 'Les plus commandés'], 'Classés automatiquement à partir des vraies commandes du restaurant.', true, 'left'),
      bouton('Voir toute la carte', 'menu', 'plein', {icone: 'fa-solid fa-arrow-right'}, entree('glisser_haut', 300), `.trb-btn{background:${OR};color:${EBENE}}`)], {justifier: 'center', espace: 20}),
    el('produit_vedette', {source: 'meilleures_ventes', surTitre: 'Le plus demandé', disposition: 'fond', texteBouton: 'Ajouter au panier'},
      S({rayon: '30px', ombre: 'xl', hauteurMin: '440px'}, {hauteurMin: '380px'}, {hauteurMin: '320px'}), {anim: avec(elastique('basculer', 150), {survol: {type: 'incliner', duree: 400}})})
  ], {aligner: 'center', espace: 56}),
    el('grille_produits', {titre: '', source: 'meilleures_ventes', limite: 4, colonnes: {d: 4, t: 2, m: 2}, modele: 'image', effetImage: 'zoom', apparition: 'zoom',
      afficherPrix: true, afficherDescription: false, afficherBouton: true, texteBouton: 'Ajouter', vide: 'Les meilleures ventes apparaîtront ici avec les premières commandes.'}, S({mt: '48px'}))
  ], S({pt: '112px', pb: '112px', fond: EBENE, couleur: CREME, degrade: 'radial-gradient(circle at 12% 18%, rgba(227,166,60,.18), transparent 42%)'}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'})),
  // 9. Notre histoire (photo + texte + engagements)
  sec('Notre histoire', [cols({d: 2, t: 1, m: 1}, [
    cont([
      image('thiere', 'Table généreuse à la sénégalaise', {ratio: '4/3'}, S({rayon: '32px', ombre: 'l'}), avec(entree('glisser_droite', 0, {distance: 60}), {survol: {type: 'agrandir', duree: 600}})),
      image('bissap', 'Bissap maison glacé', {ratio: '1/1'}, S({rayon: '24px', ombre: 'xl', largeurMax: '220px', mt: '-110px', ml: '58%', bordureLargeur: '6px', bordureCouleur: CREME, bordureStyle: 'solid'},
        {ml: '60%'}, {largeurMax: '150px', mt: '-80px', ml: '52%'}), avec(elastique('zoom_avant', 450), {continue: {type: 'balancement', duree: 6000}}))
    ], {espace: 0}),
    cont([
      surtitre('Notre histoire'),
      titre('Une cuisine qui rassemble, comme à Dakar', 'h2', S({taillePolice: '48px', interligne: 1.08}, {taillePolice: '40px'}, {taillePolice: '32px'}), entree('glisser_haut')),
      texte('<p>Chez <strong>{{restaurant.nom}}</strong>, chaque assiette raconte la Teranga : l’hospitalité, le partage et le goût des marchés du matin.</p><p>Que vous veniez à table ou que vous commandiez en ligne, nous mettons le même soin dans chaque plat, du riz parfumé aux sauces mijotées des heures durant.</p>',
        S({taillePolice: '17.5px', interligne: 1.8, couleur: '#4E4036'}), entree('fondu', 150)),
      el('liste', {couleurIcone: TERRE, elements: [{icone: 'fa-solid fa-leaf', texte: 'Produits frais sélectionnés chaque matin'}, {icone: 'fa-solid fa-fire-burner', texte: 'Plats préparés à la commande'},
        {icone: 'fa-solid fa-hand-holding-heart', texte: 'Portions généreuses, prix clairs'}, {icone: 'fa-solid fa-motorcycle', texte: 'Retrait ou livraison selon le restaurant'}]},
        S({taillePolice: '16px', mt: '6px'}), entree('glisser_haut', 250)),
      bouton('Voir la carte', 'menu', 'texte', {icone: 'fa-solid fa-arrow-right', taille: 'm'}, entree('fondu', 400))
    ], {justifier: 'center', espace: 18})
  ], {aligner: 'center', espace: 72})], S({pt: '128px', pb: '128px', fond: SABLE}, {pt: '88px', pb: '88px'}, {pt: '64px', pb: '64px'}), {ancre: 'histoire'}),
  // 10. Engagements (fond ébène, cartes lumineuses)
  sec('Nos engagements', [
    entete2(['Nos engagements', 'Le soin du détail, du marché à votre table'], null, true),
    cols({d: 4, t: 2, m: 2}, [
      engagement('fa-solid fa-seedling', 'Frais et local', 'Légumes, poissons et viandes choisis chaque jour.', 0),
      engagement('fa-solid fa-mortar-pestle', 'Recettes authentiques', 'Les gestes et les épices de la cuisine sénégalaise.', 120),
      engagement('fa-solid fa-bolt', 'Commande rapide', 'Quelques clics : votre plat est en préparation.', 240),
      engagement('fa-solid fa-heart', 'L’esprit Teranga', 'Un accueil chaleureux, sur place comme à distance.', 360)
    ], {espace: 20}, S({mt: '32px'}))
  ], S({pt: '104px', pb: '104px', fond: EBENE, couleur: CREME, degrade: 'radial-gradient(circle at 88% 85%, rgba(196,81,43,.28), transparent 45%)'}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'})),
  // 11. Galerie (mosaïque de photos réelles)
  sec('Galerie', [
    entete2(['En images', 'Le plaisir commence par les yeux']),
    el('galerie', {images: [
      {src: IMG('thieboudienne'), alt: 'Thiéboudienne', legende: 'Thiéboudienne'}, {src: IMG('yassa'), alt: 'Yassa poulet', legende: 'Yassa poulet'},
      {src: IMG('bissap'), alt: 'Bissap maison', legende: 'Bissap maison'}, {src: IMG('mafe-riz'), alt: 'Mafé', legende: 'Mafé'},
      {src: IMG('cafe-touba'), alt: 'Café Touba', legende: 'Café Touba'}, {src: IMG('viande-sauce'), alt: 'Viande en sauce', legende: 'Viande en sauce'},
      {src: IMG('beignets'), alt: 'Beignets', legende: 'Beignets'}, {src: IMG('thiakry'), alt: 'Thiakry', legende: 'Thiakry'},
      {src: IMG('poisson-braise'), alt: 'Poisson braisé', legende: 'Poisson braisé'}, {src: IMG('accras'), alt: 'Accras', legende: 'Accras'}],
      disposition: 'mosaique', colonnes: {d: 4, t: 3, m: 2}, ratio: '1/1', espace: 14, arrondi: 22}, S({mt: '28px'}), {anim: entree('fondu', 150),
      css: '.trb-gal-el{overflow:hidden;border-radius:22px;position:relative}.trb-gal-el img{transition:transform 1.1s cubic-bezier(.2,.7,.2,1),filter .6s}.trb-gal-el:hover img{transform:scale(1.08);filter:saturate(1.15)}.trb-gal-el figcaption{position:absolute;left:14px;bottom:12px;color:#FFF9F0;font-weight:700;text-shadow:0 2px 10px rgba(0,0,0,.6);opacity:0;transform:translateY(8px);transition:.4s}.trb-gal-el:hover figcaption{opacity:1;transform:none}'})
  ], S({pt: '112px', pb: '112px', fond: CREME}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'})),
  // 12. Avis réels des clients
  sec('Avis clients', [el('natif_avis', {})], S(), {largeur: 'pleine'}),
  // 13. Questions fréquentes
  sec('Questions fréquentes', [cols({d: 2, t: 1, m: 1}, [
    cont([entete2(['Bon à savoir', 'Vos questions, nos réponses'], 'Une autre question ? Écrivez-nous sur WhatsApp, nous répondons rapidement.', false, 'left'),
      bouton('Nous écrire', 'whatsapp', 'contour', {icone: 'fa-brands fa-whatsapp'}, entree('fondu', 300))], {espace: 18}),
    el('accordeon', {premierOuvert: true, elements: [
      {titre: 'Comment passer commande ?', texte: 'Choisissez vos plats dans la carte, ajoutez-les au panier puis validez votre commande. C’est fait en une minute.'},
      {titre: 'Puis-je commander à emporter ou en livraison ?', texte: 'Les modes proposés (sur place, à emporter, livraison) s’affichent au moment de valider la commande.'},
      {titre: 'Comment payer ?', texte: 'Les moyens de paiement acceptés par le restaurant vous sont proposés lors de la validation.'},
      {titre: 'Les plats sont-ils préparés à la commande ?', texte: 'Oui : chaque plat est cuisiné au moment où vous le commandez, pour être servi chaud et savoureux.'}]},
      S({fond: '#FFFFFF', rayon: '24px', ombre: 's', pt: '10px', pb: '10px', pl: '18px', pr: '18px'}), {anim: entree('glisser_gauche', 150)})
  ], {aligner: 'center', espace: 56})], S({pt: '104px', pb: '104px', fond: SABLE}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'})),
  // 14. Infos pratiques (horaires, contact et localisation réels)
  sec('Infos pratiques', [
    entete2(['Infos pratiques', 'Venez nous voir ou commandez en ligne']),
    cols({d: 3, t: 1, m: 1}, [
      cont([el('horaires', {titre: 'Horaires', surligner: true})], {}, S({fond: '#FFFFFF', rayon: '24px', ombre: 's', pt: '30px', pb: '30px', pl: '30px', pr: '30px'}), {anim: avec(entree('glisser_haut', 0), {survol: {type: 'soulever', duree: 300}})}),
      cont([el('contact', {titre: 'Nous joindre', telephone: true, adresse: true, whatsapp: true}), el('reseaux_sociaux', {style: 'rond', taille: 20})], {espace: 18},
        S({fond: '#FFFFFF', rayon: '24px', ombre: 's', pt: '30px', pb: '30px', pl: '30px', pr: '30px'}), {anim: avec(entree('glisser_haut', 120), {survol: {type: 'soulever', duree: 300}})}),
      cont([el('localisation', {titre: 'Nous trouver', texteBouton: 'Itinéraire'}), el('livraison', {titre: 'Comment commander'})], {espace: 18},
        S({fond: '#FFFFFF', rayon: '24px', ombre: 's', pt: '30px', pb: '30px', pl: '30px', pr: '30px'}), {anim: avec(entree('glisser_haut', 240), {survol: {type: 'soulever', duree: 300}})})
    ], {espace: 22}, S({mt: '28px'}))
  ], S({pt: '104px', pb: '104px', fond: CREME}, {pt: '80px', pb: '80px'}, {pt: '60px', pb: '60px'}), {ancre: 'contact'}),
  // 15. Appel final (photo bissap, voile terre)
  sec('Appel à commander', [cont([
    surtitre('Une petite faim ?', true),
    titre('Votre plat préféré, prêt en quelques minutes', 'h2', S({couleur: CREME, alignement: 'center', taillePolice: '56px', interligne: 1.05, largeurMax: '820px'}, {taillePolice: '44px'}, {taillePolice: '34px'}), elastique('zoom_avant')),
    cont([
      bouton('Commander maintenant', 'commander', 'plein', {icone: 'fa-solid fa-bag-shopping', alignement: 'center'}, {continue: {type: 'pulsation', duree: 2400}, clic: {type: 'onde', duree: 600}}, `.trb-btn{background:${OR};color:${EBENE}}`),
      bouton('Appeler', 'appeler', 'contour', {icone: 'fa-solid fa-phone', alignement: 'center'}, null, '.trb-btn{color:#FFF9F0;border-color:rgba(255,249,240,.7);box-shadow:none}.trb-btn:hover{background:rgba(255,249,240,.12)}')
    ], {direction: 'row', justifier: 'center', envelopper: true, espace: 12}, S({mt: '10px'}))
  ], {aligner: 'center', espace: 16})],
    S({pt: '120px', pb: '120px', fond: TERRE, fondImage: IMG('bissap'), fondY: 50, voile: 'rgba(110,32,16,1)', voileOpacite: 0.82}, {pt: '88px', pb: '88px'}, {pt: '68px', pb: '68px'})),
  // 16. Pied de page
  sec('Pied de page', [el('pied_de_page', {colonnes: [
    {type: 'logo', texte: 'Cuisine sénégalaise faite maison, servie avec le sourire. Commandez en ligne, nous nous occupons du reste.'},
    {type: 'liens', titre: 'Navigation', texte: 'Accueil|#accueil\nNos signatures|#signatures\nLa carte|#menu\nNotre histoire|#histoire\nInfos pratiques|#contact'},
    {type: 'contact', titre: 'Contact'}, {type: 'horaires', titre: 'Horaires'}],
    copyright: '© {{annee}} {{restaurant.nom}} · Tous droits réservés'}, S({fond: '#0F0B08'}))], S(), {largeur: 'pleine'})
];

const definition = {
  schema: 2,
  tokens: {primary: TERRE, primaryHover: '#A43F1E', secondary: OR, dark: EBENE, lightBg: CREME, cardBg: '#FFFFFF',
    textMain: '#201712', textMuted: '#76665A', border: '#EBDDCB', headerBg: '#FFFFFF', headerText: '#201712', footerBg: '#0F0B08', footerText: '#EADCC8',
    fontHeading: 'DM Serif Display', fontBody: 'Outfit', radiusSm: '12px', radiusMd: '20px', radiusLg: '30px'},
  boutons: {forme: 'pilule'}, ombres: 'douces',
  animations: {niveau: 'riches'},
  pages: [{id: 'accueil', nom: 'Accueil', chemin: '', sections}]
};
const css = `/* Saveurs de Dakar — finitions (portée limitée au site du restaurant par la plateforme) */
.trb-titre { letter-spacing: -0.015em; }
.trb-badge { padding: 8px 16px; }
.trb-btn-g { padding: 16px 32px; font-weight: 700; letter-spacing: .01em; box-shadow: 0 12px 28px rgba(196,81,43,.28); transition: transform .25s ease, box-shadow .25s ease; }
.trb-btn-g:hover { transform: translateY(-2px); box-shadow: 0 18px 34px rgba(196,81,43,.34); }
.trb-btn-contour { border-width: 1.5px; }
.trb-carte-corps h3 { font-family: 'DM Serif Display', Georgia, serif; font-size: 1.5rem; margin-bottom: 6px; }
.trb-carte-icone i { width: 60px; height: 60px; border-radius: 18px; display: inline-flex; align-items: center; justify-content: center; font-size: 24px; color: #E3A63C; background: rgba(227,166,60,.12); }
.trb-p { border: 1px solid #EFE3D3; border-radius: 22px; overflow: hidden; }
.trb-p-prix { font-family: 'DM Serif Display', Georgia, serif; font-size: 1.15rem; color: #C4512B; }
.trb-p-btn { box-shadow: 0 8px 18px rgba(196,81,43,.28); }
.trb-filtres button { padding: 10px 20px; border-radius: 999px; }
.trb-cats-ronds .trb-cat-img { box-shadow: 0 10px 24px rgba(22,16,12,.14); transition: transform .35s cubic-bezier(.34,1.56,.64,1); }
.trb-cats-ronds .trb-cat:hover .trb-cat-img { transform: scale(1.08) rotate(-3deg); }
.trb-vedette-fond .trb-vedette-txt { padding: 40px 34px; }
.trb-accordeon details { border-bottom: 1px solid #EFE3D3; padding: 6px 0; }
.trb-accordeon summary { font-weight: 700; font-size: 1.05rem; padding: 14px 0; cursor: pointer; }
.trb-annonce { letter-spacing: .02em; }
.trb-pied { padding-top: 80px; }
@media (max-width: 640px) {
  .trb-bouton-zone { justify-content: center !important; }
  .trb-btn-g { width: 100%; justify-content: center; }
  .trb-carte-corps { padding: 12px 12px 14px; }
  .trb-carte-corps h3 { font-size: 1.08rem; }
  .trb-carte-corps p { font-size: 12.5px; line-height: 1.5; }
  .trb-carte-icone i { width: 46px; height: 46px; font-size: 19px; border-radius: 14px; }
  .trb-p-prix { font-size: .98rem; white-space: nowrap; }
  .trb-p-pied { flex-wrap: wrap; gap: 8px; }
  .trb-p-btn { padding: 8px 12px; font-size: 12.5px; white-space: nowrap; flex: 1 1 100%; justify-content: center; }
}
@media (prefers-reduced-motion: reduce) {
  .trb-carte-img img, .trb-gal-el img, .trb-btn-g { transition: none !important; }
}`;

const meta = {
  nom: 'Saveurs de Dakar', slug: 'saveurs-de-dakar', categorie: 'Cuisine africaine',
  description: 'Thème premium pour restaurant sénégalais : bannière plein écran sur photo réelle, plats signatures, carte réelle filtrable, plus commandés calculés sur les vraies commandes, histoire, engagements, galerie mosaïque, avis réels, questions fréquentes et infos pratiques. Animations riches et fluides, entièrement adapté au téléphone.',
  caracteristiques: ['Bannière plein écran sur photo réelle avec plat flottant', 'Plats signatures en cartes animées', 'Carte réelle avec recherche et filtres (produits, prix et variantes du restaurant)',
    'Plus commandés calculés sur les vraies commandes', 'Galerie mosaïque avec zoom au survol', 'Avis, horaires, contact et localisation automatiques',
    'Animations d’entrée, survols et mouvements continus (respecte « réduire les animations »)', 'Optimisé ordinateur, tablette et téléphone', 'Tous les textes, images et sections modifiables'],
  auteur: 'TerangaResto', version_libelle: '1.0', image_couverture: IMG('thieboudienne'),
  images: ['thieboudienne', 'poisson-braise', 'yassa', 'mafe'].map(IMG),
  presentation: {ordinateur: {disposition: 'fond_texte_bas', titre: 'Saveurs de Dakar', sous_titre: 'Premium, chaleureux, prêt à vendre', image: IMG('thieboudienne'), voile: 0.55, bouton_texte: 'Découvrir', bouton_couleur: OR, bouton_texte_couleur: EBENE, police: 'DM Serif Display'},
    telephone: {disposition: 'maquette_telephone', fond: EBENE, couleur_titre: CREME, couleur_texte: 'rgba(255,249,240,.8)'}}
};

fs.mkdirSync(path.join(OUT, 'styles'), {recursive: true}); fs.mkdirSync(path.join(OUT, 'pages'), {recursive: true});
fs.mkdirSync(path.join(OUT, 'ressources/images'), {recursive: true}); fs.mkdirSync(path.join(OUT, 'bibliotheque'), {recursive: true});
const imagesUtilisees = [...new Set((JSON.stringify(definition) + JSON.stringify(meta)).match(/\/assets\/themes\/saveurs-de-dakar\/[a-z-]+\.webp/g))];
const manifeste = {};
for (const u of imagesUtilisees) {
  const fichier = 'ressources/images/' + u.split('/').pop();
  if (!fs.existsSync(path.join(OUT, fichier))) throw new Error('Image absente : ' + fichier);
  manifeste[u] = {fichier, type: 'image/webp', taille: fs.statSync(path.join(OUT, fichier)).size};
}
fs.writeFileSync(path.join(OUT, 'definition.json'), JSON.stringify(definition));
fs.writeFileSync(path.join(OUT, 'styles/theme.css'), css);
fs.writeFileSync(path.join(OUT, 'pages/accueil.json'), JSON.stringify(definition.pages[0], null, 1));
fs.writeFileSync(path.join(OUT, 'ressources/manifeste.json'), JSON.stringify(manifeste, null, 2));
fs.writeFileSync(path.join(OUT, 'bibliotheque/ressources.json'), '[]');
fs.writeFileSync(path.join(OUT, 'theme.json'), JSON.stringify({format: 'terangaresto-theme-zip', format_version: 1, application: 'TerangaResto', exporte_le: new Date().toISOString(),
  theme: meta, contenu: {definition: 'definition.json', css: 'styles/theme.css'}, pages: [{nom: 'Accueil', chemin: '', fichier: 'pages/accueil.json'}],
  version: {numero: 1, etat: 'brouillon'}, schema: 2,
  ressources: Object.entries(manifeste).map(([url, m]) => Object.assign({url_origine: url}, m)), ressources_non_incluses: [], bibliotheque: 0}, null, 2));
fs.writeFileSync(path.join(OUT, 'LISEZMOI.md'), `# Saveurs de Dakar\n\nPaquet de thème TerangaResto (format terangaresto-theme-zip 1).\n\n- 1 page, ${sections.length} sections, uniquement des éléments natifs (tout est modifiable)\n- ${imagesUtilisees.length} images WebP incluses\n- Produits, prix, catégories, avis, horaires et coordonnées : données réelles du restaurant\n\nPour l'importer : Laboratoire de thèmes → Studio → Importer / exporter un thème → déposer ce fichier .zip.\n`);
let nb = 0; (function p(l) { l.forEach(x => { nb++; if (x.children) p(x.children); }); })(sections);
console.log(`ok : ${sections.length} sections, ${nb} éléments, ${imagesUtilisees.length} images, définition ${JSON.stringify(definition).length} octets, CSS ${css.length} octets`);
