const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MAX_ATTEMPTS = 2;
const REQUEST_TIMEOUT_MS = 4_000;

function configuredOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.origin : null;
  } catch {
    return null;
  }
}

function wording(locale, kind, mode, code, link, preferences) {
  if (kind === "code") {
    if (locale === "en") {
      const subject = mode === "verify" ? "Verify your email on Retrouve" : "Your Retrouve sign-in code";
      return { subject, text: "Enter this one-time code in the browser where you requested it: " + code + "\nIf you did not request it, you can ignore this message." };
    }
    const subject = mode === "verify" ? "Vérifiez votre courriel sur Retrouve" : "Votre code de connexion Retrouve";
    return { subject, text: "Entrez ce code à usage unique dans le navigateur où vous l’avez demandé : " + code + "\nSi vous n’en avez pas fait la demande, vous pouvez ignorer ce message." };
  }

  if (locale === "en") {
    return { subject: "New private message on Retrouve", text: ["You have a new private message on Retrouve. Open your inbox to read it and reply.", link, preferences && "Manage email notifications: " + preferences].filter(Boolean).join("\n\n") };
  }
  return { subject: "Nouveau message privé sur Retrouve", text: ["Vous avez un nouveau message privé sur Retrouve. Ouvrez votre boîte de réception pour le lire et y répondre.", link, preferences && "Gérer les notifications par courriel : " + preferences].filter(Boolean).join("\n\n") };
}

export function createResendMailer({ apiKey, from, publicOrigin, fetchImpl = globalThis.fetch } = {}) {
  if (typeof apiKey !== "string" || !apiKey.trim() || typeof from !== "string" || !from.trim()) return undefined;
  const origin = configuredOrigin(publicOrigin);

  return async ({ kind, to, locale, code, threadId, mode, idempotencyKey }) => {
    const thread = typeof threadId === "string" && /^[\w-]+$/.test(threadId) ? "/"+ threadId : "";
    const link = origin ? origin + "/#inbox" + thread : null;
    const preferences = origin ? origin + "/#account" : null;
    const { subject, text } = wording(locale, kind, mode, code, link, preferences);
    const body = JSON.stringify({ from: from.trim(), to: [to], subject, text });
    const headers = { authorization: "Bearer " + apiKey.trim(), "content-type": "application/json" };
    if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      let response;
      try {
        response = await fetchImpl(RESEND_ENDPOINT, {
          method: "POST", headers, body, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), redirect: "error"
        });
      } catch {
        if (attempt + 1 < MAX_ATTEMPTS && idempotencyKey) continue;
        throw new Error("Mail transport could not be reached");
      }

      await response.body?.cancel().catch(() => {});
      if (response.ok) return;
      const temporary = response.status === 429 || response.status >= 500;
      if (!temporary || !idempotencyKey || attempt + 1 === MAX_ATTEMPTS) {
        throw new Error("Mail transport rejected delivery");
      }
    }
  };
}
