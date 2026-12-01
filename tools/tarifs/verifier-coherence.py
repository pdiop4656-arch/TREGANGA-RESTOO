#!/usr/bin/env python3
"""Vérifie que les tarifs d'abonnement sont identiques partout où ils sont écrits.
Usage : python3 tools/tarifs/verifier-coherence.py <source paytech-checkout déployée>
(la source se récupère avec l'outil get_edge_function ou `supabase functions download paytech-checkout`).
Sources comparées :
  1. paytech-checkout, constante PRICES  -> montant réellement débité (RÉFÉRENCE)
  2. site public, STARTER_PRICE / PREMIUM_PRICE (assets/js/commun/06-etat-application.js)
  3. clever-subscription-reminders, constante TARIFS (e-mails de rappel)
Sort avec le code 1 au moindre écart."""
import re, sys, pathlib
racine = pathlib.Path(__file__).resolve().parents[2]
def mensuels_ts(src, nom):
    bloc = re.search(nom + r"[^=]*=\s*\{(.*?)\n\};", src, re.S).group(1)
    return {k: int(v) for k, v in re.findall(r"(starter|pro)\s*:\s*\{\s*monthly\s*:\s*(\d+)", bloc)}
def annuel_formule(src):
    return sorted(set(re.findall(r"annual\s*:\s*Math\.round\(\s*\d+\s*\*\s*12\s*\*\s*(0\.\d+)\s*\)", src)))
pay = open(sys.argv[1], encoding="utf-8").read()
rap = (racine / "supabase/functions-preparees/clever-subscription-reminders/index.ts").read_text(encoding="utf-8")
front = (racine / "assets/js/commun/06-etat-application.js").read_text(encoding="utf-8")
tarifs = (racine / "assets/js/commun/07-accueil-tarifs.js").read_text(encoding="utf-8")
ref = mensuels_ts(pay, "const PRICES")
sites = {"starter": int(re.search(r"const STARTER_PRICE\s*=\s*(\d+)", front).group(1)), "pro": int(re.search(r"const PREMIUM_PRICE\s*=\s*(\d+)", front).group(1))}
rappels = mensuels_ts(rap, "const TARIFS")
remise_site = sorted(set(re.findall(r"\*12\*(0\.\d+)", tarifs)))
print("paytech-checkout (référence) :", ref, "remise annuelle", annuel_formule(pay))
print("site public                  :", sites, "remise annuelle", remise_site)
print("e-mails de rappel            :", rappels, "remise annuelle", annuel_formule(rap))
ok = ref == sites == rappels and annuel_formule(pay) == annuel_formule(rap) == remise_site and ref
# Aucun ancien prix dans le contenu des rappels
anciens = re.findall(r"[37][   .]?000 ?FCFA", rap)
print("anciens prix dans les rappels:", anciens or "aucun")
print("COHÉRENT" if ok and not anciens else "ÉCART DÉTECTÉ")
sys.exit(0 if ok and not anciens else 1)
