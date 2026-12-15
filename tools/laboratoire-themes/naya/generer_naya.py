# Convertit le thème NAYA (fichier HTML autonome) en définition de thème TerangaResto :
# une page « Accueil » contenant un bloc de code en cadre isolé (HTML + CSS + JS d'origine),
# avec un adaptateur qui branche window.TERANGA_RESTO sur les données publiques et le panier du restaurant.
# Le design (HTML/CSS) n'est pas modifié ; seules les mentions « NAYA » deviennent le nom du restaurant.
import json, re, sys, pathlib
src = pathlib.Path(__file__).with_name('naya-source.html').read_text(encoding='utf-8')
css = re.search(r'<style>(.*?)</style>', src, re.S).group(1).strip()
liens = re.findall(r'<link href="(https://fonts\.googleapis\.com/[^"]+)" rel="stylesheet">', src)
corps = re.search(r'<body>(.*?)<script>', src, re.S).group(1).strip()
js = re.search(r'<script>(.*?)</script>\s*</body>', src, re.S).group(1)
corps = corps.replace('NAYA', '{{restaurant.nom}}')

# --- ajustements de compatibilité dans le script d'origine (comportement inchangé hors TerangaResto) ---
def remplacer(a, b):
    global js
    assert js.count(a) == 1, a
    js = js.replace(a, b)
# Données réelles du restaurant dès que TerangaResto est branché (jamais de plats fictifs sur un vrai site).
remplacer("const rawProducts = Array.isArray(runtime.products) && runtime.products.length ? runtime.products : DEMO_PRODUCTS;",
          "const rawProducts = runtime.connecte ? (Array.isArray(runtime.products) ? runtime.products : []) : (Array.isArray(runtime.products) && runtime.products.length ? runtime.products : DEMO_PRODUCTS);")
# Pas de photo d'illustration trompeuse pour un vrai produit sans photo.
remplacer("image:p.image_url ?? p.image ?? p.photo ?? 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85',",
          "image:p.image_url ?? p.image ?? p.photo ?? (runtime.connecte ? '' : 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85'),")
remplacer("""<img class="product-image" loading="lazy" src="${esc(p.image)}" alt="${esc(p.name)}">""",
          """${p.image?`<img class="product-image" loading="lazy" src="${esc(p.image)}" alt="${esc(p.name)}">`:`<div class="product-image" style="display:grid;place-items:center;font-family:var(--serif);font-size:64px;font-style:italic;color:var(--gold)">${esc(p.name.slice(0,1))}</div>`}""")
# Panier : celui de TerangaResto (compteur local indicatif, ouverture du vrai panier).
remplacer("if(runtime.cart?.add){runtime.cart.add(product.original,1);showToast(`${product.name} transmis au panier TerangaResto.`);return}",
          "if(runtime.cart?.add){runtime.cart.add(product.original,1);compteRuntime++;$('#cartCount').textContent=compteRuntime;return}")
remplacer("function openCart(){", "let compteRuntime=0;\n    function openCart(){if(runtime.openCart){runtime.openCart();return}")
# Coordonnées : les vraies, sinon la ligne est masquée (plus de texte « à renseigner » sur un vrai site).
remplacer("function applyRestaurantInfo(){", """function applyRestaurantInfo(){
      if(runtime.connecte){
        ['address','phone','hours'].forEach(k=>{if(!restaurant[k])document.querySelectorAll(`[data-config="${k}"]`).forEach(el=>{(el.closest('.visit-row')||el).style.display='none'})});
        document.querySelectorAll('.visit-note,.drawer-foot small').forEach(el=>el.style.display='none');
        if(restaurant.name)document.querySelectorAll('.brand-mark').forEach(el=>{el.textContent=restaurant.name.trim().charAt(0).toUpperCase()});
      }""")
remplacer("const values={address:restaurant.address || 'Dakar, Sénégal',phone:restaurant.phone || '+221 00 000 00 00',hours:restaurant.hours || 'À renseigner'};",
          "const values=runtime.connecte?{address:restaurant.address,phone:restaurant.phone,hours:restaurant.hours}:{address:restaurant.address || 'Dakar, Sénégal',phone:restaurant.phone || '+221 00 000 00 00',hours:restaurant.hours || 'À renseigner'};")

adaptateur = r"""/* Adaptateur TerangaResto -> contrat window.TERANGA_RESTO du thème NAYA.
   TR_DONNEES : données publiques du restaurant fournies par le moteur ; TR : pont contrôlé vers le vrai panier. */
(function(){
  var d = window.TR_DONNEES; if (!d || !window.TR) return;
  var cats = {}; (d.categories || []).forEach(function(c){ cats[c.cle] = c.libelle; });
  var r = d.restaurant || {};
  window.TERANGA_RESTO = {
    connecte: true,
    restaurant: { name: r.nom || '', address: r.adresse || '', phone: r.telephone || '', hours: '' },
    products: (d.produits || []).filter(function(p){ return p.disponible !== false; }).map(function(p){
      return { id: p.id, name: p.nom, description: p.description || '', price: p.prix, category: cats[p.categorie] || p.categorie || 'Notre carte', image: p.photo || '', available: true };
    }),
    cart: { add: function(p){ window.TR.ajouterAuPanier(p.id); } },
    checkout: { open: function(){ window.TR.commander(); } },
    openCart: function(){ window.TR.ouvrirPanier(); }
  };
  // Liens internes (#menu, #histoire…) : le cadre fait toute la hauteur, c'est la page qui défile.
  document.addEventListener('click', function(e){
    if (typeof window.TR.defiler !== 'function') return; // moteur sans défilement : comportement normal du lien
    var a = e.target.closest && e.target.closest('a[href^="#"]'); if (!a) return;
    var cible = document.getElementById(a.getAttribute('href').slice(1)); if (!cible) return;
    e.preventDefault();
    var y = cible.getBoundingClientRect().top + window.scrollY;
    window.TR.defiler(y);
  });
})();
"""
definition = {"schema": 2, "tokens": {}, "pages": [{"id": "accueil", "nom": "Accueil", "chemin": "", "sections": [
    {"id": "se-naya", "type": "section", "props": {"nom": "NAYA", "largeur": "pleine", "hauteur": "auto"},
     "styles": {"d": {"pt": "0px", "pb": "0px"}, "t": {}, "m": {}},
     "children": [{"id": "cd-naya", "type": "code", "props": {"nom": "Thème NAYA (page complète)", "rendu": "isole",
        "html": corps, "css": css, "js": adaptateur + js, "liens": liens, "hauteur": 3000},
        "styles": {"d": {}, "t": {}, "m": {}}}]}]}]}
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/naya_definition.json')
out.write_text(json.dumps(definition, ensure_ascii=False), encoding='utf-8')
print(out, len(json.dumps(definition)), 'octets ; liens', liens)
