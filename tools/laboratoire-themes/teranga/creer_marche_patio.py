# Génère les définitions des thèmes « Teranga Marché » et « Teranga Patio » (schéma 2, 7 pages, blocs isolés).
# Usage : python3 creer_marche_patio.py <dossier contenant soleil.json (export de Teranga Soleil)>  ->  marche.json, patio.json
# Même contrat de classes que Soleil / Saveurs / Braise (en-tête, carte, plats, galerie, formulaires) : la couche
# vivante de TerangaResto y branche les vraies données ; chaque thème garde sa propre identité visuelle.
import json, os, sys
IMG = 'https://nkbvzfdnhsyyjrwwtjfc.supabase.co/storage/v1/object/public/theme-medias/import/2026-12/'
SORTIE = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/vivant/defs'
JS = json.load(open(os.path.join(SORTIE, 'soleil.json')))['definition']['pages'][0]['sections'][0]['children'][0]['props']['js']
JS = JS.replace('// Demonstration order basket on Teranga Marché. It does not contact a server.', '// Panier de démonstration (remplacé par le vrai panier TerangaResto sur un site publié).')
JS = JS.replace('// Forms are intentionally demo-only until a restaurant backend is connected.', '// Formulaires : reliés aux réservations et au contact du restaurant sur un site publié.')

PAGES = [('', 'Accueil'), ('menu', 'La carte'), ('specialites', 'Spécialités'), ('histoire', 'Notre histoire'), ('galerie', 'Galerie'), ('reservation', 'Réservation'), ('contact', 'Contact')]

def entete(t, actif):
    nav = ''.join(f'<a class="nav-link {"is-active" if ch == actif else ""}" href="#/{ch}">{nom}</a>' for ch, nom in PAGES)
    return (f'<a class="skip-link" href="#contenu">Aller au contenu</a>{t["bandeau"]}<header class="site-header site-header--{t["v"]}">'
            f'<a class="brand" href="#/"><span class="{t["marque_cls"]} brand-mark">{t["marque"]}</span><span><b>{t["nom"]}</b><small>{t["devise"]}</small></span></a>'
            f'<button class="nav-toggle" aria-label="Ouvrir le menu" aria-expanded="false">☰</button><nav class="site-nav">{nav}</nav>'
            f'<a class="header-cta" href="#/reservation">{t["cta"]} <span>↗</span></a></header>')

def pied(t):
    return (f'<footer class="site-footer site-footer--{t["v"]}"><div class="footer-main"><div><a class="brand footer-brand" href="#/"><span class="{t["marque_cls"]} brand-mark">{t["marque"]}</span>'
            f'<span><b>{t["nom"]}</b><small>LA TERANGA DANS VOTRE ASSIETTE</small></span></a><p>{t["pied"]}</p></div>'
            '<div><h3>Explorer</h3><a href="#/menu">La carte</a><a href="#/specialites">Nos spécialités</a><a href="#/histoire">Notre histoire</a></div>'
            '<div><h3>Nous trouver</h3><p>Dakar, Sénégal<br>Adresse à personnaliser</p><a href="#/contact">Contact &amp; horaires</a><a href="#/reservation">Réservation</a></div></div>'
            f'<div class="footer-bottom"><span>© <span class="year"></span> {t["nom_titre"]}</span><span>Modèle de démonstration · contenus, prix et coordonnées à personnaliser</span></div></footer>')

def carte_plat(t, nom, desc, prix, cat, img):
    return (f'<article class="dish-card dish-card--{t["v"]}" data-category="{cat}"><a class="dish-image" href="#/specialites"><img src="{IMG}{img}.jpg" alt="{nom}" loading="lazy"><span class="dish-category">{cat}</span></a>'
            f'<div class="dish-info"><h3>{nom}</h3><p>{desc}</p><div class="dish-meta"><span class="dish-price">{prix} FCFA</span><a href="#/specialites" aria-label="Découvrir {nom}">Découvrir ↗</a></div></div></article>')

def item_carte(nom, desc, prix, cat, img):
    return (f'<article class="menu-item" data-category="{cat}"><div class="menu-item-image"><img src="{IMG}{img}.jpg" alt="{nom}" loading="lazy"><span>{cat}</span></div>'
            f'<div class="menu-item-body"><div><h3>{nom}</h3><p>{desc}</p></div><div class="menu-item-bottom"><strong>{prix} <small>FCFA</small></strong><a class="text-link" href="#/specialites">Détails ↗</a></div></div></article>')

def mast(t, sur, titre, texte, img):
    return (f'<section class="page-mast page-mast--{t["v"]}"><div class="mast-copy"><span class="eyebrow">{sur}</span><h1>{titre}</h1><p>{texte}</p></div>'
            f'<div class="mast-image"><img src="{IMG}{img}.jpg" alt="Ambiance du restaurant" loading="eager"><span class="mast-stamp">Visuel de démonstration</span></div></section>')

def pages(t):
    P = t['plats']; I = t['imgs']
    slides = ''.join(f'<article class="hero-slide {"is-active" if i == 0 else ""}" data-slide="{i}" style="--slide-image:url(&quot;{IMG}{s[3]}.jpg&quot;)">'
                     f'<div class="slide-back"><img src="{IMG}{s[3]}.jpg" alt="{s[1]}"{"" if i == 0 else " loading=\"lazy\""}></div>'
                     f'<div class="slide-copy"><span class="eyebrow">{s[0]}</span><h1>{s[1]}</h1><p>{s[2]}</p><a class="button button-primary" href="#/menu">Découvrir la carte <span>↗</span></a></div></article>'
                     for i, s in enumerate(t['slides']))
    hero = (f'<section class="hero hero--{t["v"]}" data-slider="" aria-roledescription="carrousel">{slides}{t["hero_deco"]}'
            '<div class="slider-controls"><button class="slider-arrow" data-prev="" aria-label="Diapositive précédente">←</button><div class="slider-dots" aria-label="Choisir une diapositive"></div>'
            f'<button class="slider-arrow" data-next="" aria-label="Diapositive suivante">→</button><span class="slider-count"><b data-slide-current="">01</b> / {len(t["slides"]):02d}</span></div></section>')
    accueil = (hero + t['intro'] +
               f'<section class="section section--{t["v"]}"><div class="section-head"><div><span class="eyebrow">{t["sur_plats"]}</span><h2>{t["titre_plats"]}</h2></div><a class="text-link" href="#/menu">Toute la carte ↗</a></div>'
               f'<div class="dish-grid">{"".join(carte_plat(t, *p) for p in P[:3])}</div></section>' + t['bloc_accueil'] +
               f'<section class="section section--{t["v"]} gallery-teaser"><div class="section-head"><div><span class="eyebrow">EN IMAGES</span><h2>{t["titre_galerie"]}</h2></div><a class="text-link" href="#/galerie">Voir la galerie ↗</a></div>'
               f'<div class="mini-gallery">{"".join(f"<img src=\"{IMG}{i}.jpg\" alt=\"Photo du restaurant\" loading=\"lazy\">" for i in I[:3])}</div></section>')
    cats = sorted(set(p[3] for p in P))
    menu = (mast(t, 'LA CARTE', t['titre_carte'], 'Une sélection de recettes et de propositions à adapter à votre établissement.', I[0]) +
            f'<section class="menu-toolbar menu-toolbar--{t["v"]}"><div><span class="eyebrow">À CHACUN SON ENVIE</span><h2>Explorer les catégories</h2></div><div class="filter-row">'
            '<button class="filter-chip is-active" data-filter="Tous">Tout voir</button>' + ''.join(f'<button class="filter-chip" data-filter="{c}">{c}</button>' for c in cats) +
            '</div><span class="menu-demo-note">Prix d’exemple · à modifier avant publication</span></section>'
            f'<section class="section menu-catalog"><div class="menu-grid">{"".join(item_carte(*p) for p in P)}</div><div class="empty-state" hidden="">Aucun plat dans cette catégorie.</div></section>'
            f'<section class="menu-note menu-note--{t["v"]}"><span class="eyebrow">UN PLAT VOUS TENTE ?</span><p>{t["note_carte"]}</p><a class="button button-primary" href="#/specialites">Voir les spécialités ↗</a></section>')
    specialites = (mast(t, 'NOS SPÉCIALITÉS', t['titre_spec'], t['texte_spec'], I[1]) +
                   f'<section class="section section--{t["v"]}"><div class="dish-grid dish-grid--large">{"".join(carte_plat(t, *p) for p in P[:6])}</div></section>' + t['bloc_spec'])
    histoire = mast(t, 'NOTRE HISTOIRE', t['titre_hist'], t['texte_hist'], I[2]) + t['bloc_hist']
    gal = ''.join(f'<button class="gallery-item" type="button" data-gallery="{IMG}{i}.jpg"><img src="{IMG}{i}.jpg" alt="{c}" loading="lazy"><span>{c}</span></button>' for i, c in t['galerie'])
    galerie = (mast(t, 'GALERIE', t['titre_gal'], 'Quelques images pour sentir l’ambiance avant de venir.', I[3]) +
               f'<section class="section gallery-grid gallery-grid--{t["v"]}">{gal}</section>'
               '<div class="lightbox" hidden=""><button class="lightbox-close" type="button" aria-label="Fermer">✕</button><button class="lightbox-prev" type="button" aria-label="Photo précédente">←</button>'
               '<img src="" alt=""><button class="lightbox-next" type="button" aria-label="Photo suivante">→</button><p class="lightbox-caption"></p></div>')
    heures = ''.join(f'<option>{h}</option>' for h in ['12:00', '12:30', '13:00', '19:30', '20:00', '20:30', '21:00'])
    pers = ''.join(f'<option>{n} personne{"s" if n > 1 else ""}</option>' for n in range(1, 6)) + '<option>6 personnes et plus</option>'
    reservation = (mast(t, 'RÉSERVATION', t['titre_resa'], 'Un formulaire clair, prêt à être relié à votre système de réservation.', I[1]) +
                   f'<section class="reservation-layout reservation-layout--{t["v"]}"><div class="reservation-copy"><span class="eyebrow">{t["sur_resa"]}</span><h2>{t["h2_resa"]}</h2>'
                   '<p>Indiquez vos préférences. L’équipe pourra confirmer votre demande une fois le formulaire connecté.</p>'
                   f'<div class="reservation-facts">{"".join(f"<span>{x}</span>" for x in t["faits_resa"])}</div></div>'
                   '<form class="reservation-form demo-form"><div class="form-grid"><label>Votre nom<input name="name" required="" autocomplete="name" placeholder="Nom et prénom"></label>'
                   '<label>Téléphone<input name="phone" required="" autocomplete="tel" placeholder="Numéro de téléphone"></label><label>Date souhaitée<input type="date" name="date" required=""></label>'
                   f'<label>Heure<select name="time" required=""><option value="">Choisir une heure</option>{heures}</select></label>'
                   f'<label>Nombre de personnes<select name="guests" required=""><option value="">Sélectionner</option>{pers}</select></label>'
                   '<label>Occasion (facultatif)<input name="occasion" placeholder="Déjeuner, anniversaire…"></label><label class="form-wide">Message<textarea name="message" rows="4" placeholder="Précisions utiles pour l’équipe"></textarea></label></div>'
                   '<button class="button button-primary" type="submit">Envoyer une demande <span>↗</span></button><p class="form-note">Formulaire de démonstration : aucune réservation n’est envoyée.</p>'
                   '<p class="form-feedback" role="status" aria-live="polite"></p></form></section>')
    contact = (mast(t, 'CONTACT', t['titre_contact'], 'Retrouvez les informations pratiques et écrivez à l’équipe.', I[2]) +
               f'<section class="contact-layout contact-layout--{t["v"]}"><div class="contact-info"><span class="eyebrow">RESTONS EN CONTACT</span><h2>{t["h2_contact"]}</h2>'
               '<p>Les coordonnées ci-dessous sont des champs d’exemple à remplacer avant publication.</p>'
               '<div class="contact-detail"><b>Adresse</b><span>Dakar, Sénégal · adresse à renseigner</span></div><div class="contact-detail"><b>Téléphone</b><span>Numéro à personnaliser</span></div>'
               '<div class="contact-detail"><b>Horaires indicatifs</b><span>12h00–15h00 · 19h00–23h00</span></div></div>'
               '<form class="contact-form demo-form"><label>Votre nom<input name="name" required="" placeholder="Nom et prénom"></label><label>Votre e-mail<input type="email" name="email" required="" placeholder="adresse@exemple.com"></label>'
               '<label>Votre message<textarea name="message" rows="5" required="" placeholder="Comment pouvons-nous vous aider ?"></textarea></label><button class="button button-primary" type="submit">Envoyer le message ↗</button>'
               '<p class="form-note">Formulaire de démonstration : aucun message n’est transmis.</p><p class="form-feedback" role="status" aria-live="polite"></p></form></section>')
    corps = {'': accueil, 'menu': menu, 'specialites': specialites, 'histoire': histoire, 'galerie': galerie, 'reservation': reservation, 'contact': contact}
    out = []
    for i, (ch, nom) in enumerate(PAGES):
        html = entete(t, ch) + '\n<main id="contenu">' + corps[ch] + '</main>\n' + pied(t)
        out.append({'id': f'pg-{i + 1}', 'nom': nom, 'chemin': ch, 'sections': [{'id': f'se-{i + 1}', 'type': 'section', 'props': {'nom': nom, 'hauteur': 'auto', 'largeur': 'pleine'},
            'styles': {'d': {'pt': '0px', 'pb': '0px'}, 't': {}, 'm': {}}, 'children': [{'id': f'cd-{i + 1}', 'type': 'code', 'styles': {'d': {}, 't': {}, 'm': {}},
            'props': {'nom': f'Page {nom}', 'rendu': 'isole', 'forceIsole': True, 'hauteur': 900, 'html': html, 'css': t['css'], 'js': JS, 'liens': [t['polices']]}}]}]})
    return out

# ------------------------------------------------------------------------------------------------ Teranga Marché
MARCHE_CSS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'marche.css')).read()
PATIO_CSS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'patio.css')).read()
ILL = ['mxuptxgm-0hk82o', 'mxupty01-r7ncg2', 'mxuptymn-rbjqqu', 'mxuptzn5-9t448v', 'mxupu0m4-3aeeb7']   # plats illustrés (couleurs vives)
MER = ['mxupttqz-ibirjq', 'mxuptv73-tyj7wz', 'mxuptw8g-zepgg9', 'mxuptwub-44vnnl']                   # horizons au fil du jour
marche = {'v': 'market', 'nom': 'TERANGA MARCHÉ', 'nom_titre': 'Teranga Marché', 'devise': 'ÉTALS · SAVEURS · PARTAGE', 'marque': 'TM', 'marque_cls': 'brand-stamp', 'cta': 'Réserver',
  'polices': 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=DM+Sans:wght@400;500;700&display=swap',
  'bandeau': '<div class="market-ticker" aria-hidden="true"><span>FRAIS DU JOUR</span><span>✺</span><span>CUISINÉ SUR PLACE</span><span>✺</span><span>À EMPORTER OU SUR PLACE</span><span>✺</span><span>DAKAR</span></div>',
  'pied': 'Les couleurs du marché, la générosité d’ici.',
  'slides': [('Dakar · cuisine de marché', 'Le marché dans votre assiette', 'Produits du jour, recettes généreuses, prix doux.', ILL[0]),
             ('Frais · coloré · généreux', 'Des étals pleins de saveurs', 'Légumes, épices et poissons choisis chaque matin.', ILL[1]),
             ('Sur place ou à emporter', 'Servi chaud, avec le sourire', 'Commandez en ligne, passez récupérer, savourez.', ILL[2])],
  'hero_deco': '<div class="market-sticker" aria-hidden="true"><b>100%</b><span>fait maison</span></div>',
  'intro': '<section class="intro-band intro-band--market"><div class="intro-mark">01 / L’ESPRIT DU MARCHÉ</div><div><h2>Ici, tout commence <i>au marché.</i></h2><p>Une cuisine franche et colorée, préparée avec les produits du jour et servie sans chichis.</p></div><a class="text-link" href="#/histoire">Notre façon de faire ↗</a></section>',
  'sur_plats': 'SUR L’ÉTAL AUJOURD’HUI', 'titre_plats': 'Les incontournables <i>du jour</i>', 'titre_galerie': 'Le marché <i>en couleurs</i>',
  'bloc_accueil': '<section class="market-band"><div class="market-values"><div><b>Frais</b><p>Des produits achetés le matin même, cuisinés le jour même.</p></div><div><b>Généreux</b><p>Des portions qui nourrissent, des prix qui restent doux.</p></div><div><b>Rapide</b><p>Commandez en ligne : votre plat est prêt quand vous arrivez.</p></div></div><a class="button button-primary" href="#/menu">Commander maintenant ↗</a></section>',
  'titre_carte': 'La carte <i>du marché</i>', 'note_carte': 'Chaque jour, la carte suit les arrivages : demandez les plats du jour à l’équipe.',
  'titre_spec': 'Nos <i>spécialités</i>', 'texte_spec': 'Les recettes que nos habitués commandent les yeux fermés.',
  'bloc_spec': '<section class="market-specials"><img src="' + IMG + ILL[3] + '.jpg" alt="Plat coloré" loading="lazy"><div><span class="eyebrow">LE SECRET</span><h2>Des épices pilées <i>à la main.</i></h2><p>Nos sauces mijotent longtemps, nos épices sont pilées chaque matin : c’est tout le goût du marché.</p><a class="button button-primary" href="#/menu">Voir toute la carte ↗</a></div></section>',
  'titre_hist': 'Une histoire <i>de marché</i>', 'texte_hist': 'Tout est parti d’un étal, d’une marmite et de beaucoup de bonne humeur.',
  'bloc_hist': '<section class="story-layout story-layout--market"><div><span class="eyebrow">D’OÙ NOUS VENONS</span><h2>Du marché <i>à la table.</i></h2><p>Notre cuisine est née entre les étals : là où l’on goûte, où l’on discute, où l’on partage. Nous avons gardé cet esprit : des produits frais, des recettes familiales et un accueil qui donne envie de revenir.</p><p>Chaque plat raconte un peu de Dakar : ses couleurs, ses épices et sa générosité.</p></div><img src="' + IMG + ILL[4] + '.jpg" alt="Plat du jour" loading="lazy"></section><section class="market-band"><div class="market-values"><div><b>Produits locaux</b><p>Maraîchers et pêcheurs de la région.</p></div><div><b>Recettes de famille</b><p>Transmises, partagées, jamais figées.</p></div><div><b>Accueil</b><p>La teranga, à chaque visite.</p></div></div></section>',
  'galerie': [(ILL[0], 'Poisson grillé'), (ILL[1], 'Riz rouge'), (ILL[2], 'Couscous parfumé'), (ILL[3], 'Saveurs du jour'), (ILL[4], 'Sauce du marché'), (MER[2], 'Fin de journée')],
  'titre_gal': 'Le marché <i>en images</i>', 'titre_resa': 'Gardez-nous <i>une place</i>', 'sur_resa': 'À VOUS DE CHOISIR', 'h2_resa': 'Une table,<br><i>en deux minutes.</i>', 'faits_resa': ['Midi · Soir', 'Groupes bienvenus', 'Ambiance conviviale'],
  'titre_contact': 'On se <i>parle ?</i>', 'h2_contact': 'Une question ?<br><i>Une commande ?</i>', 'imgs': ILL,
  'plats': [('Poisson braisé du marché', 'Poisson du jour, oignons, citron', '7 500', 'Plats', ILL[0]), ('Riz rouge au poisson', 'Riz tomate, légumes fondants', '4 500', 'Plats', ILL[1]),
            ('Couscous de mil', 'Mil parfumé, sauce arachide', '4 000', 'Plats', ILL[2]), ('Salade du marché', 'Crudités du jour, vinaigrette citron', '3 000', 'Entrées', ILL[3]),
            ('Bissap maison', 'Hibiscus, menthe, sucre de canne', '1 000', 'Boissons', ILL[4]), ('Thiakry', 'Mil, lait caillé, vanille', '1 500', 'Desserts', ILL[2])],
  'css': MARCHE_CSS}
patio = {'v': 'patio', 'nom': 'TERANGA PATIO', 'nom_titre': 'Teranga Patio', 'devise': 'SOUS LES BOUGAINVILLIERS', 'marque': 'TP', 'marque_cls': 'brand-leaf', 'cta': 'Réserver',
  'polices': 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=Jost:wght@400;500;600&display=swap',
  'bandeau': '', 'pied': 'Une table au jardin, le temps qui ralentit.',
  'slides': [('Patio · jardin · terrasse', 'Une table au jardin', 'Déjeuners lents, dîners à la lueur des lanternes.', MER[0]),
             ('L’heure dorée', 'Le soleil se couche, la table s’allume', 'Une cuisine fine et lumineuse, à partager en plein air.', MER[2]),
             ('Au calme', 'Le temps de bien recevoir', 'Un patio fleuri au cœur de la ville.', MER[3])],
  'hero_deco': '<svg class="patio-branch" viewBox="0 0 200 120" aria-hidden="true"><path d="M5 110 C60 70 120 60 195 10" fill="none" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><ellipse cx="45" cy="84" rx="12" ry="5" transform="rotate(-35 45 84)"/><ellipse cx="80" cy="66" rx="12" ry="5" transform="rotate(20 80 66)"/><ellipse cx="115" cy="52" rx="12" ry="5" transform="rotate(-40 115 52)"/><ellipse cx="150" cy="33" rx="12" ry="5" transform="rotate(15 150 33)"/></g></svg>',
  'intro': '<section class="intro-band intro-band--patio"><div class="intro-mark">— L’ESPRIT DU PATIO —</div><div><h2>Prendre le temps, <i>à l’ombre des fleurs.</i></h2><p>Une cuisine délicate, des produits de saison et une terrasse où l’on reste un peu plus longtemps que prévu.</p></div><a class="text-link" href="#/histoire">Découvrir la maison ↗</a></section>',
  'sur_plats': 'DE SAISON', 'titre_plats': 'À partager <i>au jardin</i>', 'titre_galerie': 'Instants <i>au patio</i>',
  'bloc_accueil': '<section class="patio-arches"><div class="patio-arch"><img src="' + IMG + MER[1] + '.jpg" alt="Terrasse en journée" loading="lazy"></div><div><span class="eyebrow">L’ART DE RECEVOIR</span><h2>Déjeuner au soleil, <i>dîner sous les étoiles.</i></h2><p>Tables espacées, lumière douce, service attentionné : le patio est fait pour les rendez-vous qui comptent.</p><a class="button button-primary" href="#/reservation">Réserver une table ↗</a></div></section>',
  'titre_carte': 'La carte <i>de saison</i>', 'note_carte': 'La carte évolue avec les saisons et les arrivages : laissez-vous conseiller par l’équipe.',
  'titre_spec': 'Les <i>signatures</i> de la maison', 'texte_spec': 'Des assiettes pensées pour être partagées, au calme.',
  'bloc_spec': '<section class="patio-specials"><div class="patio-arch"><img src="' + IMG + MER[2] + '.jpg" alt="Coucher de soleil" loading="lazy"></div><div><span class="eyebrow">À L’HEURE DORÉE</span><h2>La cuisine <i>prend son temps.</i></h2><p>Cuissons lentes, herbes du jardin, desserts de saison : chaque assiette est préparée à la minute.</p></div></section>',
  'titre_hist': 'Une maison <i>au jardin</i>', 'texte_hist': 'Un patio fleuri, une cuisine sincère et l’envie de bien recevoir.',
  'bloc_hist': '<section class="story-layout story-layout--patio"><div class="patio-arch"><img src="' + IMG + MER[3] + '.jpg" alt="Le patio au crépuscule" loading="lazy"></div><div><span class="eyebrow">NOTRE MAISON</span><h2>Un jardin <i>au cœur de la ville.</i></h2><p>Nous avons voulu un lieu où l’on se sent invité : une cour ombragée, des bougainvilliers, des lanternes et une cuisine qui célèbre les produits du Sénégal avec finesse.</p><p>Ici, on vient pour bien manger, mais aussi pour ralentir.</p></div></section><section class="patio-values-band"><div class="patio-values"><div><b>Saison</b><p>Une carte qui suit les récoltes.</p></div><div><b>Calme</b><p>Des tables espacées, sous les fleurs.</p></div><div><b>Attention</b><p>Un service qui prend soin de chacun.</p></div></div></section>',
  'galerie': [(MER[0], 'Le matin au patio'), (MER[1], 'Midi en terrasse'), (MER[2], 'L’heure dorée'), (MER[3], 'Le soir aux lanternes'), (ILL[0], 'Assiette du jour'), (ILL[3], 'Fraîcheur de saison')],
  'titre_gal': 'Le patio, <i>au fil du jour</i>', 'titre_resa': 'Votre table <i>au jardin</i>', 'sur_resa': 'RÉSERVATION', 'h2_resa': 'Une table au calme,<br><i>sous les fleurs.</i>', 'faits_resa': ['Terrasse ombragée', 'Midi · Soir', 'Événements privés'],
  'titre_contact': 'Écrivez-<i>nous</i>', 'h2_contact': 'Une question ?<br><i>Un événement ?</i>', 'imgs': MER,
  'plats': [('Carpaccio de thiof', 'Agrumes, huile d’olive, fleur de sel', '8 500', 'Entrées', ILL[0]), ('Gambas au citron vert', 'Riz parfumé, beurre aux herbes', '12 000', 'Plats', ILL[1]),
            ('Agneau confit au yassa', 'Oignons fondants, moutarde douce', '11 000', 'Plats', ILL[2]), ('Velouté de patate douce', 'Gingembre, coco', '5 000', 'Entrées', ILL[3]),
            ('Tarte mangue-passion', 'Pâte sablée, crème légère', '4 500', 'Desserts', ILL[4]), ('Citronnade au gingembre', 'Pressée minute', '2 000', 'Boissons', ILL[3])],
  'css': PATIO_CSS}

for cle, t in (('marche', marche), ('patio', patio)):
    d = {'nom': t['nom_titre'], 'slug': 'teranga-' + cle, 'css': '', 'definition': {'schema': 2, 'tokens': {}, 'pages': pages(t)}}
    json.dump(d, open(os.path.join(SORTIE, cle + '.json'), 'w'), ensure_ascii=False)
    print(cle, len(json.dumps(d)), 'octets')
