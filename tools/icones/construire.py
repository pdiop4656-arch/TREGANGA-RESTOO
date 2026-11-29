"""Construit le sous-ensemble Font Awesome 6.4.0 (Free, solid) réellement utilisé par TerangaResto.
Usage : python3 tools/icones/construire.py <dossier package @fortawesome/fontawesome-free@6.4.0>
Relance obligatoire si une nouvelle icône fa-… est ajoutée au code (le script échoue si une icône
utilisée est inconnue). Sorties : assets/css/icones.css, assets/fonts/fa-solid-900-sous-ensemble.woff2"""
import re, sys, os, glob, subprocess, hashlib
PKG = sys.argv[1]
racine = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = ''.join(open(f, encoding='utf-8').read() for f in [os.path.join(racine, 'index.html')] + glob.glob(os.path.join(racine, 'assets/js/*/*.js')) + glob.glob(os.path.join(racine, 'assets/css/*.css')) if not f.endswith('icones.css'))
src = re.sub(r'<!--.*?-->', '', src, flags=re.S)
noms = sorted(set(re.findall(r'\bfa-([a-z0-9]+(?:-[a-z0-9]+)*)', src)) - {'solid', 'regular', 'brands'})
if re.search(r'\bfa-(regular|brands)\b', src): sys.exit('fa-regular / fa-brands utilisés : étendre le script')
css = open(os.path.join(PKG, 'css/all.css'), encoding='utf-8').read()
points = {}
for n in noms:
    m = re.search(r'\.fa-' + re.escape(n) + r'::?before\s*\{\s*content:\s*"\\([0-9a-f]+)"', css)
    if not m:
        m2 = re.search(r'\.fa-' + re.escape(n) + r'\s*\{\s*--fa:\s*"\\([0-9a-f]+)"', css)
        if not m2: sys.exit('icône inconnue dans Font Awesome 6.4.0 : fa-' + n)
        m = m2
    points[n] = m.group(1)
sortie_police = os.path.join(racine, 'assets/fonts/fa-solid-900-sous-ensemble.woff2')
os.makedirs(os.path.dirname(sortie_police), exist_ok=True)
subprocess.run([sys.executable, '-m', 'fontTools.subset', os.path.join(PKG, 'webfonts/fa-solid-900.woff2'),
                '--unicodes=' + ','.join('U+' + p for p in sorted(set(points.values()))),
                '--flavor=woff2', '--layout-features=*', '--no-hinting', '--output-file=' + sortie_police], check=True)
# Règles de base reprises de all.css 6.4.0 (comportement identique), limitées au style « solid ».
empreinte = hashlib.sha256(open(sortie_police,'rb').read()).hexdigest()[:10]
regles = [
  '/* Font Awesome Free 6.4.0 by @fontawesome - https://fontawesome.com  License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT License)\n   Sous-ensemble TerangaResto généré par tools/icones/construire.py : ' + ', '.join(noms) + ' */',
  '.fa,.fa-solid,.fas{-moz-osx-font-smoothing:grayscale;-webkit-font-smoothing:antialiased;display:var(--fa-display,inline-block);font-style:normal;font-variant:normal;line-height:1;text-rendering:auto}',
  '.fa-solid,.fas,.fa{font-family:"Font Awesome 6 Free";font-weight:900}',
  ':root,:host{--fa-style-family-classic:"Font Awesome 6 Free";--fa-font-solid:normal 900 1em/1 "Font Awesome 6 Free"}',
  '@font-face{font-family:"Font Awesome 6 Free";font-style:normal;font-weight:900;font-display:block;src:url(/assets/fonts/fa-solid-900-sous-ensemble.woff2?v=' + empreinte + ') format("woff2")}',
]
regles += ['.fa-%s:before{content:"\\%s"}' % (n, points[n]) for n in noms]
open(os.path.join(racine, 'assets/css/icones.css'), 'w', encoding='utf-8').write('\n'.join(regles) + '\n')
print(len(noms), 'icônes :', ', '.join(noms)); print('police', os.path.getsize(sortie_police), 'octets')
