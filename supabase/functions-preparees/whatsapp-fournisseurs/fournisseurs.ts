// TerangaResto — WhatsApp automatique : fournisseurs interchangeables (PRÉPARÉ, NON BRANCHÉ, NON DÉPLOYÉ).
// Le fournisseur actif est choisi dans Paramètres avancés (tr_canaux_plateforme.fournisseur pour le canal
// « whatsapp ») : changer de fournisseur ne demande pas de réécrire l'envoi, seulement d'ajouter une classe ici.
// Tant que « fournisseur_pret » est faux, la base refuse tout envoi WhatsApp (déclencheur zz_tr_controle_envoi_canal).
// Aucune bibliothèque non officielle (Baileys, whatsapp-web.js) : risque de suspension des numéros.

export type ResultatEnvoi = { ok: boolean; idFournisseur?: string; code?: string; definitif?: boolean };
export type Commande = { numero: string; client: string; total: string; type: string; restaurant: string; lien: string };

export interface FournisseurWhatsApp {
  readonly nom: string;
  envoyerNouvelleCommande(destinataire: string, commande: Commande): Promise<ResultatEnvoi>;
}

/** API officielle Meta (WhatsApp Cloud API), sans intermédiaire ni abonnement mensuel.
 *  Un numéro dédié TerangaResto ; modèle « utilité » approuvé par Meta, nommé ici nouvelle_commande_v1 (fr),
 *  à 5 paramètres : restaurant, numéro, client, total, type. Secrets : WA_META_JETON, WA_META_NUMERO_ID. */
export class MetaCloud implements FournisseurWhatsApp {
  readonly nom = "meta_cloud";
  constructor(private jeton: string, private numeroId: string, private modele = "nouvelle_commande_v1", private version = "v21.0") {}
  async envoyerNouvelleCommande(destinataire: string, c: Commande): Promise<ResultatEnvoi> {
    const r = await fetch(`https://graph.facebook.com/${this.version}/${this.numeroId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.jeton}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp", to: destinataire.replace(/^\+/, ""), type: "template",
        template: { name: this.modele, language: { code: "fr" }, components: [{ type: "body", parameters:
          [c.restaurant, c.numero, c.client, c.total, c.type].map((text) => ({ type: "text", text: String(text).slice(0, 200) })) }] },
      }),
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);
    if (!r) return { ok: false, code: "RESEAU" };
    const corps = await r.json().catch(() => ({})) as { messages?: Array<{ id: string }>; error?: { code?: number } };
    if (r.ok && corps.messages?.[0]?.id) return { ok: true, idFournisseur: corps.messages[0].id };
    // 131026 : destinataire injoignable ; 132001 : modèle absent ; 190 : jeton invalide.
    const code = String(corps.error?.code ?? r.status);
    return { ok: false, code: `META_${code}`, definitif: ["131026", "132001", "100"].includes(code) };
  }
}

/** Twilio (fournisseur officiel Meta) : pas d'abonnement mensuel, 0,005 $ par message en plus du tarif Meta. */
export class Twilio implements FournisseurWhatsApp {
  readonly nom = "twilio";
  constructor(private compte: string, private jeton: string, private expediteur: string, private contentSid: string) {}
  async envoyerNouvelleCommande(destinataire: string, c: Commande): Promise<ResultatEnvoi> {
    const corps = new URLSearchParams({ From: `whatsapp:${this.expediteur}`, To: `whatsapp:${destinataire}`, ContentSid: this.contentSid,
      ContentVariables: JSON.stringify({ 1: c.restaurant, 2: c.numero, 3: c.client, 4: c.total, 5: c.type }) });
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${this.compte}/Messages.json`, {
      method: "POST", headers: { Authorization: "Basic " + btoa(`${this.compte}:${this.jeton}`), "Content-Type": "application/x-www-form-urlencoded" },
      body: corps, signal: AbortSignal.timeout(12000) }).catch(() => null);
    if (!r) return { ok: false, code: "RESEAU" };
    const d = await r.json().catch(() => ({})) as { sid?: string; code?: number };
    return r.ok && d.sid ? { ok: true, idFournisseur: d.sid } : { ok: false, code: `TWILIO_${d.code ?? r.status}` };
  }
}

/** Choix du fournisseur à partir du réglage de la plateforme. « aucun » ou inconnu : pas d'envoi. */
export function fournisseurDepuisReglage(nom: string | null | undefined): FournisseurWhatsApp | null {
  const env = (k: string) => Deno.env.get(k) ?? "";
  if (nom === "meta_cloud" && env("WA_META_JETON") && env("WA_META_NUMERO_ID")) return new MetaCloud(env("WA_META_JETON"), env("WA_META_NUMERO_ID"));
  if (nom === "twilio" && env("TWILIO_COMPTE") && env("TWILIO_JETON")) return new Twilio(env("TWILIO_COMPTE"), env("TWILIO_JETON"), env("TWILIO_EXPEDITEUR"), env("TWILIO_CONTENT_SID"));
  return null;
}
