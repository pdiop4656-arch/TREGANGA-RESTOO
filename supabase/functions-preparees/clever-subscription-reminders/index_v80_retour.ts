import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";

/*
 * Adresse qui apparaît comme expéditeur.
 *
 * IMPORTANT :
 * Remplace cette adresse par TON domaine d'envoi Resend vérifié.
 * Exemple :
 * noreply@terangaresto.com
 */
const FROM_EMAIL = "TerangaResto <noreply@terangaresto.com>";

/*
 * MODE TEST
 *
 * true  = les tests sont accélérés et les e-mails vont uniquement
 *         vers TEST_EMAIL.
 *
 * false = fonctionnement réel.
 */
const TEST_MODE = false;

const TEST_EMAIL = "jawlinersenegal@gmail.com";

/*
 * En production :
 *
 * J-5
 * J-3
 * J-1
 * J+10
 * J+20
 * J+30
 *
 * En mode TEST :
 *
 * on accélère volontairement les étapes afin de pouvoir vérifier
 * les 6 e-mails sans attendre plusieurs semaines.
 */
const TEST_STEPS = [
  { type: "j5", delayMs: 0 },
  { type: "j3", delayMs: 10000 },
  { type: "j1", delayMs: 20000 },
  { type: "j10", delayMs: 30000 },
  { type: "j20", delayMs: 40000 },
  { type: "j30", delayMs: 50000 },
];

const DISPOSABLE_GUARD_FUNCTION = "email-communications-guard";

const supabase = createClient(
  SUPABASE_URL,
  SERVICE_ROLE_KEY
);

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") {
      return json({ error: "Méthode non autorisée." }, 405);
    }

    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
      return json({ error: "Configuration Supabase manquante." }, 500);
    }

    /*
     * Authentification serveur à serveur : seul pg_cron (secret conservé
     * dans Supabase Vault, en-tête x-cron-secret) peut déclencher cette
     * fonction. Le secret n'est jamais journalisé.
     */
    const cronSecret = req.headers.get("x-cron-secret") ?? "";
    const { data: authorized, error: authError } = await supabase.rpc(
      "verify_internal_cron_secret",
      { p_secret: cronSecret }
    );

    if (authError || authorized !== true) {
      return json({ error: "Non autorisé." }, 401);
    }

    if (!RESEND_API_KEY) {
      return json({ error: "RESEND_API_KEY manquante." }, 500);
    }

    const url = new URL(req.url);
    const testRequested = url.searchParams.get("test") === "true";

    if (TEST_MODE && testRequested) {
      return await runTestMode();
    }

    return await runProductionMode();

  } catch (error) {
    console.error("subscription-reminders:", error);

    return json({
      error: error instanceof Error
        ? error.message
        : "Erreur serveur."
    }, 500);
  }
});


/* ================================================================
   PRODUCTION
   ================================================================ */

async function runProductionMode() {

  const now = new Date();

  const { data: restaurants, error } = await supabase
    .from("restaurants")
    .select(`
      id,
      name,
      plan,
      subscription_status,
      trial_ends_at,
      current_period_end
    `)
    .or(
      "subscription_status.eq.trialing," +
      "subscription_status.eq.active," +
      "subscription_status.eq.cancelled," +
      "subscription_status.eq.expired"
    );

  if (error) {
    throw new Error(
      `Impossible de lire les restaurants : ${error.message}`
    );
  }

  let processed = 0;
  let sent = 0;

  for (const restaurant of restaurants ?? []) {

    processed++;

    const expirationDate =
      restaurant.subscription_status === "trialing"
        ? restaurant.trial_ends_at
        : restaurant.current_period_end;

    if (!expirationDate) {
      continue;
    }

    const end = new Date(expirationDate);

    if (Number.isNaN(end.getTime())) {
      continue;
    }

    const diffMs = end.getTime() - now.getTime();

    const daysRemaining = Math.ceil(
      diffMs / 86400000
    );

    /*
     * AVANT EXPIRATION (J-5, J-3, J-1 — inchangé)
     */

    if (
      daysRemaining === 5 ||
      daysRemaining === 3 ||
      daysRemaining === 1
    ) {

      const reminderType =
        daysRemaining === 5
          ? "j5"
          : daysRemaining === 3
            ? "j3"
            : "j1";

      const wasSent = await alreadySent(
        restaurant.id,
        reminderType,
        end.toISOString()
      );

      if (wasSent) {
        continue;
      }

      const email = await getRestaurantEmail(
        restaurant.id
      );

      if (!email) {
        console.warn(
          "Aucun e-mail pour restaurant:",
          restaurant.id
        );
        continue;
      }

      const message = await messageDepuisBibliotheque(
        `abonnement_${reminderType}`, restaurant, email, end, { jours_restants: String(daysRemaining) },
        buildExpirationEmail({ restaurantName: restaurant.name, plan: restaurant.plan, days: daysRemaining }));

      const guard = await guardEmail(email);
      if (!guard.authorized) {
        console.log(
          `[subscription-reminders] E-mail bloqué par email-communications-guard pour ${restaurant.id} + ${reminderType}: ${guard.reason}.`
        );
        continue;
      }

      await sendEmail({
        to: email,
        subject: message.subject,
        html: message.html,
      });

      await markSent(
        restaurant.id,
        reminderType,
        end.toISOString()
      );

      sent++;
      continue;
    }

    /*
     * APRÈS EXPIRATION (J+10, J+20, J+30 — inchangé)
     */

    const daysExpired = Math.floor(
      Math.abs(diffMs) / 86400000
    );

    if (
      daysExpired === 10 ||
      daysExpired === 20 ||
      daysExpired === 30
    ) {

      const reminderType =
        daysExpired === 10
          ? "j10"
          : daysExpired === 20
            ? "j20"
            : "j30";

      const wasSent = await alreadySent(
        restaurant.id,
        reminderType,
        end.toISOString()
      );

      if (wasSent) {
        continue;
      }

      const email = await getRestaurantEmail(
        restaurant.id
      );

      if (!email) {
        continue;
      }

      const message = await messageDepuisBibliotheque(
        "abonnement_expire", restaurant, email, end, { jours_depuis_expiration: String(daysExpired) },
        buildExpiredEmail({ restaurantName: restaurant.name, plan: restaurant.plan, days: daysExpired }));

      const guard = await guardEmail(email);
      if (!guard.authorized) {
        console.log(
          `[subscription-reminders] E-mail bloqué par email-communications-guard pour ${restaurant.id} + ${reminderType}: ${guard.reason}.`
        );
        continue;
      }

      await sendEmail({
        to: email,
        subject: message.subject,
        html: message.html,
      });

      await markSent(
        restaurant.id,
        reminderType,
        end.toISOString()
      );

      sent++;
    }
  }

  return json({
    success: true,
    mode: "production",
    processed,
    sent,
    checked_at: now.toISOString(),
  });
}


/* ================================================================
   MODE TEST
   ================================================================ */

async function runTestMode() {

  console.log(
    "subscription-reminders: MODE TEST activé"
  );

  const testRestaurant = {
    name: "Restaurant TEST TerangaResto",
    plan: "pro",
  };

  const results = [];

  for (const step of TEST_STEPS) {

    if (step.delayMs > 0) {
      await sleep(step.delayMs);
    }

    const message =
      buildTestEmail({
        restaurantName: testRestaurant.name,
        plan: testRestaurant.plan,
        type: step.type,
      });

    const guard = await guardEmail(TEST_EMAIL);
    if (!guard.authorized) {
      results.push({
        type: step.type,
        sent_to: null,
        blocked: true,
        reason: guard.reason,
      });
      continue;
    }

    await sendEmail({
      to: TEST_EMAIL,
      subject: `[TEST] ${message.subject}`,
      html: message.html,
    });

    results.push({
      type: step.type,
      sent_to: TEST_EMAIL,
    });

    console.log(
      `TEST envoyé : ${step.type}`
    );
  }

  return json({
    success: true,
    mode: "test",
    sent_to: TEST_EMAIL,
    results,
  });
}


/* ================================================================
   DESTINATAIRE
   ================================================================ */

async function getRestaurantEmail(
  restaurantId: string
) {

  const { data: restaurant, error } = await supabase
    .from("restaurants")
    .select(`
      owner_id,
      order_notification_email,
      order_notification_email_verified
    `)
    .eq("id", restaurantId)
    .single();

  if (!error &&
      restaurant?.order_notification_email &&
      restaurant?.order_notification_email_verified) {

    return restaurant.order_notification_email;
  }

  if (error || !restaurant?.owner_id) {
    return null;
  }

  const { data: userData } =
    await supabase.auth.admin.getUserById(
      restaurant.owner_id
    );

  return userData?.user?.email ?? null;
}


/* ================================================================
   BIBLIOTHÈQUE DE MODÈLES (Paramètres avancés)
   Lu au moment de chaque envoi : le prochain rappel utilise le modèle
   actif. Sans modèle actif, ou si la base ne répond pas, le contenu
   intégré est utilisé (aucun rappel n'est perdu).
   ================================================================ */

async function messageDepuisBibliotheque(
  type: string,
  restaurant: { name: string; plan: string },
  email: string,
  end: Date,
  extra: Record<string, string>,
  repli: { subject: string; html: string },
) {
  try {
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
  } catch (_e) {
    return repli;
  }
}


/* ================================================================
   DÉTECTION DES DOUBLONS
   ================================================================ */

async function alreadySent(
  restaurantId: string,
  reminderType: string,
  subscriptionEnd: string
) {

  const { data } = await supabase
    .from("subscription_reminders")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("reminder_type", reminderType)
    .eq("subscription_end", subscriptionEnd)
    .maybeSingle();

  return !!data;
}


async function markSent(
  restaurantId: string,
  reminderType: string,
  subscriptionEnd: string
) {

  const { error } = await supabase
    .from("subscription_reminders")
    .insert({
      restaurant_id: restaurantId,
      reminder_type: reminderType,
      subscription_end: subscriptionEnd,
      sent_at: new Date().toISOString(),
    });

  if (error) {
    console.error(
      "Impossible d'enregistrer le rappel:",
      error.message
    );
  }
}


async function guardEmail(email: string) {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error(
      "Configuration Supabase manquante pour email-communications-guard."
    );
  }

  const response = await fetch(
    `${SUPABASE_URL.replace(/\/$/, "")}/functions/v1/${DISPOSABLE_GUARD_FUNCTION}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        apikey: SERVICE_ROLE_KEY,
        "X-Internal-Key": SERVICE_ROLE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ emails: [email] })
    }
  );

  const body = await response.json().catch(() => ({}));

  if (
    !response.ok ||
    body?.ok !== true ||
    !Array.isArray(body?.results) ||
    body.results.length !== 1
  ) {
    throw new Error(
      body?.error ||
      `email-communications-guard indisponible (${response.status}).`
    );
  }

  const result = body.results[0];

  return {
    authorized: result.status === "AUTHORIZED",
    reason: result.reason ?? null
  };
}


/* ================================================================
   E-MAIL RESEND
   ================================================================ */

async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {

  const response = await fetch(
    "https://api.resend.com/emails",
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [to],
        subject,
        html,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error(
      "Resend error:",
      data
    );

    throw new Error(
      data?.message ||
      "Resend a refusé l'envoi."
    );
  }

  console.log(
    "E-mail envoyé:",
    data?.id || "ID inconnu"
  );

  return data;
}


/* ================================================================
   MESSAGES J-5 / J-3 / J-1
   ================================================================ */

function buildExpirationEmail({
  restaurantName,
  plan,
  days,
}: {
  restaurantName: string;
  plan: string;
  days: number;
}) {

  const planName =
    plan === "pro"
      ? "Premium"
      : plan === "starter"
        ? "Starter"
        : "Essai gratuit";

  const subject =
    days === 1
      ? "Dernier jour avant la fin de votre abonnement"
      : `Votre abonnement TerangaResto expire dans ${days} jours`;

  const title =
    days === 1
      ? "Dernier jour"
      : `Plus que ${days} jours`;

  return {
    subject,

    html: emailLayout({
      title,

      content: `
        <p>Bonjour,</p>

        <p>
          Votre espace <strong>${escapeHtml(restaurantName)}</strong>
          utilise actuellement
          <strong>${escapeHtml(planName)}</strong>.
        </p>

        <p>
          ⏳ Il vous reste
          <strong>${days} jour${days > 1 ? "s" : ""}</strong>
          avant la fin de votre période actuelle.
        </p>

        <p>
          Pour continuer à utiliser TerangaResto sans interruption,
          pensez à renouveler votre abonnement avant son expiration.
        </p>

        <p>
          <strong>Starter : 3 000 FCFA</strong><br>
          <strong>Premium : 7 000 FCFA</strong>
        </p>

        <p>
          Connectez-vous à votre espace TerangaResto pour continuer.
        </p>

        <p>
          Merci pour votre confiance.
        </p>
      `,
    }),
  };
}


/* ================================================================
   MESSAGES J+10 / J+20 / J+30
   ================================================================ */

function buildExpiredEmail({
  restaurantName,
  plan,
  days,
}: {
  restaurantName: string;
  plan: string;
  days: number;
}) {

  const subject =
    days === 30
      ? "Dernier rappel concernant votre compte TerangaResto"
      : `Votre compte TerangaResto est toujours disponible`;

  const title =
    days === 30
      ? "Dernier rappel"
      : "Votre compte est toujours disponible";

  const intensity =
    days === 10
      ? `
        Votre abonnement a expiré il y a
        <strong>10 jours</strong>.
      `
      : days === 20
        ? `
          Votre abonnement a expiré il y a
          <strong>20 jours</strong>.
        `
        : `
          Votre abonnement a expiré il y a
          <strong>30 jours</strong>.
        `;

  return {
    subject,

    html: emailLayout({
      title,

      content: `
        <p>Bonjour,</p>

        <p>
          ${intensity}
        </p>

        <p>
          Votre espace
          <strong>${escapeHtml(restaurantName)}</strong>
          est toujours conservé.
        </p>

        <p>
          Si vous souhaitez reprendre votre activité,
          vous pouvez réactiver votre abonnement depuis
          votre espace TerangaResto.
        </p>

        <p>
          <strong>Starter : 3 000 FCFA</strong><br>
          <strong>Premium : 7 000 FCFA</strong>
        </p>

        <p>
          Nous serions heureux de vous revoir.
        </p>
      `,
    }),
  };
}


/* ================================================================
   MESSAGES DU TEST
   ================================================================ */

function buildTestEmail({
  restaurantName,
  plan,
  type,
}: {
  restaurantName: string;
  plan: string;
  type: string;
}) {

  const messages: Record<string, {
    subject: string;
    title: string;
    text: string;
  }> = {

    j5: {
      subject: "Votre abonnement expire dans 5 jours",
      title: "J-5",
      text:
        "Il reste 5 jours avant la fin de votre période actuelle.",
    },

    j3: {
      subject: "Votre abonnement expire dans 3 jours",
      title: "J-3",
      text:
        "Il reste 3 jours avant la fin de votre période actuelle.",
    },

    j1: {
      subject: "Dernier jour avant la fin de votre abonnement",
      title: "J-1",
      text:
        "Il reste seulement 1 jour avant la fin de votre période actuelle.",
    },

    j10: {
      subject: "Votre compte est toujours disponible",
      title: "J+10",
      text:
        "Votre abonnement est expiré depuis 10 jours, mais votre compte est toujours conservé.",
    },

    j20: {
      subject: "Votre compte TerangaResto est toujours disponible",
      title: "J+20",
      text:
        "Votre abonnement est expiré depuis 20 jours. Vous pouvez toujours réactiver votre compte.",
    },

    j30: {
      subject: "Dernier rappel concernant votre compte",
      title: "J+30",
      text:
        "Votre abonnement est expiré depuis 30 jours. Vous pouvez encore réactiver votre compte.",
    },
  };

  const message = messages[type];

  return {
    subject: message.subject,

    html: emailLayout({
      title: `[TEST] ${message.title}`,

      content: `
        <p>
          Ceci est un <strong>e-mail de test</strong>
          du système automatique TerangaResto.
        </p>

        <p>
          Restaurant :
          <strong>${escapeHtml(restaurantName)}</strong>
        </p>

        <p>
          Forfait :
          <strong>${escapeHtml(plan)}</strong>
        </p>

        <p>
          Étape simulée :
          <strong>${escapeHtml(message.title)}</strong>
        </p>

        <p>
          ${escapeHtml(message.text)}
        </p>

        <p>
          Si vous recevez ce message,
          l'envoi automatique fonctionne correctement.
        </p>
      `,
    }),
  };
}


/* ================================================================
   DESIGN E-MAIL
   ================================================================ */

function emailLayout({
  title,
  content,
}: {
  title: string;
  content: string;
}) {

  return `
<!doctype html>
<html lang="fr">

<head>
  <meta charset="UTF-8">
  <meta name="viewport"
        content="width=device-width, initial-scale=1.0">
</head>

<body style="
  margin:0;
  padding:0;
  background:#f7f4ee;
  font-family:Arial,Helvetica,sans-serif;
  color:#1f1f1f;
">

  <div style="
    max-width:620px;
    margin:0 auto;
    padding:30px 16px;
  ">

    <div style="
      background:#111111;
      color:#ffffff;
      padding:24px;
      text-align:center;
      border-radius:12px 12px 0 0;
    ">

      <div style="
        font-size:24px;
        font-weight:700;
        letter-spacing:1px;
      ">
        TerangaResto
      </div>

    </div>

    <div style="
      background:#ffffff;
      padding:34px 28px;
      border-radius:0 0 12px 12px;
    ">

      <h1 style="
        margin:0 0 24px;
        font-size:25px;
        line-height:1.25;
      ">
        ${escapeHtml(title)}
      </h1>

      <div style="
        font-size:16px;
        line-height:1.7;
      ">
        ${content}
      </div>

      <div style="
        margin-top:30px;
        padding-top:20px;
        border-top:1px solid #eeeeee;
        color:#777777;
        font-size:13px;
      ">
        TerangaResto<br>
        Votre solution de gestion pour restaurant.
      </div>

    </div>

  </div>

</body>
</html>
`;
}


/* ================================================================
   UTILITAIRES
   ================================================================ */

function escapeHtml(value: unknown) {

  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


function sleep(ms: number) {
  return new Promise(
    resolve => setTimeout(resolve, ms)
  );
}


function json(
  body: unknown,
  status = 200
) {

  return new Response(
    JSON.stringify(body),
    {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    }
  );
}
