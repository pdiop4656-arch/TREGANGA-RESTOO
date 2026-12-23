import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const RESEND_FROM_EMAIL =
  Deno.env.get("RESEND_FROM_EMAIL") ??
  "Teranga Resto <noreply@terangaresto.com>";

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function validEmail(value: string) {
  return /^\S+@\S+\.\S+$/.test(value);
}

function generateCode() {
  return String(Math.floor(10000000 + Math.random() * 90000000));
}

async function sha256(text: string) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function getAuthedUser(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;

  const token = auth.slice(7);
  const userClient = createClient(
    SUPABASE_URL,
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
    },
  );

  const { data } = await userClient.auth.getUser();
  return data.user ?? null;
}

async function sendVerificationEmail(
  email: string,
  code: string,
  restaurantName: string,
) {
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f1eb;font-family:Arial,Helvetica,sans-serif;color:#171717">
  <div style="padding:24px 12px">
    <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e8e2d8;border-radius:18px;overflow:hidden">
      <div style="text-align:center;padding:24px;background:#fff;border-bottom:1px solid #ece7df">
        <div style="display:inline-block;background:#fff;border:1px solid #e8e3db;border-radius:16px;padding:10px 18px;font-weight:800;font-size:20px">Teranga Resto</div>
      </div>
      <div style="padding:26px 22px">
        <h1 style="font-size:22px;margin:0 0 12px">Vérifiez l’e-mail des commandes</h1>
        <p style="font-size:15px;line-height:1.6;color:#555">Cette adresse deviendra l’adresse de réception des nouvelles commandes de <strong>${esc(restaurantName)}</strong>.</p>
        <div style="margin:24px auto;padding:18px 20px;background:#f7f4ee;border:1px solid #e8e2d8;border-radius:14px;max-width:260px;text-align:center">
          <div style="font-size:11px;color:#777;text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px">Code de vérification</div>
          <div style="font-size:32px;font-weight:800;letter-spacing:6px;color:#111">${code}</div>
        </div>
        <p style="font-size:12px;color:#777;line-height:1.5">Ce code expire dans 15 minutes. Si vous n’avez pas demandé ce changement, ignorez cet e-mail.</p>
      </div>
    </div>
  </div></body></html>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: RESEND_FROM_EMAIL,
      to: [email],
      subject: `Vérification de l’e-mail des commandes — ${restaurantName}`,
      html,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.message || "Resend a refusé l’envoi.");
  }

  return body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!SERVICE_ROLE_KEY || !RESEND_API_KEY) {
      return json({ error: "Secrets serveur manquants." }, 500);
    }

    const user = await getAuthedUser(req);
    if (!user) return json({ error: "Connexion requise." }, 401);

    const { action, restaurant_id, email, code } = await req.json();

    if (!restaurant_id) {
      return json({ error: "restaurant_id manquant." }, 400);
    }

    const { data: restaurant, error: restaurantError } = await admin
      .from("restaurants")
      .select(
        "id, name, owner_id, order_notification_email, order_notification_email_verified, order_notification_email_pending, order_notification_email_code_hash, order_notification_email_code_expires_at, order_notification_email_code_sent_at",
      )
      .eq("id", restaurant_id)
      .eq("owner_id", user.id)
      .single();

    if (restaurantError || !restaurant) {
      return json(
        { error: "Restaurant introuvable ou accès refusé." },
        403,
      );
    }

    if (action === "request") {
      const target = String(email ?? "").trim().toLowerCase();

      if (!validEmail(target)) {
        return json({ error: "Adresse e-mail invalide." }, 400);
      }

      if (
        restaurant.order_notification_email === target &&
        restaurant.order_notification_email_verified
      ) {
        return json({ ok: true, already_verified: true });
      }

      const lastSent = restaurant.order_notification_email_code_sent_at
        ? new Date(
            restaurant.order_notification_email_code_sent_at,
          ).getTime()
        : 0;

      if (lastSent && Date.now() - lastSent < 60_000) {
        return json(
          { error: "Attendez 60 secondes avant de demander un nouveau code." },
          429,
        );
      }

      const codeValue = generateCode();
      const hash = await sha256(codeValue);
      const expires = new Date(
        Date.now() + 15 * 60 * 1000,
      ).toISOString();

      const { error: updateError } = await admin
        .from("restaurants")
        .update({
          order_notification_email_pending: target,
          order_notification_email_code_hash: hash,
          order_notification_email_code_expires_at: expires,
          order_notification_email_code_sent_at: new Date().toISOString(),
        })
        .eq("id", restaurant.id);

      if (updateError) {
        return json({ error: updateError.message }, 500);
      }

      await sendVerificationEmail(target, codeValue, restaurant.name);
      return json({ ok: true });
    }

    if (action === "verify") {
      const codeValue = String(code ?? "").replace(/\D/g, "");

      if (!/^\d{8}$/.test(codeValue)) {
        return json({ error: "Code invalide." }, 400);
      }

      if (
        !restaurant.order_notification_email_pending ||
        !restaurant.order_notification_email_code_hash ||
        !restaurant.order_notification_email_code_expires_at
      ) {
        return json({ error: "Aucune vérification en cours." }, 400);
      }

      if (
        new Date(
          restaurant.order_notification_email_code_expires_at,
        ).getTime() < Date.now()
      ) {
        return json(
          { error: "Le code a expiré. Demandez un nouveau code." },
          400,
        );
      }

      const hash = await sha256(codeValue);

      if (hash !== restaurant.order_notification_email_code_hash) {
        return json({ error: "Code incorrect." }, 400);
      }

      const verifiedEmail =
        restaurant.order_notification_email_pending;

      const { error: updateError } = await admin
        .from("restaurants")
        .update({
          order_notification_email: verifiedEmail,
          order_notification_email_verified: true,
          order_notification_email_pending: null,
          order_notification_email_code_hash: null,
          order_notification_email_code_expires_at: null,
          order_notification_email_code_sent_at: null,
        })
        .eq("id", restaurant.id);

      if (updateError) {
        return json({ error: updateError.message }, 500);
      }

      return json({ ok: true, email: verifiedEmail });
    }

    return json({ error: "Action inconnue." }, 400);
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : String(error) },
      500,
    );
  }
});

