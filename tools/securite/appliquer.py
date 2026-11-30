"""Produit un bloc d'APPLICATION (validé, non annulé) d'une migration : même découpage que le banc de test
(banc_annule.statements), sans exception finale. Usage : python3 -I appliquer.py migration.sql > bloc.sql"""
import sys, os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'banc_annule.py')).read()
ns = {}
exec(compile(src.split('\ndef ', 1)[0] + '\ndef ' + src.split('\ndef ', 1)[1].split('\nif __name__')[0].split("\nmig =")[0], 'banc', 'exec'), ns)
stmts = ns['statements'](open(sys.argv[1], encoding='utf-8').read())
corps = []
for i, s in enumerate(stmts):
    tag = f'$a{i}$'
    assert tag not in s
    corps.append(f'  execute {tag}{s}{tag};')
print('do $application$\nbegin\n' + '\n'.join(corps) + f"\n  raise notice 'APPLIQUE : {len(stmts)} instructions';\nend $application$;")
