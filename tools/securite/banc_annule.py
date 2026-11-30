"""Construit un bloc DO qui applique une migration puis exécute des tests, et se termine TOUJOURS par
une exception : PostgreSQL annule alors toute la transaction (DDL et données). Rien ne persiste.
Usage : python3 banc_annule.py migration.sql tests.plpgsql > bloc.sql"""
import re, sys

def statements(sql):
    out, cur, i, tag = [], [], 0, None
    while i < len(sql):
        if tag is None and sql.startswith('--', i):
            j = sql.find('\n', i); j = len(sql) if j < 0 else j
            i = j; continue
        m = re.match(r'\$[A-Za-z_]*\$', sql[i:])
        if m:
            t = m.group(0)
            if tag is None: tag = t
            elif t == tag: tag = None
            cur.append(t); i += len(t); continue
        c = sql[i]
        if c == "'" and tag is None:
            j = i + 1
            while True:
                j = sql.index("'", j)
                if sql.startswith("''", j): j += 2; continue
                break
            cur.append(sql[i:j+1]); i = j + 1; continue
        if c == ';' and tag is None:
            s = ''.join(cur).strip()
            if s and s.lower() not in ('begin', 'commit'): out.append(s)
            cur = []
        else:
            cur.append(c)
        i += 1
    s = ''.join(cur).strip()
    if s and s.lower() not in ('begin', 'commit'): out.append(s)
    return out

mig = open(sys.argv[1]).read()
tests = open(sys.argv[2]).read()
parts = []
for n, s in enumerate(statements(mig)):
    q = f'$m{n}$'
    assert q not in s
    parts.append(f'  execute {q}{s}{q};')
print('do $banc$\ndeclare res text := \'\'; n int; ok boolean; v jsonb; pay record; a record; c record; u_new uuid; u_auth uuid; s_auth uuid; adm record; res_tmp text; id_tmp uuid; ids uuid[]; u_new_ids uuid[]; j jsonb; k int;\nbegin\n'
      + '\n'.join(parts) + "\n  res := res || 'MIGRATION APPLIQUEE (' || " + str(len(parts)) + " || ' instructions) | ';\n"
      + tests + "\n  raise exception 'RESULTATS (transaction annulee) : %', res;\nend $banc$;")
