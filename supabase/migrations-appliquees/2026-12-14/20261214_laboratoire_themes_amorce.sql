-- TerangaResto — Laboratoire de thèmes : THÈMES INITIAUX (APPLIQUÉ EN PRODUCTION le 2026-12-14 par les migrations Supabase laboratoire_themes_1 à 6).
-- À appliquer APRÈS 20261214_laboratoire_themes.sql. Idempotent (aucun doublon si relancé).
--
-- Sept thèmes ORIGINAUX, conçus pour TerangaResto à partir des pratiques relevées dans les analyses
-- publiques de sites de restaurants 2026 (conception mobile d'abord, photos des plats mises en avant,
-- boutons de commande bien visibles et faciles à toucher, menu en ligne lisible, chargement rapide).
-- Aucun nom, logo, texte, image ou mise en page d'un site existant n'est repris : seules des
-- combinaisons de couleurs, de polices libres (Google Fonts, licence OFL) et de dispositions
-- génériques de la vitrine TerangaResto.
--
-- État : « test » (version de test figée, prévisualisable par l'administration uniquement).
-- Aucun n'est publié, aucun n'est disponible au catalogue, aucun n'est visible des gestionnaires.
-- Aucune vente, aucune statistique, aucun restaurant n'est créé ou modifié.
begin;
do $$
declare
  t record; th uuid; v bigint; cat uuid;
begin
  for t in select * from (values
    ('teranga-soleil', 'Teranga Soleil', 'Cuisine africaine',
     'Chaleureux et généreux : terre cuite, ocre et brun profond, grands titres à empattements. Bannière pleine largeur, catégories rondes, cartes produits avec grande photo. Pensé pour les restaurants de cuisine sénégalaise et africaine.',
     '["Bannière pleine largeur avec voile sombre","Titres Fraunces, texte Manrope","Catégories rondes","Cartes produits grande photo","Boutons arrondis en pilule"]',
     '{"tokens":{"primary":"#C1440E","secondary":"#E0A526","dark":"#2B1810","lightBg":"#FBF6EF","cardBg":"#FFFFFF","textMain":"#2B1810","textMuted":"#7A6455","border":"#EADFD2","radiusSm":"8px","radiusMd":"14px","radiusLg":"22px","fontHeading":"Fraunces","fontBody":"Manrope","footerBg":"#2B1810","footerText":"#F6E7D4"},
       "sections":[{"id":"hero"},{"id":"categories"},{"id":"menu"},{"id":"meilleures_ventes","fond":"accent"},{"id":"galerie"},{"id":"avis"},{"id":"infos","fond":"clair"}],
       "header":{"variant":"clair"},"hero":{"variant":"plein","hauteur":"grande","voile":0.35},"categories":{"style":"ronds"},
       "menu":{"disposition":"grille","colonnes":3,"carte":"standard","ratioImage":"4/3"},"boutons":{"forme":"pilule"},
       "footer":{"variant":"sombre"},"animations":{"niveau":"douces"},"espacements":{"sections":"normal"},"ombres":"douces"}',
     '.product-price{font-weight:800}', array['Gastronomique','Recommandé']),
    ('baobab-nuit', 'Baobab Nuit', 'Haut de gamme',
     'Élégance nocturne : fond anthracite, accents dorés, typographie classique très fine. En-tête sombre, cartes produits horizontales, boutons à contour. Pour les tables gastronomiques et les restaurants de soirée.',
     '["En-tête et sections sombres","Accents dorés","Titres Cormorant Garamond","Cartes horizontales","Boutons à contour, angles droits"]',
     '{"tokens":{"primary":"#C9962F","secondary":"#E7D3A1","dark":"#151515","lightBg":"#1C1C1C","cardBg":"#242424","textMain":"#F2EDE4","textMuted":"#B9B1A3","border":"#3A3530","radiusSm":"2px","radiusMd":"4px","radiusLg":"6px","fontHeading":"Cormorant Garamond","fontBody":"Work Sans","headerBg":"#151515","headerText":"#F2EDE4","footerBg":"#0F0F0F","footerText":"#E7D3A1"},
       "sections":[{"id":"hero"},{"id":"galerie","fond":"sombre"},{"id":"categories"},{"id":"menu"},{"id":"meilleures_ventes"},{"id":"avis","fond":"sombre"},{"id":"infos"}],
       "header":{"variant":"sombre","logoPosition":"centre"},"hero":{"variant":"centre","hauteur":"grande","voile":0.55,"alignement":"centre"},"categories":{"style":"pilules"},
       "menu":{"disposition":"grille","carte":"horizontale"},"boutons":{"forme":"carre","style":"contour"},
       "footer":{"variant":"sombre"},"animations":{"niveau":"douces"},"espacements":{"sections":"large"},"ombres":"aucune"}',
     '.section-title h2{letter-spacing:.04em}.hero-content h2{font-weight:500}', array['Premium','Exclusif']),
    ('ker-cafe', 'Kër Café', 'Café',
     'Doux et lumineux : crème, vert sauge et bois clair. Catégories en cartes illustrées, photos carrées, coins arrondis. Pour cafés, salons de thé, pâtisseries et brunchs.',
     '["Fond crème","Titres Lora, texte Nunito","Catégories en cartes","Photos carrées","Coins arrondis"]',
     '{"tokens":{"primary":"#5B7F5E","secondary":"#C8A27A","dark":"#2F3A2F","lightBg":"#F7F1E8","cardBg":"#FFFDF9","textMain":"#2F3A2F","textMuted":"#6F756B","border":"#E6DCCB","radiusSm":"10px","radiusMd":"18px","radiusLg":"28px","fontHeading":"Lora","fontBody":"Nunito"},
       "sections":[{"id":"hero"},{"id":"categories"},{"id":"meilleures_ventes"},{"id":"menu"},{"id":"galerie"},{"id":"infos","fond":"carte"},{"id":"avis"}],
       "header":{"variant":"clair"},"hero":{"variant":"split","hauteur":"moyenne"},"categories":{"style":"cartes"},
       "menu":{"disposition":"grille","colonnes":3,"carte":"standard","ratioImage":"1/1"},"boutons":{"forme":"arrondi"},
       "footer":{"variant":"clair"},"animations":{"niveau":"douces"},"espacements":{"sections":"normal"},"ombres":"douces"}',
     '', array['Nouveau','Tendance']),
    ('express-dakar', 'Express Dakar', 'Fast-food',
     'Énergique et rapide : rouge vif et jaune, titres condensés en capitales, bannière compacte et menu tout de suite visible. Cartes compactes sur quatre colonnes, animations marquées. Pour fast-foods, burgers, dibiteries et livraisons rapides.',
     '["Bannière compacte : le menu apparaît tout de suite","Titres Bebas Neue, texte Poppins","Catégories en pilules","Cartes compactes, 4 colonnes","Animations marquées"]',
     '{"tokens":{"primary":"#D62828","secondary":"#FCBF49","dark":"#1D1D1D","lightBg":"#FFF8EC","cardBg":"#FFFFFF","textMain":"#1D1D1D","textMuted":"#5E5E5E","border":"#F1E2C8","radiusSm":"8px","radiusMd":"12px","radiusLg":"18px","fontHeading":"Bebas Neue","fontBody":"Poppins","headerBg":"#D62828","headerText":"#FFFFFF","footerBg":"#1D1D1D","footerText":"#FCBF49"},
       "sections":[{"id":"hero"},{"id":"categories"},{"id":"meilleures_ventes","fond":"accent"},{"id":"menu"},{"id":"infos"},{"id":"avis"},{"id":"galerie","visible":false}],
       "header":{"variant":"couleur"},"hero":{"variant":"compact","voile":0.4},"categories":{"style":"pilules"},
       "menu":{"disposition":"grille","colonnes":4,"carte":"compacte"},"boutons":{"forme":"pilule"},
       "footer":{"variant":"sombre"},"animations":{"niveau":"marquees"},"espacements":{"sections":"compact"},"ombres":"marquees"}',
     '.section-title h2{text-transform:uppercase;letter-spacing:.03em}', array['Populaire']),
    ('atelier-minimal', 'Atelier Minimal', 'Minimaliste',
     'Épuré et rapide : noir et blanc, une seule police, aucune ombre, menu présenté en liste. Met la photo des plats au premier plan sans décor superflu.',
     '["Noir et blanc","Une seule police (Inter)","Aucune ombre","Menu en liste","Angles presque droits"]',
     '{"tokens":{"primary":"#111111","secondary":"#8A8A8A","dark":"#111111","lightBg":"#FFFFFF","cardBg":"#FFFFFF","textMain":"#111111","textMuted":"#6B6B6B","border":"#E5E5E5","radiusSm":"2px","radiusMd":"4px","radiusLg":"6px","fontHeading":"Inter","fontBody":"Inter"},
       "sections":[{"id":"hero"},{"id":"categories"},{"id":"menu"},{"id":"infos"},{"id":"meilleures_ventes"},{"id":"avis"},{"id":"galerie"}],
       "header":{"variant":"clair"},"hero":{"variant":"plein","hauteur":"petite","voile":0.25},"categories":{"style":"pilules"},
       "menu":{"disposition":"liste","carte":"horizontale"},"boutons":{"forme":"carre"},
       "footer":{"variant":"clair"},"animations":{"niveau":"aucune"},"espacements":{"sections":"normal"},"ombres":"aucune"}',
     '.product-card{border-color:#E5E5E5}', array['Gratuit']),
    ('corniche-moderne', 'Corniche Moderne', 'Moderne',
     'Lumineux et contemporain : bleu océan et sable, titres géométriques, bannière partagée photo/texte et en-tête translucide. Pour restaurants de bord de mer, hôtels-restaurants et lieux branchés.',
     '["Bannière partagée photo / texte","Titres Space Grotesk, texte Outfit","En-tête translucide","Catégories en cartes","Photos 16/10"]',
     '{"tokens":{"primary":"#0E5E6F","secondary":"#E9C46A","dark":"#0B2A33","lightBg":"#F4F8F9","cardBg":"#FFFFFF","textMain":"#0B2A33","textMuted":"#557079","border":"#DCE7EA","radiusSm":"10px","radiusMd":"16px","radiusLg":"24px","fontHeading":"Space Grotesk","fontBody":"Outfit","footerBg":"#0B2A33","footerText":"#E9F1F3"},
       "sections":[{"id":"hero"},{"id":"meilleures_ventes"},{"id":"categories"},{"id":"menu"},{"id":"galerie"},{"id":"avis","fond":"accent"},{"id":"infos"}],
       "header":{"variant":"transparent"},"hero":{"variant":"split","hauteur":"moyenne"},"categories":{"style":"cartes"},
       "menu":{"disposition":"grille","colonnes":3,"carte":"standard","ratioImage":"16/10"},"boutons":{"forme":"arrondi"},
       "footer":{"variant":"sombre"},"animations":{"niveau":"douces"},"espacements":{"sections":"normal"},"ombres":"douces"}',
     '', array['Tendance','Nouveau']),
    ('saveurs-du-fleuve', 'Saveurs du Fleuve', 'Gastronomie',
     'Raffiné et naturel : vert profond, crème et cuivre, titres à fort contraste centrés, sections alternées. Pour cuisine de terroir, poissons et grillades, tables familiales soignées.',
     '["Titres DM Serif Display, texte Manrope","Bannière centrée","Sections alternées","Photos 4/3","Boutons arrondis"]',
     '{"tokens":{"primary":"#1F4D3A","secondary":"#B87333","dark":"#14261E","lightBg":"#F6F3EC","cardBg":"#FFFFFF","textMain":"#14261E","textMuted":"#5F6B63","border":"#E2DDD0","radiusSm":"8px","radiusMd":"12px","radiusLg":"20px","fontHeading":"DM Serif Display","fontBody":"Manrope","footerBg":"#14261E","footerText":"#EFE8D8"},
       "sections":[{"id":"hero"},{"id":"galerie"},{"id":"categories","fond":"carte"},{"id":"menu"},{"id":"meilleures_ventes","fond":"accent"},{"id":"avis"},{"id":"infos","fond":"carte"}],
       "header":{"variant":"clair"},"hero":{"variant":"centre","hauteur":"grande","voile":0.45,"alignement":"centre"},"categories":{"style":"ronds"},
       "menu":{"disposition":"grille","colonnes":3,"carte":"standard","ratioImage":"4/3"},"boutons":{"forme":"arrondi"},
       "footer":{"variant":"sombre"},"animations":{"niveau":"douces"},"espacements":{"sections":"large"},"ombres":"douces"}',
     '', array['Gastronomique','Édition spéciale'])
  ) as x(slug, nom, categorie, description, caracs, definition, css, etiquettes)
  loop
    if exists (select 1 from public.tr_themes where slug = t.slug) then continue; end if;
    perform public.tr__theme_valider(t.definition::jsonb, t.css);
    select id into cat from public.tr_theme_categories where nom = t.categorie;
    insert into public.tr_themes (slug, nom, categorie_id, description, caracteristiques, statut)
    values (t.slug, t.nom, cat, t.description, t.caracs::jsonb, 'test') returning id into th;
    insert into public.tr_theme_commerce (theme_id) values (th);   -- non disponible, gratuit par défaut, à régler par l'administration
    insert into public.tr_theme_versions (theme_id, numero, etat, definition, css, empreinte, note, figee_le)
    values (th, 1, 'test', t.definition::jsonb, t.css, public.tr__theme_empreinte(t.definition::jsonb, t.css), 'Thème initial TerangaResto', now())
    returning id into v;
    update public.tr_themes set version_test_id = v where id = th;
    insert into public.tr_theme_revisions (theme_id, version_id, definition, css, empreinte, action, auteur_email)
    values (th, v, t.definition::jsonb, t.css, public.tr__theme_empreinte(t.definition::jsonb, t.css), 'theme_initial', 'systeme');
    insert into public.tr_theme_etiquettes_liens (theme_id, etiquette_id)
      select th, e.id from public.tr_theme_etiquettes e where e.nom = any(t.etiquettes) on conflict do nothing;
    perform public.tr_journaliser('theme', 'theme_initial:' || t.slug, null, jsonb_build_object('id', th, 'statut', 'test'));
  end loop;
end $$;
commit;
