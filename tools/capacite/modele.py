"""Modèle de capacité TerangaResto (forfait Supabase gratuit). Toutes les hypothèses sont ici.
Mesures réelles du 29/11/2026 : visite de vitrine moyenne 1 240 Ko (images base64 = ~100 %),
17 restaurants publiés sur 47 portent des images base64 ; ligne commande ~0,75 Ko ; base 399 Mo
dont ~260 Mo d'espace libre non restituable dans l'historique cron ; 98 comptes, MAU 30 j = 8."""
QUOTA = dict(egress_db=5e9, egress_cache=5e9, base=500e6, stockage=1e9, mau=50000, invocations=500000, realtime=200)
SCEN = {  # par compte (restaurant) et par mois
  'faible': dict(visites=300, tableaux=30, commandes=30, personnes=1.5),
  'normal': dict(visites=1000, tableaux=90, commandes=150, personnes=2),
  'fort':   dict(visites=3000, tableaux=300, commandes=600, personnes=3),
}
AVANT = dict(visite=1240e3, tableau=1240e3, images_cdn=0)               # code de production actuel
APRES = dict(visite=12e3, tableau=40e3, images_cdn=0.5 * 500e3)        # migration + cache navigateur (50 % premières visites, ~500 Ko d'images WebP)
BASE_FIXE = 399e6 - 260e6 + 0   # base « utile » si l'espace libre cron était restitué ; sinon 399e6
OCTETS_COMMANDE = 0.75e3 * 3    # ligne + index + traces d'envoi/paiement
STOCKAGE_COMPTE = 2e6           # logo, couverture, 3 photos de galerie, ~30 photos produit en WebP
INVOC_COMMANDE = 1.2            # notification WhatsApp ou e-mail (+ relances rares)
INVOC_FIXES = 720 * 2 + 300     # tâches planifiées horaires appelant des fonctions + divers
CONCURRENCE = 0.25              # part des tableaux de bord ouverts au pic (service du midi)

def mensuel(n, s, mode, base_actuelle=399e6):
    m = AVANT if mode == 'avant' else APRES
    eg = n * (s['visites'] * m['visite'] + s['tableaux'] * m['tableau'])
    ca = n * s['visites'] * m['images_cdn']
    base_croiss = n * s['commandes'] * OCTETS_COMMANDE
    return dict(egress_db=eg, egress_cache=ca, base_croiss=base_croiss, base=base_actuelle,
                stockage=(n * STOCKAGE_COMPTE if mode == 'apres' else 9e6), mau=n * s['personnes'],
                invocations=n * s['commandes'] * INVOC_COMMANDE + INVOC_FIXES, realtime=n * CONCURRENCE)

def rapport():
    lignes = []
    for mode in ('avant', 'apres'):
        for sn, s in SCEN.items():
            for n in (100, 250, 500, 1000, 2000):
                u = mensuel(n, s, mode)
                ratios = {k: u[k] / QUOTA[k] for k in ('egress_db', 'egress_cache', 'stockage', 'mau', 'invocations', 'realtime')}
                jours_base = (QUOTA['base'] - u['base']) / (u['base_croiss'] / 30) if u['base_croiss'] else float('inf')
                ratios_j = {k: (30 / v if v > 0 else float('inf')) for k, v in ratios.items() if k in ('egress_db', 'egress_cache', 'invocations')}
                premier = min(list(ratios_j.items()) + [('base', jours_base)], key=lambda kv: kv[1])
                lignes.append((mode, sn, n, ratios, jours_base, premier))
    return lignes

def capacite_max(s, mode):
    """Nombre de comptes supportable avant le premier dépassement mensuel."""
    n = 1
    while n < 100000:
        u = mensuel(n, s, mode)
        if any(u[k] > QUOTA[k] for k in ('egress_db', 'egress_cache', 'stockage', 'mau', 'invocations', 'realtime')): return n - 1
        n += 1
    return n

if __name__ == '__main__':
    print('| version | scénario | comptes | egress base | egress cache | stockage | invocations | realtime (pic) | jours avant base pleine | 1er quota atteint (jours) |')
    print('|---|---|---|---|---|---|---|---|---|---|')
    for mode, sn, n, r, jb, (k, j) in rapport():
        f = lambda x: f"{x*100:.0f} %"
        print(f"| {mode} | {sn} | {n} | {f(r['egress_db'])} | {f(r['egress_cache'])} | {f(r['stockage'])} | {f(r['invocations'])} | {f(r['realtime'])} | {jb:.0f} | {k} ({j:.1f} j) |")
    print()
    for mode in ('avant', 'apres'):
        print(mode, {sn: capacite_max(s, mode) for sn, s in SCEN.items()})
