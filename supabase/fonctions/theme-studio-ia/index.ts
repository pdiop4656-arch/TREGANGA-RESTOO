// TerangaResto — assistance IA du Studio de thèmes (administrateurs de la plateforme uniquement).
// 1. Vérifie l'administrateur et le quota via tr_admin_theme_ia_autoriser, appelée AVEC le jeton de
//    l'utilisateur (aucune clé de service utilisée) : un compte non administrateur est refusé par la base.
// 2. Appelle le modèle (Groq, secrets déjà configurés) et renvoie une PROPOSITION JSON.
//    Rien n'est inséré : le Studio la nettoie, la prévisualise et l'administrateur décide.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const URL_SB = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const GROQ_API_KEY = Deno.env.get('GROQ_API_KEY') ?? '';
const GROQ_MODEL = Deno.env.get('GROQ_MODEL') ?? 'openai/gpt-oss-120b';
const TYPES = new Set(['section', 'page', 'palette', 'animation', 'ameliorer', 'mobile', 'variante', 'idees']);

const rep = (corps: unknown, statut = 200) => new Response(JSON.stringify(corps), { status: statut, headers: { ...cors, 'Content-Type': 'application/json' } });

const SCHEMA = `Tu produis des éléments pour le constructeur de sites de restaurants TerangaResto (Sénégal, français).
Un élément = {"id":"x1","type":"<type>","props":{...},"styles":{"d":{...},"t":{...},"m":{...}},"anim":{...},"children":[...]}.
Types de structure : section (props: nom, largeur "boite"|"pleine", hauteur "auto"|"ecran"|"moitie"), conteneur (props: direction "row"|"column", aligner, justifier, espace, envelopper), colonnes (props: colonnes {"d":2,"t":2,"m":1}, espace) dont les enfants sont des conteneur.
Éléments : titre (texte, balise h1|h2|h3|p), texte (html simple <p><strong><em><a><ul><li>), image (src https, alt, ajustement cover, ratio "4/3"|"16/9"|"1/1"), bouton (texte, action lien|ancre|menu|panier|commander|appeler|whatsapp, cible, style plein|contour|texte|doux, taille p|m|g, icone "fa-solid fa-…", alignement flex-start|center|flex-end), icone (classe, taille, couleur), separateur, espace (hauteur), liste (elements:[{icone,texte}]), carte (image, icone, titre, texte, bouton, action, disposition haut|gauche|fond), badge (texte), barre_annonce (texte), entete, navigation (liens:[{texte,cible}]), contact, horaires, localisation, reseaux_sociaux, livraison, pied_de_page, grille_produits (titre, source tous|categorie|nouveautes|meilleures_ventes|disponibles, limite, colonnes {"d":4,"t":3,"m":2}, modele carte|horizontal|image|minimal), liste_produits, produit_vedette, categories (modele pastilles|cartes|ronds), bouton_panier, bouton_commander, natif_menu, natif_avis.
Styles (par écran d/t/m) : mt mb ml mr pt pb pl pr (ex "48px"), largeur, largeurMax, hauteurMin, fond (#hex ou rgba), degrade ("linear-gradient(...)"), fondImage (https), voile (#hex, sections), voileOpacite (0-1), couleur, police (Playfair Display, Fraunces, Lora, Manrope, Poppins, Inter, Montserrat, Plus Jakarta Sans), taillePolice, graisse, alignement left|center|right, rayon, ombre s|m|l|xl.
Animations : anim.entree {type fondu|glisser_haut|glisser_gauche|glisser_droite|zoom_avant|rebond|flou, duree ms, delai ms}, anim.survol {type soulever|agrandir|ombre}, anim.continue {type flotter|pulsation}.
Règles : n'invente AUCUN produit, prix, avis, témoignage ni chiffre : pour les produits utilise grille_produits/produit_vedette (données réelles), pour les avis natif_avis. Pas de script, pas d'URL non https. Utilise {{restaurant.nom}} pour le nom. Images : laisse src vide plutôt qu'inventer une adresse.`;

const CONSIGNES: Record<string, string> = {
  section: 'Génère UNE section complète. Réponds {"sections":[<section>],"explication":"…"}.',
  page: 'Génère une page complète de 4 à 7 sections (entete, bannière, contenus, produits, infos, pied_de_page). Réponds {"sections":[...],"explication":"…"}.',
  palette: 'Propose une palette et deux polices. Réponds {"tokens":{"primary":"#…","primaryHover":"#…","secondary":"#…","dark":"#…","lightBg":"#…","cardBg":"#…","textMain":"#…","textMuted":"#…","border":"#…","fontHeading":"…","fontBody":"…"},"explication":"…"} (couleurs #rrggbb, contraste lisible).',
  animation: 'Propose des animations pour l\'élément fourni (ou génériques). Réponds {"anim":{...},"keyframes":"@keyframes … (optionnel)","explication":"…"}.',
  ameliorer: 'Améliore l\'élément fourni (hiérarchie, espacements, lisibilité, élégance) sans changer son sens. Réponds {"sections":[<élément amélioré, même type racine>],"explication":"…"}.',
  mobile: 'Adapte l\'élément fourni au téléphone en remplissant les styles "m" (et "t"), colonnes m, tailles de texte, marges. Réponds {"sections":[<élément>],"explication":"…"}.',
  variante: 'Crée une variante visuellement différente de l\'élément fourni (même contenu). Réponds {"sections":[<élément>],"explication":"…"}.',
  idees: 'Propose 5 à 8 idées concrètes de mise en page. Réponds {"idees":["…"],"explication":"…"}.',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return rep({ ok: false, erreur: 'Méthode non autorisée.' }, 405);
  const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jeton) return rep({ ok: false, erreur: 'Connexion requise.' }, 401);
  let corps: any;
  try { corps = await req.json(); } catch { return rep({ ok: false, erreur: 'Requête invalide.' }, 400); }
  const type = String(corps?.type ?? ''), demande = String(corps?.demande ?? '').slice(0, 1500);
  if (!TYPES.has(type)) return rep({ ok: false, erreur: 'Type de demande inconnu.' }, 400);
  if (!GROQ_API_KEY) return rep({ ok: false, erreur: 'Service IA non configuré sur le serveur.' }, 503);

  const sb = createClient(URL_SB, ANON, { global: { headers: { Authorization: `Bearer ${jeton}` } }, auth: { persistSession: false } });
  const { data: autorisation, error } = await sb.rpc('tr_admin_theme_ia_autoriser', { p_type: type, p_demande: demande });
  if (error) return rep({ ok: false, erreur: error.message || 'Accès refusé.' }, 403);

  const ctx = corps?.contexte ?? {};
  const selection = ctx.selection ? JSON.stringify(ctx.selection).slice(0, 12000) : '';
  const messages = [
    { role: 'system', content: SCHEMA },
    { role: 'system', content: CONSIGNES[type] + ' Réponds UNIQUEMENT en JSON valide.' },
    { role: 'user', content: `Demande : ${demande || '(aucune précision)'}\nCouleurs actuelles du thème : ${JSON.stringify(ctx.tokens ?? {}).slice(0, 1500)}${selection ? `\nÉlément sélectionné : ${selection}` : ''}` },
  ];
  let texte = '';
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({ model: GROQ_MODEL, temperature: 0.6, max_completion_tokens: 6000, reasoning_effort: 'low', include_reasoning: false, response_format: { type: 'json_object' }, messages }),
      signal: AbortSignal.timeout(55000),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) return rep({ ok: false, erreur: `Le modèle n'a pas répondu (${r.status}).` }, 502);
    texte = j?.choices?.[0]?.message?.content ?? '';
  } catch (e) {
    return rep({ ok: false, erreur: 'Service IA injoignable : ' + String((e as Error)?.message ?? e).slice(0, 120) }, 502);
  }
  let resultat: any;
  try { resultat = JSON.parse(texte); } catch { return rep({ ok: false, erreur: 'Réponse du modèle illisible : réessayez.' }, 502); }
  if (!resultat || typeof resultat !== 'object') return rep({ ok: false, erreur: 'Réponse vide.' }, 502);
  // Filtrage défensif (le Studio refiltre et le serveur revalide à l'enregistrement).
  const brut = JSON.stringify(resultat);
  if (/<\s*script|javascript:|\son[a-z]+\s*=/i.test(brut)) return rep({ ok: false, erreur: 'Proposition refusée (contenu non autorisé).' }, 422);
  return rep({ ok: true, resultat, restant: autorisation?.restant ?? null });
});
