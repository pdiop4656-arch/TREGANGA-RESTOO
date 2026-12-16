# Saveurs de Dakar — préparation des images (WebP) puis empaquetage .zip importable dans le Studio.
# Usage : python3 saveurs-de-dakar.empaqueter.py <dossier_photos_source> <dossier_travail>
#   1. convertit les photos en WebP (1200 px pour la bannière, 900 px sinon, qualité 74) ;
#   2. lance saveurs-de-dakar.generer.js (définition, CSS, theme.json, manifeste) ;
#   3. crée saveurs-de-dakar.zip (JSON compressés, images stockées telles quelles).
import os, subprocess, sys, zipfile
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
PHOTOS = {'thieboudienne': '8daa326b-image.png', 'poisson-braise': '3f607833-image.jpg', 'yassa': '7bfc3c67-image.jpg', 'mafe': '5b2070a8-image.jpg',
          'thiere': '31e1d905-image.jpg', 'bissap': '2f1e9514-image.jpg', 'cafe-touba': '6bc1a010-image.jpg', 'thiakry': '6ecea117-image.jpg',
          'accras': '917a2a62-image.jpg', 'beignets': 'ff924cc4-image.jpg', 'viande-sauce': 'f91e31b6-image.jpg', 'mafe-riz': '22640769-image.jpg'}
os.makedirs(os.path.join(out, 'ressources/images'), exist_ok=True)
for nom, f in PHOTOS.items():
    im = Image.open(os.path.join(src, f)).convert('RGB'); w = 1200 if nom == 'thieboudienne' else 900
    im.thumbnail((w, w), Image.LANCZOS); im.save(os.path.join(out, f'ressources/images/{nom}.webp'), 'WEBP', quality=74, method=6)
subprocess.run(['node', os.path.join(os.path.dirname(__file__), 'saveurs-de-dakar.generer.js'), out], check=True)
zp = os.path.join(out, 'saveurs-de-dakar.zip')
with zipfile.ZipFile(zp, 'w') as z:
    for f in ['theme.json', 'definition.json', 'styles/theme.css', 'pages/accueil.json', 'ressources/manifeste.json', 'bibliotheque/ressources.json', 'LISEZMOI.md']:
        z.write(os.path.join(out, f), f, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    for f in sorted(os.listdir(os.path.join(out, 'ressources/images'))):
        z.write(os.path.join(out, 'ressources/images', f), 'ressources/images/' + f, compress_type=zipfile.ZIP_STORED)
print(zp, os.path.getsize(zp) // 1024, 'Ko')
