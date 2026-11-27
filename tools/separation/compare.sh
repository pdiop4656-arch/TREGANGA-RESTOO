#!/bin/bash
# compare.sh <dossier> : rejoue tous les parcours et compare à l'origine
T=$(dirname "$0"); cd $T
S="storefront storefront-mobile resto custom notfound expired unpublished landing landing-mobile dashboard dashboard-mobile dashboard-page admin fallback fallback-admin navigation"
for s in $S; do node harness.js "$1" $s out/new-$s.json >/dev/null 2>&1; done
python3 -I - <<'PY'
import json
from PIL import Image, ImageChops
import numpy as np
S="storefront storefront-mobile resto custom notfound expired unpublished landing landing-mobile dashboard dashboard-mobile dashboard-page admin fallback fallback-admin navigation".split()
ok=True
for s in S:
    a=json.load(open(f'out/orig-{s}.json'));b=json.load(open(f'out/new-{s}.json'))
    st=[(x['name'],x['view'],x['newErrors']) for x in a['steps']]==[(x['name'],x['view'],x['newErrors']) for x in b['steps']]
    ia=Image.open(f'out/orig-{s}.png').convert('RGB'); ib=Image.open(f'out/new-{s}.png').convert('RGB')
    px=(np.asarray(ImageChops.difference(ia,ib)).sum(axis=2)>30).sum() if ia.size==ib.size else -1
    import re
    norm=lambda e: re.sub(r'\(https?://[^)]*\)','()',e)
    import re
    norm=lambda e: re.sub(r'\(https?://[^)]*\)','()',e)
    ne=[e for e in b['errors'] if norm(e) not in [norm(x) for x in a['errors']]]
    miss=[r['url'] for r in b['requests'] if r.get('missing')]
    good = a['text']==b['text'] and st and px==0 and not ne and not miss and not (b.get('lazy') or {}).get('differe')
    ok&=good
    print(f"{s:18s} {'OK ' if good else 'ECART'} texte={'=' if a['text']==b['text'] else '≠'} etapes={'=' if st else '≠'} pixels={px} nouvelles_erreurs={len(ne)} manquants={len(miss)} differe={(b.get('lazy') or {}).get('differe')} contexte={(b.get('lazy') or {}).get('ctx')} octets {a['bytes']}->{b['bytes']} requetes {len([r for r in a['requests'] if r.get('bytes')])}->{len([r for r in b['requests'] if r.get('bytes')])}")
    if ne: print('   ',ne[:3])
print('TOUT IDENTIQUE' if ok else 'DES ECARTS EXISTENT')
PY
