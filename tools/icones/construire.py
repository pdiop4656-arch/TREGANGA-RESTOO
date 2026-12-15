"""Construit le sous-ensemble Font Awesome 6.4.0 Free réellement utilisé par TerangaResto (styles solid, regular, brands).
Usage : python3 tools/icones/construire.py <dossier package @fortawesome/fontawesome-free@6.4.0>
Relance obligatoire si une nouvelle icône fa-… est ajoutée au code (le script échoue si une icône utilisée est
inconnue ou n'existe pas dans le style demandé). Icônes prises en compte : celles du code + tools/icones/supplementaires.txt
(bibliothèque d'icônes du Laboratoire). Sorties : assets/css/icones.css, assets/fonts/fa-{solid-900,regular-400,brands-400}-sous-ensemble.woff2"""
import re, sys, os, glob, subprocess, hashlib
PKG = sys.argv[1]
racine = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = ''.join(open(f, encoding='utf-8').read() for f in [os.path.join(racine, 'index.html')] + glob.glob(os.path.join(racine, 'assets/js/*/*.js')) + glob.glob(os.path.join(racine, 'assets/css/*.css')) if not f.endswith('icones.css'))
src = re.sub(r'<!--.*?-->', '', src, flags=re.S)
STYLES = {'solid', 'regular', 'brands'}
dispo = {s: {os.path.splitext(x)[0] for x in os.listdir(os.path.join(PKG, 'svgs', s))} for s in STYLES}
sup = [w for l in open(os.path.join(racine, 'tools/icones/supplementaires.txt'), encoding='utf-8') if not l.startswith('#') for w in l.split()]
utilises = set(re.findall(r'\bfa-([a-z0-9]+(?:-[a-z0-9]+)*)', src)) - STYLES
noms = sorted(utilises | set(sup))
regulieres = set(re.findall(r'\bfa-regular\s+fa-([a-z0-9-]+)', src))
for n in regulieres:
    if n not in dispo['regular']: sys.exit('icône absente du style regular (Free) : fa-' + n)
css = open(os.path.join(PKG, 'css/all.css'), encoding='utf-8').read()
points = {}
for n in noms:
    m = re.search(r'\.fa-' + re.escape(n) + r'::?before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css) or re.search(r'\.fa-' + re.escape(n) + r'\s*\{\s*--fa:\s*"\\([0-9a-f]+)"', css)
    if not m or not any(n in dispo[s] for s in STYLES): sys.exit('icône inconnue dans Font Awesome 6.4.0 Free : fa-' + n)
    points[n] = m.group(1)
groupes = {'solid': [n for n in noms if n in dispo['solid']], 'regular': [n for n in noms if n in dispo['regular']], 'brands': [n for n in noms if n in dispo['brands'] and n not in dispo['solid']]}
fichiers = {'solid': 'fa-solid-900', 'regular': 'fa-regular-400', 'brands': 'fa-brands-400'}
empreintes = {}
for s, liste in groupes.items():
    sortie = os.path.join(racine, 'assets/fonts/%s-sous-ensemble.woff2' % fichiers[s])
    subprocess.run([sys.executable, '-m', 'fontTools.subset', os.path.join(PKG, 'webfonts/%s.ttf' % fichiers[s]),
                    '--unicodes=' + ','.join('U+' + p for p in sorted({points[n] for n in liste})),
                    '--flavor=woff2', '--layout-features=*', '--no-hinting', '--output-file=' + sortie], check=True)
    empreintes[s] = hashlib.sha256(open(sortie, 'rb').read()).hexdigest()[:10]
regles = [
  '/* Font Awesome Free 6.4.0 by @fontawesome - https://fontawesome.com  License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License)\n   Sous-ensemble TerangaResto généré par tools/icones/construire.py : %d icônes (solid %d, regular %d, brands %d) */' % (len(noms), len(groupes['solid']), len(groupes['regular']), len(groupes['brands'])),
  '.fa,.fa-solid,.fas,.fa-regular,.far,.fa-brands,.fab{-moz-osx-font-smoothing:grayscale;-webkit-font-smoothing:antialiased;display:var(--fa-display,inline-block);font-style:normal;font-variant:normal;line-height:1;text-rendering:auto}',
  '.fa-solid,.fas,.fa{font-family:"Font Awesome 6 Free";font-weight:900}',
  '.fa-regular,.far{font-family:"Font Awesome 6 Free";font-weight:400}',
  '.fa-brands,.fab{font-family:"Font Awesome 6 Brands";font-weight:400}',
  ':root,:host{--fa-style-family-classic:"Font Awesome 6 Free";--fa-font-solid:normal 900 1em/1 "Font Awesome 6 Free";--fa-font-regular:normal 400 1em/1 "Font Awesome 6 Free";--fa-style-family-brands:"Font Awesome 6 Brands";--fa-font-brands:normal 400 1em/1 "Font Awesome 6 Brands"}',
  '@font-face{font-family:"Font Awesome 6 Free";font-style:normal;font-weight:900;font-display:block;src:url(/assets/fonts/fa-solid-900-sous-ensemble.woff2?v=%s) format("woff2")}' % empreintes['solid'],
  '@font-face{font-family:"Font Awesome 6 Free";font-style:normal;font-weight:400;font-display:block;src:url(/assets/fonts/fa-regular-400-sous-ensemble.woff2?v=%s) format("woff2")}' % empreintes['regular'],
  '@font-face{font-family:"Font Awesome 6 Brands";font-style:normal;font-weight:400;font-display:block;src:url(/assets/fonts/fa-brands-400-sous-ensemble.woff2?v=%s) format("woff2")}' % empreintes['brands'],
]
def selecteur(n):  # la bibliothèque d'icônes lit ces sélecteurs pour savoir quels styles existent pour chaque icône
    sel = ['.fa-%s:before' % n] + ['.fa-%s.fa-%s:before' % (s, n) for s in ('regular', 'brands') if n in groupes[s]]
    return ','.join(sel)
regles += ['%s{content:"\\%s"}' % (selecteur(n), points[n]) for n in noms]
open(os.path.join(racine, 'assets/css/icones.css'), 'w', encoding='utf-8').write('\n'.join(regles) + '\n')
print(len(noms), 'icônes ; solid', len(groupes['solid']), 'regular', len(groupes['regular']), 'brands', len(groupes['brands']))
for s in fichiers: print(s, os.path.getsize(os.path.join(racine, 'assets/fonts/%s-sous-ensemble.woff2' % fichiers[s])), 'octets')
