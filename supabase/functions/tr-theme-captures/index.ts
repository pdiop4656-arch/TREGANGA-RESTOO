// TerangaResto — fonction Edge « tr-theme-captures » : reçoit les images (captures réelles) des thèmes.
// Seul appelant accepté : le flux GitHub Actions .github/workflows/captures-themes.yml du dépôt TerangaResto,
// branche main, prouvé par le jeton OIDC signé par GitHub (aucun secret partagé à créer ni à stocker).
// Actions : « liste » (versions à capturer, définitions incluses) et « envoyer » (images WebP → Storage
// theme-medias/captures/…, adresse enregistrée dans tr_theme_versions.captures). Aucune suppression.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";

const DEPOT = "pdiop4656-arch/treganga-restoo";
const FLUX = `${DEPOT}/.github/workflows/captures-themes.yml@refs/heads/main`;
const AUDIENCE = "terangaresto-captures";
const JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const NOMS = ["d480", "d800", "d1280", "m360", "m720"];
const supa = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

const rep = (corps: unknown, statut = 200) => new Response(JSON.stringify(corps), { status: statut, headers: { "content-type": "application/json" } });

async function verifier(req: Request): Promise<string | null> {
  const jeton = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jeton) return "Jeton absent.";
  try {
    const { payload } = await jwtVerify(jeton, JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: AUDIENCE });
    const p = payload as Record<string, string>;
    if (String(p.repository || "").toLowerCase() !== DEPOT) return "Dépôt non autorisé.";
    if (p.ref !== "refs/heads/main") return "Branche non autorisée.";
    if (String(p.job_workflow_ref || p.workflow_ref || "").toLowerCase() !== FLUX.toLowerCase()) return "Flux non autorisé.";
    return null;
  } catch (_e) { return "Jeton invalide."; }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return rep({ erreur: "Méthode non autorisée." }, 405);
  const refus = await verifier(req);
  if (refus) return rep({ erreur: refus }, 401);
  let c: Record<string, unknown>;
  try { c = await req.json(); } catch (_e) { return rep({ erreur: "Corps illisible." }, 400); }
  const moteur = String(c.moteur || "").replace(/[^a-f0-9]/gi, "").slice(0, 16);
  if (!moteur) return rep({ erreur: "Empreinte du moteur absente." }, 400);

  if (c.action === "liste") {
    const { data, error } = await supa.rpc("tr__theme_captures_a_faire", { p_moteur: moteur, p_tous: c.tous === true, p_limite: 60 });
    if (error) return rep({ erreur: error.message }, 500);
    return rep({ versions: data });
  }

  if (c.action === "envoyer") {
    const vid = Number(c.version_id);
    if (!Number.isInteger(vid) || vid <= 0) return rep({ erreur: "Version invalide." }, 400);
    const { data: v, error: e1 } = await supa.from("tr_theme_versions").select("id, theme_id, empreinte").eq("id", vid).single();
    if (e1 || !v) return rep({ erreur: "Version introuvable." }, 404);
    const emp = String(v.empreinte || "").replace(/[^a-z0-9]/gi, "").slice(0, 10) || "x";
    const dossier = `captures/${v.theme_id}/${vid}-${emp}-${moteur.slice(0, 10)}`;
    const fichiers: Record<string, string> = {}, tailles: Record<string, number> = {};
    const recus = (c.fichiers || {}) as Record<string, string>;
    for (const nom of NOMS) {
      const b64 = recus[nom]; if (typeof b64 !== "string") continue;
      const octets = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
      // Contrôle du format : en-tête RIFF....WEBP, 2 Mo au plus par image.
      const ok = octets.length > 12 && octets.length < 2_000_000 && String.fromCharCode(...octets.slice(0, 4)) === "RIFF" && String.fromCharCode(...octets.slice(8, 12)) === "WEBP";
      if (!ok) return rep({ erreur: `Image ${nom} refusée (WebP attendu).` }, 400);
      const chemin = `${dossier}/${nom}.webp`;
      const { error } = await supa.storage.from("theme-medias").upload(chemin, octets, { contentType: "image/webp", cacheControl: "31536000", upsert: true });
      if (error) return rep({ erreur: `Envoi ${nom} : ${error.message}` }, 500);
      fichiers[nom] = supa.storage.from("theme-medias").getPublicUrl(chemin).data.publicUrl;
      tailles[nom] = octets.length;
    }
    if (!fichiers.d800) return rep({ erreur: "Image d800 obligatoire." }, 400);
    const captures = { fichiers, tailles, empreinte: v.empreinte || "", moteur, le: new Date().toISOString(), largeur: 1280, hauteur: 960 };
    const { error: e2 } = await supa.from("tr_theme_versions").update({ captures }).eq("id", vid);
    if (e2) return rep({ erreur: e2.message }, 500);
    return rep({ ok: true, captures });
  }
  return rep({ erreur: "Action inconnue." }, 400);
});
