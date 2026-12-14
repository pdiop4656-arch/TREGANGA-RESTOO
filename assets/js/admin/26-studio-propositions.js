/* TerangaResto — Studio : CATALOGUE DES PROPOSITIONS VISUELLES (sections et composants prêts à déposer).
   Source unique : le panneau « Ajouter » du Mode visuel les affiche avec une miniature réelle (rendue par le
   même moteur que les sites), et tools/laboratoire-themes/generer_amorce_v2.js les recopie dans la
   bibliothèque centrale (ressources « systeme »). Une proposition n'impose rien : une fois déposée, chaque
   élément se modifie, se déplace ou se supprime librement.
   Aucune photo de produit, aucun prix, aucun avis n'est inventé : les produits et avis sont des éléments
   dynamiques lus chez le restaurant ; les illustrations /assets/images/studio/ sont des visuels génériques. */
(function (racine) {
  'use strict';
  let n = 0;
  const id = p => `p${p}${(++n).toString(36)}`;
  const S = (d, t, m) => ({d: d || {}, t: t || {}, m: m || {}});
  const el = (type, props, styles, extra) => Object.assign({id: id(type.slice(0, 2)), type, props: props || {}, styles: styles || S()}, extra || {});
  const sec = (nom, enfants, styles, props, extra) => el('section', Object.assign({nom, largeur: 'boite', contenuMax: 1200, hauteur: 'auto'}, props || {}), styles || S({pt: '80px', pb: '80px'}, {pt: '64px', pb: '64px'}, {pt: '48px', pb: '48px'}), Object.assign({children: enfants}, extra || {}));
  const cont = (enfants, props, styles, extra) => el('conteneur', Object.assign({direction: 'column', espace: 16}, props || {}), styles || S(), Object.assign({children: enfants}, extra || {}));
  const ligne = (enfants, props) => cont(enfants, Object.assign({direction: 'row', envelopper: true, espace: 12}, props || {}));
  const col = (nb, enfants, props, styles) => el('colonnes', Object.assign({colonnes: {d: nb, t: Math.min(nb, 2), m: 1}, espace: 32, aligner: 'center'}, props || {}), styles || S(),
    {children: enfants.map(e => Array.isArray(e) ? cont(e) : e)});
  const titre = (texte, balise, styles, anim) => el('titre', {texte, balise: balise || 'h2'}, styles, anim ? {anim} : undefined);
  const texte = (html, styles) => el('texte', {html}, styles);
  const bouton = (t, action, style, extra, styles) => el('bouton', Object.assign({texte: t, action, style: style || 'plein', taille: 'm', alignement: 'flex-start'}, extra || {}), styles);
  const image = (src, ratio, styles, extra) => el('image', Object.assign({src, alt: '', ajustement: 'cover', ratio: ratio || '4/3', posX: 50, posY: 50}, extra || {}), styles || S({rayon: '20px'}));
  const badge = (t, fond) => el('badge', {texte: t, forme: 'pilule', fond: fond || ''});
  const anim = (type, delai, extra) => ({entree: Object.assign({type, duree: 800, delai: delai || 0}, extra || {})});
  const I = f => `/assets/images/studio/${f}`;
  const blanc = {couleur: '#ffffff'}, pleine = {largeur: 'pleine'};
  const liens = [{texte: 'Accueil', cible: '#accueil'}, {texte: 'Menu', cible: '#menu'}, {texte: 'À propos', cible: '#apropos'}, {texte: 'Contact', cible: '#contact'}];
  const P = [];
  const prop = (categorie, nom, description, noeud, extra) => P.push(Object.assign({id: 'p-' + P.length, categorie, nom, description, noeud}, extra || {}));

  /* ---------------- EN-TÊTES ---------------- */
  prop('En-têtes et navigation', 'En-tête classique', 'Logo, menu, bouton Commander et panier ; menu repliable sur téléphone.',
    sec('En-tête', [el('entete', {variante: 'classique', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Commander', boutonAction: 'menu', panier: true})], S(), pleine));
  prop('En-têtes et navigation', 'En-tête fixe en haut', 'Reste visible pendant le défilement.',
    sec('En-tête fixe', [el('entete', {variante: 'collant', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Commander', boutonAction: 'menu', panier: true, telephone: true})], S(), pleine));
  prop('En-têtes et navigation', 'Logo centré', 'Navigation à gauche, logo au centre, actions à droite.',
    sec('En-tête centré', [el('entete', {variante: 'centre', logoSource: 'restaurant', afficherNom: true, liens: liens.slice(0, 3), boutonTexte: '', panier: true})], S(), pleine));
  prop('En-têtes et navigation', 'En-tête sombre + annonce', 'Barre d’annonce défilante au-dessus d’un en-tête sombre.',
    sec('En-tête sombre', [el('barre_annonce', {texte: 'Commandez en ligne · retrait et livraison', icone: 'fa-solid fa-truck-fast', defilement: true}),
      el('entete', {variante: 'classique', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Commander', boutonAction: 'menu', panier: true}, S({fond: '#16110e', couleur: '#f6efe6'}))], S(), pleine));
  prop('En-têtes et navigation', 'En-tête transparent', 'Se pose sur la bannière qui suit (texte clair).',
    sec('En-tête transparent', [el('entete', {variante: 'transparent', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Réserver', boutonAction: 'appeler', panier: true})], S(), pleine));

  /* ---------------- ACCUEILS ---------------- */
  prop('Accueil et Hero', 'Image en arrière-plan', 'Photo plein écran, voile sombre, titre et deux boutons.',
    sec('Accueil photo', [cont([badge('Bienvenue'), titre('{{restaurant.nom}}', 'h1', S({couleur: '#ffffff', taillePolice: '72px'}, {taillePolice: '52px'}, {taillePolice: '38px'}), anim('glisser_haut')),
      texte('<p>Une cuisine généreuse, préparée chaque jour avec des produits frais du marché.</p>', S({couleur: 'rgba(255,255,255,.9)', taillePolice: '20px', largeurMax: '620px'}, {}, {taillePolice: '17px'})),
      ligne([bouton('Voir le menu', 'menu', 'plein', {icone: 'fa-solid fa-utensils', taille: 'g'}), bouton('Nous appeler', 'appeler', 'contour', {icone: 'fa-solid fa-phone', taille: 'g'}, S({couleur: '#ffffff'}))])], {espace: 20})],
    S({pt: '140px', pb: '140px', fondImage: I('ambiance.svg'), fondTaille: 'cover', voile: '#000000', voileOpacite: 0.35, hauteurMin: '86vh'}, {}, {pt: '96px', pb: '96px', hauteurMin: '78vh'}), {}, {}));
  prop('Accueil et Hero', 'Image à droite, texte à gauche', 'Texte à gauche, grande image arrondie à droite.',
    sec('Accueil côte à côte', [col(2, [[badge('Cuisine maison'), titre('Le goût de la maison, servi chez vous', 'h1', S({taillePolice: '56px'}, {taillePolice: '44px'}, {taillePolice: '34px'})),
      texte('<p>Plats du jour, spécialités et boissons fraîches. Commandez en quelques secondes.</p>', S({taillePolice: '18px'})),
      ligne([bouton('Commander', 'menu', 'plein', {taille: 'g', icone: 'fa-solid fa-bag-shopping'}), bouton('WhatsApp', 'whatsapp', 'doux', {taille: 'g', icone: 'fa-brands fa-whatsapp'})])],
      [image(I('plat-1.svg'), '1/1', S({rayon: '32px', ombre: 'l'}), {alt: 'Plat signature'})]], {espace: 56}, S())], S({pt: '96px', pb: '96px', fond: '#fbf6ee'})));
  prop('Accueil et Hero', 'Texte centré sur photo', 'Titre centré sur une photo, avec badge et bouton.',
    sec('Accueil centré', [cont([badge('Ouvert aujourd’hui'), titre('{{restaurant.nom}}', 'h1', S({couleur: '#fff', alignement: 'center', taillePolice: '64px'}, {}, {taillePolice: '38px'}), anim('zoom_avant')),
      texte('<p>Sur place, à emporter ou en livraison.</p>', S({couleur: 'rgba(255,255,255,.88)', alignement: 'center', taillePolice: '19px'})),
      bouton('Découvrir la carte', 'menu', 'plein', {taille: 'g', alignement: 'center'})], {aligner: 'center'})],
    S({pt: '160px', pb: '160px', fondImage: I('interieur.svg'), fondTaille: 'cover', voile: '#000000', voileOpacite: 0.45}, {}, {pt: '100px', pb: '100px'})));
  prop('Accueil et Hero', 'Présentation du restaurant', 'Titre, accroche et trois blocs d’information (horaires, livraison, à emporter).',
    sec('Accueil à blocs', [cont([titre('{{restaurant.nom}}', 'h1', S({alignement: 'center', taillePolice: '58px'}, {}, {taillePolice: '36px'})),
      texte('<p>Tout ce qu’il faut savoir, en un coup d’œil.</p>', S({alignement: 'center'})),
      col(3, [el('carte', {icone: 'fa-solid fa-clock', titre: 'Ouvert 7j/7', texte: 'Consultez nos horaires.', disposition: 'haut'}, S(), {anim: anim('glisser_haut', 0)}),
        el('carte', {icone: 'fa-solid fa-motorcycle', titre: 'Livraison', texte: 'Dans les zones desservies.', disposition: 'haut'}, S(), {anim: anim('glisser_haut', 120)}),
        el('carte', {icone: 'fa-solid fa-bag-shopping', titre: 'À emporter', texte: 'Commandez, venez récupérer.', disposition: 'haut'}, S(), {anim: anim('glisser_haut', 240)})], {espace: 20})], {aligner: 'stretch', espace: 24})],
    S({pt: '96px', pb: '96px', degrade: 'linear-gradient(180deg, #fff3e4, #ffffff)'})));
  prop('Accueil et Hero', 'Éditorial', 'Grand titre à empattements, chapeau et image décalée — style magazine.',
    sec('Accueil éditorial', [col(2, [[el('separateur', {style: 'solid', epaisseur: 2, largeur: 18}, S({mb: '0px', ml: '0px'})),
      titre('Cuisine sincère, produits du jour.', 'h1', S({taillePolice: '64px', police: 'Fraunces', graisse: '700'}, {taillePolice: '48px'}, {taillePolice: '36px'})),
      texte('<p><em>Chaque matin, nous composons la carte avec ce que le marché offre de meilleur.</em></p>', S({taillePolice: '19px', couleur: '#5b4a3e'})), bouton('Lire la carte', 'menu', 'texte', {icone: 'fa-solid fa-arrow-right'})],
      [image(I('plat-3.svg'), '3/4', S({rayon: '0px', mt: '60px'}, {}, {mt: '0px'}))]], {espace: 64, aligner: 'start'})], S({pt: '110px', pb: '110px', fond: '#f6f1ea'})));
  prop('Accueil et Hero', 'Moderne dégradé', 'Dégradé coloré, badge, deux boutons et produit mis en avant (réel).',
    sec('Accueil moderne', [col(2, [[badge('Nouveau', '#111111'), titre('Faim ? On s’occupe de tout.', 'h1', S({couleur: '#ffffff', taillePolice: '58px'}, {}, {taillePolice: '36px'})),
      texte('<p>Commande en ligne rapide, paiement à la livraison ou en ligne.</p>', S({couleur: 'rgba(255,255,255,.9)'})),
      ligne([bouton('Commander', 'commander', 'plein', {taille: 'g'}, S({fond: '#111111'})), bouton('Voir le menu', 'menu', 'contour', {taille: 'g'}, S({couleur: '#ffffff'}))])],
      [el('produit_vedette', {source: 'meilleures_ventes', surTitre: 'Le plus commandé', disposition: 'fond', texteBouton: 'Ajouter'}, S({rayon: '24px', ombre: 'xl'}), {anim: anim('flou', 200)})]], {espace: 40})],
    S({pt: '100px', pb: '100px', degrade: 'linear-gradient(120deg, #e63946, #f4a261)'})));
  prop('Accueil et Hero', 'Plusieurs images', 'Trois colonnes : visuel, titre, visuel décalé.',
    sec('Accueil original', [col(3, [[image(I('plat-2.svg'), '3/4', S({rayon: '200px 200px 24px 24px'}))],
      [badge('Depuis toujours'), titre('{{restaurant.nom}}', 'h1', S({alignement: 'center', taillePolice: '52px', police: 'Playfair Display'})), texte('<p>Une adresse chaleureuse au cœur du quartier.</p>', S({alignement: 'center'})), bouton('Commander', 'menu', 'plein', {alignement: 'center'})],
      [image(I('plat-4.svg'), '3/4', S({rayon: '24px 24px 200px 200px', mt: '80px'}, {}, {mt: '0px'}))]], {colonnes: {d: 3, t: 3, m: 1}, espace: 28, aligner: 'center'})], S({pt: '90px', pb: '90px', fond: '#fdf8f2'})));
  prop('Accueil et Hero', 'Minimaliste animé', 'Beaucoup d’espace, un titre fort qui apparaît en fondu et un seul bouton.',
    sec('Accueil minimaliste', [cont([titre('Simple. Frais. Bon.', 'h1', S({alignement: 'center', taillePolice: '80px', graisse: '800', espacementLettres: '-2px'}, {taillePolice: '60px'}, {taillePolice: '42px'}), anim('fondu')),
      bouton('Commander', 'menu', 'contour', {alignement: 'center', taille: 'g'})], {aligner: 'center', espace: 28})], S({pt: '180px', pb: '180px', fond: '#ffffff'}, {}, {pt: '110px', pb: '110px'})));

  /* ---------------- BANNIÈRES ---------------- */
  prop('Commandes et interactions', 'Appel à commander', 'Bandeau coloré avec deux boutons d’action.',
    sec('Appel à commander', [cont([titre('Une petite faim ?', 'h2', S({couleur: '#fff', alignement: 'center'})), texte('<p>Commandez en quelques secondes.</p>', S({couleur: 'rgba(255,255,255,.9)', alignement: 'center'})),
      ligne([bouton('Commander', 'commander', 'plein', {taille: 'g'}, S({fond: '#111'})), bouton('WhatsApp', 'whatsapp', 'contour', {taille: 'g', icone: 'fa-brands fa-whatsapp'}, S({couleur: '#fff'}))], {justifier: 'center'})], {aligner: 'center'})],
    S({pt: '72px', pb: '72px', degrade: 'linear-gradient(120deg, #c1440e, #e07b39)'})));
  prop('Commandes et interactions', 'Bannière photo', 'Image de fond, titre et bouton alignés à gauche.',
    sec('Bannière photo', [cont([titre('Nos spécialités du moment', 'h2', S({couleur: '#fff', taillePolice: '44px'})), bouton('Je découvre', 'menu', 'plein')], {espace: 18})],
      S({pt: '110px', pb: '110px', fondImage: I('plat-2.svg'), fondTaille: 'cover', fondX: 70, voile: '#000000', voileOpacite: 0.4})));
  prop('Commandes et interactions', 'Bandeau livraison', 'Bande fine : modes de commande réels du restaurant.',
    sec('Bandeau livraison', [col(2, [[titre('Sur place, à emporter ou livré', 'h3')], [el('livraison', {titre: ''})]], {aligner: 'center'})], S({pt: '28px', pb: '28px', fond: '#fff3e4'})));
  prop('Commandes et interactions', 'Bannière promotion', 'Encadré promotionnel avec badge.',
    sec('Promotion', [cont([badge('Offre', '#e63946'), titre('Écrivez ici votre offre du moment', 'h2', S({alignement: 'center'})), texte('<p>Précisez les conditions de l’offre.</p>', S({alignement: 'center'})), bouton('En profiter', 'menu', 'plein', {alignement: 'center'})],
      {aligner: 'center'}, S({fond: '#ffffff', rayon: '28px', ombre: 'l', pt: '48px', pb: '48px', pl: '24px', pr: '24px', largeurMax: '760px', ml: 'auto', mr: 'auto'}))], S({pt: '64px', pb: '64px', fond: '#f3ece2'})));

  /* ---------------- PRÉSENTATIONS ---------------- */
  prop('Présentation et contenu', 'Notre histoire — image à gauche', 'Photo et texte côte à côte.',
    sec('Notre histoire', [col(2, [[image(I('interieur.svg'), '4/3', S({rayon: '24px'}), {anim: anim('glisser_droite')})],
      [badge('Notre histoire'), titre('Une passion transmise de génération en génération', 'h2'), texte('<p>Racontez ici l’histoire de votre restaurant, vos origines et ce qui rend votre cuisine unique.</p>'), bouton('Découvrir le menu', 'menu', 'contour')]], {espace: 56})], undefined, {ancre: 'apropos'}));
  prop('Présentation et contenu', 'Notre histoire — image à droite', 'Texte puis grande image.',
    sec('À propos', [col(2, [[badge('À propos'), titre('Une cuisine du cœur', 'h2'), texte('<p>Présentez votre équipe, vos valeurs et votre savoir-faire.</p>'), el('liste', {elements: [{icone: 'fa-solid fa-check', texte: 'Produits frais'}, {icone: 'fa-solid fa-check', texte: 'Fait maison'}]})],
      [image(I('marche.svg'), '4/3', S({rayon: '24px'}), {anim: anim('glisser_gauche')})]], {espace: 56})], S({pt: '80px', pb: '80px', fond: '#faf7f2'}), {ancre: 'apropos'}));
  prop('Présentation et contenu', 'Le chef', 'Portrait et citation du chef.',
    sec('Le chef', [col(2, [[image(I('chef.svg'), '3/4', S({rayon: '24px'}))], [badge('Le chef'), titre('Une cuisine signée', 'h2', S({police: 'Fraunces'})), texte('<p><em>« Écrivez ici la philosophie de votre chef. »</em></p>', S({taillePolice: '20px'}))]], {espace: 48})]));
  prop('Présentation et contenu', 'Nos valeurs', 'Trois cartes à icône.',
    sec('Nos valeurs', [titre('Pourquoi nous choisir', 'h2', S({alignement: 'center'})), col(3, [
      el('carte', {icone: 'fa-solid fa-leaf', titre: 'Produits frais', texte: 'Sélectionnés chaque matin.', disposition: 'haut'}, S(), {anim: anim('glisser_haut', 0), }),
      el('carte', {icone: 'fa-solid fa-fire', titre: 'Fait maison', texte: 'Préparé sur place.', disposition: 'haut'}, S(), {anim: anim('glisser_haut', 150)}),
      el('carte', {icone: 'fa-solid fa-heart', titre: 'Accueil chaleureux', texte: 'Comme à la maison.', disposition: 'haut'}, S(), {anim: anim('glisser_haut', 300)})], {espace: 20})], S({pt: '80px', pb: '80px', fond: '#f7f3ed'})));
  prop('Présentation et contenu', 'Commander en 3 étapes', 'Explication du parcours de commande.',
    sec('Comment commander', [titre('Commander en 3 étapes', 'h2', S({alignement: 'center'})), col(3, [
      cont([el('icone', {classe: 'fa-solid fa-utensils', taille: 26, couleur: '#ffffff', fond: 'var(--primary)'}), titre('1. Choisissez', 'h3'), texte('<p>Parcourez le menu.</p>')], {aligner: 'center'}),
      cont([el('icone', {classe: 'fa-solid fa-bag-shopping', taille: 26, couleur: '#ffffff', fond: 'var(--primary)'}), titre('2. Ajoutez', 'h3'), texte('<p>Composez votre panier.</p>')], {aligner: 'center'}),
      cont([el('icone', {classe: 'fa-solid fa-motorcycle', taille: 26, couleur: '#ffffff', fond: 'var(--primary)'}), titre('3. Savourez', 'h3'), texte('<p>Sur place, à emporter ou livré.</p>')], {aligner: 'center'})])], undefined));

  /* ---------------- PRODUITS (données réelles) ---------------- */
  prop('Produits', 'Grille de la carte', 'Tous les produits réels, filtres par catégorie et recherche.',
    sec('Notre carte', [el('grille_produits', {titre: 'Notre carte', sousTitre: 'Choisissez, ajoutez au panier, commandez.', source: 'tous', limite: 12, colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', afficherPrix: true, afficherDescription: true, afficherBouton: true, filtres: true, recherche: true, vide: 'Aucun produit pour le moment.'})], undefined, {ancre: 'menu'}));
  prop('Produits', 'Meilleures ventes', 'Les produits les plus commandés (commandes réelles).',
    sec('Meilleures ventes', [el('grille_produits', {titre: 'Les plus commandés', source: 'meilleures_ventes', limite: 4, colonnes: {d: 4, t: 2, m: 2}, modele: 'image', afficherBouton: true})], S({pt: '72px', pb: '72px', fond: '#fff8ee'})));
  prop('Produits', 'Produit vedette', 'Le plat du moment mis en avant.',
    sec('Plat du moment', [el('produit_vedette', {source: 'meilleures_ventes', surTitre: 'Le plat du moment', disposition: 'gauche', texteBouton: 'Ajouter au panier'})], S({pt: '80px', pb: '80px', fond: '#fbf3e8'})));
  prop('Produits', 'Menu façon carte', 'Liste élégante par catégorie, pointillés jusqu’au prix.',
    sec('Menu', [el('liste_produits', {titre: 'Le menu', source: 'tous', grouper: true, pointilles: true, photos: false})], S({pt: '80px', pb: '80px', largeurMax: '920px', ml: 'auto', mr: 'auto'}), {ancre: 'menu'}));
  prop('Produits', 'Menu avec photos', 'Liste par catégorie avec petites photos.',
    sec('Menu photos', [el('liste_produits', {titre: 'À la carte', source: 'tous', grouper: true, pointilles: false, photos: true})], undefined, {ancre: 'menu'}));
  prop('Produits', 'Grille horizontale', 'Cartes horizontales sur deux colonnes.',
    sec('Carte horizontale', [el('grille_produits', {titre: 'Nos plats', source: 'disponibles', limite: 8, colonnes: {d: 2, t: 2, m: 1}, modele: 'horizontal', afficherBouton: true})]));
  prop('Produits', 'Nouveautés', 'Derniers produits ajoutés par le restaurant.',
    sec('Nouveautés', [el('grille_produits', {titre: 'Nouveautés', source: 'nouveautes', limite: 3, colonnes: {d: 3, t: 3, m: 1}, modele: 'carte', afficherBouton: true})]));

  /* ---------------- CATÉGORIES ---------------- */
  prop('Catégories', 'Catégories en cartes', 'Grandes cartes avec image ; filtrent les grilles de produits.',
    sec('Catégories', [el('categories', {titre: 'Explorer le menu', modele: 'cartes', accueilSeulement: true, action: 'filtrer'})]));
  prop('Catégories', 'Catégories rondes', 'Ronds avec image, façon « stories ».',
    sec('Catégories rondes', [el('categories', {titre: '', modele: 'ronds', accueilSeulement: false, action: 'filtrer'})], S({pt: '32px', pb: '32px'})));
  prop('Catégories', 'Catégories en pastilles', 'Pastilles compactes.',
    sec('Pastilles', [el('categories', {titre: '', modele: 'pastilles', accueilSeulement: false, action: 'filtrer'})], S({pt: '24px', pb: '24px'})));

  /* ---------------- SERVICES ---------------- */
  prop('Présentation et contenu', 'Nos services', 'Sur place, à emporter, livraison.',
    sec('Services', [titre('Nos services', 'h2', S({alignement: 'center'})), col(3, [
      el('carte', {image: I('interieur.svg'), titre: 'Sur place', texte: 'Une salle chaleureuse.', disposition: 'haut'}),
      el('carte', {image: I('plat-1.svg'), titre: 'À emporter', texte: 'Prêt en quelques minutes.', disposition: 'haut'}),
      el('carte', {image: I('plat-4.svg'), titre: 'Livraison', texte: 'Chez vous ou au bureau.', disposition: 'haut'})], {espace: 20})]));
  prop('Présentation et contenu', 'Traiteur et événements', 'Présentation d’une offre traiteur + bouton d’appel.',
    sec('Traiteur', [col(2, [[badge('Événements'), titre('Traiteur pour vos événements', 'h2'), texte('<p>Mariages, baptêmes, réunions : décrivez votre offre.</p>'), ligne([bouton('Nous appeler', 'appeler', 'plein', {icone: 'fa-solid fa-phone'}), bouton('WhatsApp', 'whatsapp', 'contour', {icone: 'fa-brands fa-whatsapp'})])],
      [el('carte', {image: I('ambiance.svg'), titre: 'Sur devis', texte: 'Menus adaptés à votre budget.', disposition: 'fond'})]], {espace: 40})], S({pt: '80px', pb: '80px', fond: '#f6f1ea'})));

  /* ---------------- GALERIES ---------------- */
  const gal = [I('plat-1.svg'), I('plat-2.svg'), I('interieur.svg'), I('plat-3.svg'), I('boissons.svg'), I('plat-4.svg')].map(src => ({src, alt: ''}));
  prop('Présentation et contenu', 'Grille d’images', 'Trois colonnes d’images — remplacez-les par vos photos.',
    sec('Galerie', [titre('En images', 'h2', S({alignement: 'center'})), el('galerie', {images: gal, disposition: 'grille', colonnes: {d: 3, t: 3, m: 2}, ratio: '4/3', espace: 12, arrondi: 14})]));
  prop('Présentation et contenu', 'Mosaïque', 'Disposition en mosaïque avec grandes et petites images.',
    sec('Mosaïque', [el('galerie', {images: gal, disposition: 'mosaique', colonnes: {d: 4, t: 3, m: 2}, espace: 10, arrondi: 12})]));
  prop('Présentation et contenu', 'Carrousel', 'Défilement horizontal (glisser au doigt).',
    sec('Carrousel', [titre('L’ambiance', 'h2'), el('galerie', {images: gal, disposition: 'carrousel', colonnes: {d: 3, t: 2, m: 1}, ratio: '4/3', espace: 14, arrondi: 16})]));
  prop('Présentation et contenu', 'Galerie du restaurant', 'Photos réellement publiées par le restaurant (section d’origine).',
    sec('Galerie du restaurant', [el('natif_galerie', {})], S(), pleine));

  /* ---------------- CONTACT ---------------- */
  prop('Présentation et contenu', 'Infos pratiques', 'Horaires, coordonnées et localisation réels.',
    sec('Infos pratiques', [col(3, [[el('horaires', {titre: 'Horaires', surligner: true})], [el('contact', {titre: 'Contact', telephone: true, adresse: true, whatsapp: true})], [el('localisation', {titre: 'Nous trouver', texteBouton: 'Itinéraire'}), el('reseaux_sociaux', {style: 'rond', taille: 20})]])], S({pt: '72px', pb: '72px', fond: '#f7f3ed'}), {ancre: 'contact'}));
  prop('Présentation et contenu', 'Contact WhatsApp', 'Grand appel à écrire sur WhatsApp ou appeler.',
    sec('Contact rapide', [cont([el('icone', {classe: 'fa-brands fa-whatsapp', taille: 34, couleur: '#ffffff', fond: '#25D366'}), titre('Une question ? Écrivez-nous', 'h2', S({alignement: 'center'})),
      ligne([bouton('WhatsApp', 'whatsapp', 'plein', {taille: 'g', icone: 'fa-brands fa-whatsapp'}, S({fond: '#25D366'})), bouton('Appeler', 'appeler', 'contour', {taille: 'g', icone: 'fa-solid fa-phone'})], {justifier: 'center'})], {aligner: 'center'})], undefined, {ancre: 'contact'}));
  prop('Présentation et contenu', 'Questions fréquentes', 'Accordéon de questions-réponses.',
    sec('FAQ', [col(2, [[badge('FAQ'), titre('Questions fréquentes', 'h2'), texte('<p>Les réponses aux questions de vos clients.</p>')], [el('accordeon', {elements: [{titre: 'Livrez-vous à domicile ?', texte: 'Oui, dans les zones proposées lors de la commande.'}, {titre: 'Comment payer ?', texte: 'Indiquez ici vos moyens de paiement.'}, {titre: 'Peut-on réserver ?', texte: 'Appelez-nous ou écrivez-nous sur WhatsApp.'}], premierOuvert: true})]], {aligner: 'start'})]));

  /* ---------------- PIEDS DE PAGE ---------------- */
  prop('Pied de page', 'Quatre colonnes', 'Présentation, liens, contact et horaires réels.',
    sec('Pied de page', [el('pied_de_page', {colonnes: [{type: 'logo', texte: 'Une cuisine généreuse, préparée chaque jour.'}, {type: 'liens', titre: 'Navigation', texte: 'Accueil|#accueil\nMenu|#menu\nContact|#contact'}, {type: 'contact', titre: 'Contact'}, {type: 'horaires', titre: 'Horaires'}], copyright: '© {{annee}} {{restaurant.nom}}'})], S(), pleine));
  prop('Pied de page', 'Pied centré', 'Logo, réseaux sociaux et mentions centrés.',
    sec('Pied centré', [cont([el('logo', {source: 'restaurant', taille: 48, afficherNom: true}), el('reseaux_sociaux', {style: 'rond', taille: 18}), texte('<p>© {{annee}} {{restaurant.nom}}</p>', S({alignement: 'center', taillePolice: '13px', opacite: 0.7}))], {aligner: 'center', espace: 18})],
      S({pt: '56px', pb: '40px', fond: '#16110e', couleur: '#f6efe6'})));
  prop('Pied de page', 'Pied clair deux colonnes', 'Contact à gauche, horaires à droite, fond clair.',
    sec('Pied clair', [col(2, [[el('logo', {source: 'restaurant', taille: 40, afficherNom: true}), el('contact', {titre: '', telephone: true, adresse: true, whatsapp: true})], [el('horaires', {titre: 'Horaires', surligner: false})]], {aligner: 'start'}),
      el('separateur', {style: 'solid', epaisseur: 1, largeur: 100}), texte('<p>© {{annee}} {{restaurant.nom}} — Tous droits réservés</p>', S({alignement: 'center', taillePolice: '13px'}))], S({pt: '56px', pb: '32px', fond: '#f4efe7'})));

  /* ---------------- BOUTONS ---------------- */
  prop('Commandes et interactions', 'Bouton principal', 'Bouton plein « Commander ».', bouton('Commander', 'commander', 'plein', {icone: 'fa-solid fa-bag-shopping', taille: 'g'}));
  prop('Commandes et interactions', 'Bouton contour', 'Bouton contour « Voir le menu ».', bouton('Voir le menu', 'menu', 'contour'));
  prop('Commandes et interactions', 'Bouton WhatsApp', 'Ouvre la conversation WhatsApp du restaurant.', bouton('WhatsApp', 'whatsapp', 'plein', {icone: 'fa-brands fa-whatsapp'}, S({fond: '#25D366'})));
  prop('Commandes et interactions', 'Bouton appeler', 'Lance l’appel vers le numéro du restaurant.', bouton('Appeler', 'appeler', 'doux', {icone: 'fa-solid fa-phone'}));
  prop('Commandes et interactions', 'Bouton panier', 'Affiche le nombre d’articles et le total.', el('bouton_panier', {texte: 'Mon panier', afficherTotal: true, style: 'plein'}));
  prop('Commandes et interactions', 'Paire de boutons', 'Deux actions côte à côte.', ligne([bouton('Commander', 'commander', 'plein'), bouton('Le menu', 'menu', 'contour')]));

  /* ---------------- ÉLÉMENTS INTERACTIFS ---------------- */
  prop('Commandes et interactions', 'Accordéon', 'Questions-réponses dépliables.', el('accordeon', {elements: [{titre: 'Question 1', texte: 'Réponse 1'}, {titre: 'Question 2', texte: 'Réponse 2'}], premierOuvert: true}));
  prop('Commandes et interactions', 'Onglets', 'Contenus par onglets (sans JavaScript).', el('onglets', {elements: [{titre: 'Midi', texte: 'Formules du midi.'}, {titre: 'Soir', texte: 'Carte du soir.'}, {titre: 'Week-end', texte: 'Spécialités du week-end.'}]}));
  prop('Commandes et interactions', 'Avis clients réels', 'Section d’origine : uniquement les avis réellement publiés.', sec('Avis', [el('natif_avis', {})], S(), pleine));
  prop('Commandes et interactions', 'Résumé du panier', 'Panier en direct avec total et bouton commander.', el('resume_panier', {titre: 'Votre commande'}));
  prop('Commandes et interactions', 'Menu complet TerangaResto', 'Section menu d’origine : recherche, filtres, fiches produit.', sec('Menu complet', [el('natif_menu', {})], S(), pleine));

  /* ================= COMPLÉMENTS (directive : catégories A à H) ================= */
  const forme = (f, couleur, w, h, extra, styles) => el('forme', Object.assign({forme: f, couleur, largeur: w, hauteur: h, opacite: 1, alignement: 'center'}, extra || {}), styles);
  // A. Accueil et Hero
  prop('Accueil et Hero', 'Image à gauche, texte à droite', 'Grande image arrondie à gauche, titre et boutons à droite.',
    sec('Accueil image gauche', [col(2, [[image(I('plat-2.svg'), '1/1', S({rayon: '32px', ombre: 'l'}), {alt: 'Plat signature'})],
      [badge('Fait maison'), titre('Des saveurs qui rassemblent', 'h1', S({taillePolice: '54px'}, {taillePolice: '42px'}, {taillePolice: '34px'})), texte('<p>Composez votre repas, nous le préparons à la commande.</p>', S({taillePolice: '18px'})),
        ligne([bouton('Voir le menu', 'menu', 'plein', {taille: 'g'}), bouton('Appeler', 'appeler', 'contour', {taille: 'g', icone: 'fa-solid fa-phone'})])]], {espace: 56})], S({pt: '96px', pb: '96px', fond: '#f4f8f2'})));
  prop('Accueil et Hero', 'Image pleine largeur', 'Grande image bord à bord, bandeau de titre en dessous.',
    sec('Accueil pleine largeur', [image(I('interieur.svg'), '21/9', S({rayon: '0px'}, {}, {}), {alt: 'Notre salle'}),
      cont([titre('{{restaurant.nom}}', 'h1', S({alignement: 'center', taillePolice: '56px'}, {}, {taillePolice: '36px'})), texte('<p>Bienvenue chez nous.</p>', S({alignement: 'center'})), bouton('Commander', 'menu', 'plein', {alignement: 'center', taille: 'g'})], {aligner: 'center'}, S({pt: '48px', pb: '24px'}))],
      S({pt: '0px', pb: '48px'}), {largeur: 'pleine'}));
  prop('Accueil et Hero', 'Diaporama (slider)', 'Plusieurs diapositives qui défilent, avec flèches et points.',
    sec('Accueil diaporama', [el('diaporama', {slides: [{image: I('ambiance.svg'), surTitre: 'Bienvenue', titre: '{{restaurant.nom}}', texte: 'Une cuisine généreuse, préparée chaque jour.', boutonTexte: 'Voir le menu', boutonAction: 'menu'},
      {image: I('plat-3.svg'), surTitre: 'Spécialité', titre: 'Le plat du chef', texte: 'Décrivez ici votre spécialité.', boutonTexte: 'Commander', boutonAction: 'commander'},
      {image: I('marche.svg'), surTitre: 'Produits frais', titre: 'Du marché à l’assiette', texte: 'Sélectionnés chaque matin.', boutonTexte: 'Nous appeler', boutonAction: 'appeler'}], hauteur: 'grande', auto: true, intervalle: 5000, effet: 'zoom', voile: 0.45, alignement: 'gauche', fleches: true})],
      S({pt: '0px', pb: '0px'}), {largeur: 'pleine'}));
  prop('Accueil et Hero', 'Arrière-plan vidéo', 'Vidéo en fond (lien .mp4 https à indiquer dans la section) avec image de secours.',
    sec('Accueil vidéo', [cont([badge('En direct de nos cuisines'), titre('{{restaurant.nom}}', 'h1', S({couleur: '#ffffff', alignement: 'center', taillePolice: '64px'}, {}, {taillePolice: '38px'})),
      bouton('Découvrir la carte', 'menu', 'plein', {taille: 'g', alignement: 'center'})], {aligner: 'center'})],
      S({pt: '170px', pb: '170px', fondImage: I('ambiance.svg'), fondTaille: 'cover', voile: '#000000', voileOpacite: 0.5}, {}, {pt: '110px', pb: '110px'}), {videoFond: ''}));
  prop('Accueil et Hero', 'Boutons d’action multiples', 'Titre court et quatre actions : menu, commander, appeler, WhatsApp.',
    sec('Accueil actions', [cont([titre('Que voulez-vous faire ?', 'h1', S({alignement: 'center', taillePolice: '48px'}, {}, {taillePolice: '32px'})),
      ligne([bouton('Voir le menu', 'menu', 'plein', {taille: 'g', icone: 'fa-solid fa-utensils'}), bouton('Commander', 'commander', 'doux', {taille: 'g', icone: 'fa-solid fa-bag-shopping'}),
        bouton('Appeler', 'appeler', 'contour', {taille: 'g', icone: 'fa-solid fa-phone'}), bouton('WhatsApp', 'whatsapp', 'contour', {taille: 'g', icone: 'fa-brands fa-whatsapp'})], {justifier: 'center'})], {aligner: 'center', espace: 26})],
      S({pt: '110px', pb: '110px', degrade: 'linear-gradient(180deg,#fff7ec,#ffffff)'})));
  prop('Accueil et Hero', 'Formes animées', 'Titre central entouré de formes colorées qui flottent.',
    sec('Accueil formes', [col(3, [[forme('blob', '#f4a261', 180, 180, {}, S(), ), forme('cercle', '#2a9d8f', 70, 70)],
      [titre('{{restaurant.nom}}', 'h1', S({alignement: 'center', taillePolice: '60px'}, {}, {taillePolice: '38px'}), anim('rebond')), texte('<p>Bonne humeur et bons plats.</p>', S({alignement: 'center'})), bouton('Commander', 'menu', 'plein', {alignement: 'center', taille: 'g'})],
      [forme('etoile', '#e76f51', 120, 120), forme('blob', '#e9c46a', 150, 150, {rotation: 40})]], {aligner: 'center'})], S({pt: '90px', pb: '90px', fond: '#fffaf3'})));
  P.filter(x => x.nom === 'Formes animées').forEach(x => { x.noeud.children[0].children[0].children.forEach(f => { f.anim = {continue: {type: 'flotter', duree: 3600}}; }); x.noeud.children[0].children[2].children.forEach(f => { f.anim = {continue: {type: 'balancement', duree: 4200}}; }); });
  // B. En-têtes et navigation
  const liensDeroulants = [{texte: 'Accueil', cible: '#accueil'}, {texte: 'La carte', cible: '#menu', sous: 'Plats|#menu\nBoissons|#menu\nDesserts|#menu'}, {texte: 'À propos', cible: '#apropos'}, {texte: 'Contact', cible: '#contact'}];
  prop('En-têtes et navigation', 'Menu déroulant', 'Navigation avec sous-menu déroulant (« La carte »).', sec('En-tête déroulant', [el('entete', {variante: 'classique', logoSource: 'restaurant', afficherNom: true, liens: liensDeroulants, boutonTexte: 'Commander', boutonAction: 'menu', panier: true})], S(), pleine));
  prop('En-têtes et navigation', 'Navigation mobile', 'En-tête minimal : logo et menu repliable, idéal sur téléphone.', sec('En-tête minimal', [el('entete', {variante: 'minimal', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Commander', boutonAction: 'menu', panier: true})], S(), pleine));
  prop('En-têtes et navigation', 'Barre d’informations', 'Adresse, téléphone et réseaux au-dessus de la navigation.', sec('En-tête infos', [el('entete', {variante: 'barre', infos: '{{restaurant.adresse}} · {{restaurant.telephone}}', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Commander', boutonAction: 'menu', panier: true})], S(), pleine));
  prop('En-têtes et navigation', 'En-tête flottant arrondi', 'Barre de navigation en pilule, posée sur la page.', sec('En-tête flottant', [el('entete', {variante: 'pilule', logoSource: 'restaurant', afficherNom: true, liens, boutonTexte: 'Commander', boutonAction: 'menu', panier: true})], S({fond: '#f3ede4'}), pleine));
  prop('En-têtes et navigation', 'Navigation horizontale seule', 'Liens centrés, sans logo (sous une bannière par exemple).', sec('Navigation', [el('navigation', {liens, orientation: 'h'}, S({alignement: 'center'}))], S({pt: '18px', pb: '18px', fond: '#ffffff'})));
  // C. Produits
  const gp = (titreS, props, styles) => sec(titreS, [el('grille_produits', Object.assign({titre: titreS, source: 'tous', limite: 8, colonnes: {d: 4, t: 3, m: 2}, modele: 'carte', afficherPrix: true, afficherDescription: true, afficherBouton: true}, props))], styles);
  prop('Produits', 'Liste verticale', 'Produits les uns sous les autres, image et texte côte à côte.', gp('Notre carte', {disposition: 'liste_v', colonnes: {d: 2, t: 2, m: 1}, limite: 10}));
  prop('Produits', 'Liste horizontale', 'Bande de produits qui défile horizontalement.', gp('À découvrir', {disposition: 'liste_h', colonnes: {d: 3, t: 2, m: 1}}));
  prop('Produits', 'Carrousel de produits', 'Cartes qui défilent avec flèches.', gp('Nos incontournables', {disposition: 'carrousel', colonnes: {d: 4, t: 3, m: 2}, apparition: 'glisser'}, S({pt: '72px', pb: '72px', fond: '#faf6f0'})));
  prop('Produits', 'Prix et bouton mis en avant', 'Prix en pastille et bouton « Ajouter » bien visible.', gp('Commandez vite', {prixEnAvant: true, texteBouton: 'Ajouter', effetBouton: 'pulsation', colonnes: {d: 3, t: 2, m: 1}, limite: 6}));
  prop('Produits', 'Par catégorie', 'Les produits d’une catégorie choisie (1re catégorie par défaut).', gp('Nos plats', {source: 'categorie', categorieRang: 1, limite: 8, colonnes: {d: 4, t: 2, m: 2}}));
  prop('Produits', 'Affichage compact', 'Petites vignettes, beaucoup de produits visibles.', gp('Toute la carte', {disposition: 'compact', colonnes: {d: 3, t: 2, m: 1}, limite: 18, afficherDescription: false}));
  prop('Produits', 'Présentation premium', 'Cartes élégantes à cadre doré, typographie à empattements.', gp('La sélection', {modele: 'premium', colonnes: {d: 3, t: 2, m: 1}, limite: 6, effetImage: 'noir_blanc', apparition: 'fondu'}, S({pt: '90px', pb: '90px', fond: '#14110f', couleur: '#f3ead8'})));
  prop('Produits', 'Disposition éditoriale', 'Une grande carte vedette et des cartes plus petites.', gp('À la une', {disposition: 'editorial', colonnes: {d: 4, t: 2, m: 1}, limite: 5, modele: 'image'}));
  // D. Catégories
  prop('Catégories', 'Catégories verticales', 'Liste verticale avec nombre de produits.', sec('Catégories verticales', [el('categories', {titre: 'Le menu', modele: 'verticale', accueilSeulement: false, action: 'filtrer'})], S({pt: '48px', pb: '48px', largeurMax: '720px', ml: 'auto', mr: 'auto'})));
  prop('Catégories', 'Catégories en carrousel', 'Grandes vignettes qui défilent horizontalement.', sec('Catégories carrousel', [el('categories', {titre: 'Envie de…', modele: 'carrousel', accueilSeulement: false, action: 'filtrer'})]));
  prop('Catégories', 'Catégories avec icônes', 'Une icône reconnaissable par catégorie.', sec('Catégories icônes', [el('categories', {titre: '', modele: 'icones', accueilSeulement: false, action: 'filtrer'})], S({pt: '36px', pb: '36px'})));
  // E. Présentation et contenu
  prop('Présentation et contenu', 'Horaires', 'Horaires réels du restaurant, jour en cours surligné.', sec('Horaires', [cont([el('horaires', {titre: 'Nos horaires', surligner: true})], {}, S({largeurMax: '520px', ml: 'auto', mr: 'auto', fond: '#ffffff', rayon: '20px', ombre: 'm', pt: '28px', pb: '28px', pl: '28px', pr: '28px'}))], S({pt: '72px', pb: '72px', fond: '#f6f1ea'})));
  prop('Présentation et contenu', 'Localisation', 'Adresse réelle et bouton d’itinéraire, avec image.', sec('Localisation', [col(2, [[badge('Nous trouver'), el('localisation', {titre: 'Venez nous voir', texteBouton: 'Itinéraire'}), el('livraison', {titre: ''})], [image(I('interieur.svg'), '4/3', S({rayon: '24px'}))]], {espace: 48})], undefined, {ancre: 'contact'}));
  // F. Pied de page
  prop('Pied de page', 'Pied simple', 'Une ligne : copyright et réseaux sociaux.', sec('Pied simple', [ligne([texte('<p>© {{annee}} {{restaurant.nom}}</p>', S({taillePolice: '14px'})), el('reseaux_sociaux', {style: 'simple', taille: 18})], {justifier: 'space-between', aligner: 'center'})], S({pt: '22px', pb: '22px', fond: '#ffffff', bordureLargeur: '1px', bordureCouleur: '#eeeeee'})));
  prop('Pied de page', 'Pied avec grande image', 'Image de fond, appel à commander et coordonnées.', sec('Pied image', [cont([titre('À très vite chez {{restaurant.nom}}', 'h2', S({couleur: '#fff', alignement: 'center'})), bouton('Commander', 'menu', 'plein', {alignement: 'center', taille: 'g'}), el('contact', {titre: '', telephone: true, adresse: true, whatsapp: true}, S({couleur: '#fff'}))], {aligner: 'center', espace: 20})],
    S({pt: '100px', pb: '60px', fondImage: I('ambiance.svg'), fondTaille: 'cover', voile: '#000000', voileOpacite: 0.6})));
  prop('Pied de page', 'Pied navigation', 'Liens de navigation centrés et mentions.', sec('Pied navigation', [cont([el('navigation', {liens, orientation: 'h'}), el('separateur', {style: 'solid', epaisseur: 1, largeur: 40}), texte('<p>© {{annee}} {{restaurant.nom}} · Tous droits réservés</p>', S({alignement: 'center', taillePolice: '13px', opacite: 0.75}))], {aligner: 'center'})], S({pt: '40px', pb: '32px', fond: '#1f2330', couleur: '#e8e8ee'})));
  prop('Pied de page', 'Pied personnalisé (code)', 'Pied de page en HTML/CSS libre, modifiable dans l’éditeur de code.', sec('Pied code', [el('code', {nom: 'Pied de page personnalisé', rendu: 'integre', html: '<footer class="pied">\n  <strong>{{restaurant.nom}}</strong>\n  <span>{{restaurant.adresse}} · {{restaurant.telephone}}</span>\n  <small>© {{annee}} — Fait avec passion</small>\n</footer>', css: '.pied{display:flex;flex-direction:column;align-items:center;gap:6px;padding:48px 20px;background:#111;color:#f5f5f5;text-align:center}\n.pied strong{font-size:22px;letter-spacing:.04em}\n.pied small{opacity:.6}', js: ''})], S({pt: '0px', pb: '0px'}), pleine));
  // G. Commandes et interactions
  prop('Commandes et interactions', 'Retrait et livraison (boutons)', 'Modes de commande réellement proposés par le restaurant, sous forme de boutons.', sec('Modes de commande', [el('livraison', {titre: 'Comment souhaitez-vous commander ?', boutons: true}, S({alignement: 'center'}))], S({pt: '48px', pb: '48px', fond: '#fff8ef'})));
  prop('Commandes et interactions', 'Ajout rapide au panier', 'Un produit réel avec bouton « Ajouter au panier ».', el('produit_vedette', {source: 'meilleures_ventes', surTitre: 'Envie de…', disposition: 'droite', texteBouton: 'Ajouter au panier'}));
  prop('Commandes et interactions', 'Panier latéral', 'Colonne menu + résumé du panier en direct.', sec('Menu et panier', [col(2, [[el('grille_produits', {titre: 'La carte', source: 'tous', limite: 6, colonnes: {d: 2, t: 2, m: 1}, modele: 'horizontal', afficherBouton: true})], [el('resume_panier', {titre: 'Votre commande'})]], {colonnes: {d: 2, t: 1, m: 1}, aligner: 'start'})]));
  // H. Autres éléments (éléments de base prêts à l'emploi)
  prop('Autres éléments', 'Titre et texte', 'Bloc titre + paragraphe.', cont([titre('Votre titre', 'h2'), texte('<p>Votre texte. Double-cliquez dans la page pour écrire directement.</p>')]));
  prop('Autres éléments', 'Image arrondie', 'Image avec coins arrondis et ombre.', image(I('plat-1.svg'), '4/3', S({rayon: '24px', ombre: 'm'})));
  prop('Autres éléments', 'Vidéo', 'Lecteur vidéo (YouTube, Vimeo ou fichier https).', el('video', {url: '', ratio: '16/9'}));
  prop('Autres éléments', 'Icône en pastille', 'Icône colorée dans un cercle.', el('icone', {classe: 'fa-solid fa-utensils', taille: 30, couleur: '#ffffff', fond: 'var(--primary)'}));
  prop('Autres éléments', 'Séparateur décoratif', 'Trait court centré.', el('separateur', {style: 'solid', epaisseur: 3, largeur: 12}));
  prop('Autres éléments', 'Deux colonnes', 'Conteneur à deux colonnes vides.', col(2, [[], []]));
  prop('Autres éléments', 'Trois colonnes', 'Conteneur à trois colonnes vides.', col(3, [[], [], []]));
  prop('Autres éléments', 'Carte avec image', 'Image, titre, texte et lien.', el('carte', {image: I('marche.svg'), titre: 'Titre de la carte', texte: 'Un court texte.', bouton: 'En savoir plus', action: 'menu', disposition: 'haut'}));
  prop('Autres éléments', 'Forme organique', 'Forme décorative colorée.', forme('blob', 'var(--primary)', 200, 200));
  prop('Autres éléments', 'Vague de séparation', 'Vague pleine largeur entre deux sections.', forme('vague', 'var(--primary)', 0, 80));
  prop('Autres éléments', 'Bloc HTML', 'HTML et CSS libres (vérifiés), modifiables dans l’éditeur de code.', el('code', {nom: 'Bloc HTML', rendu: 'integre', html: '<div class="encart">\n  <h3>Bloc personnalisé</h3>\n  <p>Écrivez votre HTML ici.</p>\n</div>', css: '.encart{padding:32px;border-radius:18px;background:#f4efe7;text-align:center}', js: ''}));
  prop('Autres éléments', 'Badge', 'Petite étiquette colorée.', badge('Nouveau'));

  /* ---------------- ANIMATIONS (s'appliquent à l'élément sélectionné) ---------------- */
  const A = [['Apparition douce', {entree: {type: 'fondu', duree: 900}}], ['Glissement vers le haut', {entree: {type: 'glisser_haut', duree: 800, distance: 40}}],
    ['Arrivée depuis la gauche', {entree: {type: 'glisser_droite', duree: 800, distance: 60}}], ['Arrivée depuis la droite', {entree: {type: 'glisser_gauche', duree: 800, distance: 60}}],
    ['Zoom avant', {entree: {type: 'zoom_avant', duree: 700}}], ['Rebond', {entree: {type: 'rebond', duree: 900}}], ['Netteté progressive', {entree: {type: 'flou', duree: 1000}}],
    ['Bascule 3D', {entree: {type: 'basculer', duree: 900}}], ['Soulever au survol', {survol: {type: 'soulever', duree: 250}}], ['Agrandir au survol', {survol: {type: 'agrandir', duree: 300}}],
    ['Ombre au survol', {survol: {type: 'ombre', duree: 300}}], ['Pression au clic', {clic: {type: 'pression', duree: 400}}], ['Onde au clic', {clic: {type: 'onde', duree: 600}}], ['Secousse au clic', {clic: {type: 'secousse', duree: 450}}], ['Flottement continu', {continue: {type: 'flotter', duree: 3200}}], ['Pulsation continue', {continue: {type: 'pulsation', duree: 1800}}]];
  const ANIMS = A.map(([nom, anim], i) => ({id: 'a-' + i, categorie: 'Animations', nom, anim, description: anim.entree ? 'À l’apparition' : anim.survol ? 'Au survol' : anim.clic ? 'Au clic' : 'En continu'}));

  const CATEGORIES = ['Accueil et Hero', 'En-têtes et navigation', 'Produits', 'Catégories', 'Présentation et contenu', 'Pied de page', 'Commandes et interactions', 'Autres éléments'];
  const res = {propositions: P, animations: ANIMS, categories: CATEGORIES};
  if (typeof module !== 'undefined' && module.exports) module.exports = res; else racine.TR_STU_PROPOSITIONS = res;
})(typeof window !== 'undefined' ? window : globalThis);
