"""Branche la bibliothèque de modèles (tr_rendre_modele) sur clever-subscription-reminders (version 79 en production).
Usage : python3 appliquer.py index_v79.ts > index.ts
Chaque remplacement est vérifié (le texte d'origine doit apparaître exactement une fois). Sans modèle actif pour un type,
la fonction garde son contenu intégré actuel. Les dates (J-5, J-3, J-1, J+10, J+20, J+30) et la fréquence NE changent PAS."""
import sys
src = open(sys.argv[1], encoding='utf-8').read()

def remplacer(ancien, nouveau):
    global src
    assert src.count(ancien) == 1, f"texte introuvable ou ambigu : {ancien[:60]!r}"
    src = src.replace(ancien, nouveau)

remplacer("""      const message = buildExpirationEmail({
        restaurantName: restaurant.name,
        plan: restaurant.plan,
        days: daysRemaining,
      });""", """      const message = await messageDepuisBibliotheque(
        `abonnement_${reminderType}`, restaurant, email, end, { jours_restants: String(daysRemaining) },
        buildExpirationEmail({ restaurantName: restaurant.name, plan: restaurant.plan, days: daysRemaining }));""")

remplacer("""      const message = buildExpiredEmail({
        restaurantName: restaurant.name,
        plan: restaurant.plan,
        days: daysExpired,
      });""", """      const message = await messageDepuisBibliotheque(
        "abonnement_expire", restaurant, email, end, { jours_depuis_expiration: String(daysExpired) },
        buildExpiredEmail({ restaurantName: restaurant.name, plan: restaurant.plan, days: daysExpired }));""")

remplacer("""/* ================================================================
   DÉTECTION DES DOUBLONS""", """/* ================================================================
   BIBLIOTHÈQUE DE MODÈLES (Paramètres avancés)
   Lu au moment de chaque envoi : le prochain rappel utilise le modèle
   actif. Sans modèle actif, ou si la base ne répond pas, le contenu
   intégré ci-dessus est utilisé (aucun rappel n'est perdu).
   ================================================================ */

async function messageDepuisBibliotheque(
  type: string,
  restaurant: { name: string; plan: string },
  email: string,
  end: Date,
  extra: Record<string, string>,
  repli: { subject: string; html: string },
) {
  const nomForfait = restaurant.plan === "pro" ? "Premium" : restaurant.plan === "starter" ? "Starter" : "Essai gratuit";
  const variables = {
    nom_restaurant: restaurant.name ?? "",
    email,
    nom_forfait: nomForfait,
    date_expiration: end.toLocaleDateString("fr-FR", { timeZone: "Africa/Dakar" }),
    montant: restaurant.plan === "pro" ? "7 000 FCFA" : "3 000 FCFA",
    lien_renouvellement: "https://www.terangaresto.com/",
    lien_espace: "https://www.terangaresto.com/",
    ...extra,
  };
  const { data, error } = await supabase.rpc("tr_rendre_modele", { p_type: type, p_variables: variables });
  if (error || !data?.modele_actif || !data.sujet || !data.html) return repli;
  console.log(`Modèle de la bibliothèque utilisé : ${type} v${data.version}`);
  return { subject: String(data.sujet), html: String(data.html) };
}


/* ================================================================
   DÉTECTION DES DOUBLONS""")

sys.stdout.write(src)
