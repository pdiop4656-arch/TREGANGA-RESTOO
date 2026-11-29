#!/bin/bash
# compare.sh <dossier> [parcours...] : rejoue les parcours et compare à la version d'origine
T=$(dirname "$0"); cd "$T"; DIR="$1"; shift
DEFAUT="login-accueil login-accueil-mobile storefront storefront-mobile resto custom notfound expired unpublished landing landing-mobile dashboard dashboard-mobile dashboard-page admin fallback fallback-admin navigation demo-vitrine demo-vitrine-mobile demo-gestionnaire demo-gestionnaire-mobile demo-admin"
LISTE="${*:-$DEFAUT}"
for s in $LISTE; do node harness.js "$DIR" $s out/new-$s.json >/dev/null 2>&1; done
LISTE="$LISTE" python3 - <<'PY'
import json, os, re
from PIL import Image, ImageChops
import numpy as np
ok=True
norm=lambda e: re.sub(r'\(https?://[^)]*\)','()',e)
for s in os.environ['LISTE'].split():
    a=json.load(open(f'out/orig-{s}.json')); b=json.load(open(f'out/new-{s}.json'))
    st=[(x['name'],x['view'],x['newErrors']) for x in a['steps']]==[(x['name'],x['view'],x['newErrors']) for x in b['steps']]
    ia=Image.open(f'out/orig-{s}.png').convert('RGB'); ib=Image.open(f'out/new-{s}.png').convert('RGB')
    px=(np.asarray(ImageChops.difference(ia,ib)).sum(axis=2)>30).sum() if ia.size==ib.size else -1
    ne=[e for e in b['errors'] if norm(e) not in [norm(x) for x in a['errors']]]
    miss=[r['url'] for r in b['requests'] if r.get('missing')]
    differe=(b.get('lazy') or {}).get('differe') or []
    good=a['text']==b['text'] and st and px==0 and not ne and not miss
    ok&=good
    print(f"{s:24s} {'OK ' if good else 'ECART'} texte={'=' if a['text']==b['text'] else '≠'} etapes={'=' if st else '≠'} pixels={px} nouvelles_erreurs={len(ne)} manquants={len(miss)} supabase={b.get('supabaseRequests')} demo={b.get('demo')} differe={[d['niveau']+':'+d['raison'] for d in differe]} contexte={(b.get('lazy') or {}).get('ctx')} octets {a['bytes']}->{b['bytes']}")
    if ne: print('    ',ne[:2])
    if miss: print('    manquants:',miss[:3])
print('TOUT IDENTIQUE' if ok else 'DES ECARTS EXISTENT')
PY
