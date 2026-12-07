/**
 * Alert delivery over plain HTTPS (no SDKs): Twilio (SMS or WhatsApp) and
 * Resend (email). ALERTS_MODE=mock (default) delivers nothing and returns a
 * preview, so demos and tests never message real people by accident.
 */
export interface DeliveryResult {
  channel: "mock" | "sms" | "whatsapp" | "email";
  to: string;
  ok: boolean;
  id?: string;
  error?: string;
}

type Env = Record<string, string | undefined>;

export function alertsMode(env: Env): "mock" | "live" {
  return env.ALERTS_MODE === "live" ? "live" : "mock";
}

export async function deliver(msg: { subject: string; text: string }, env: Env, fetchImpl: typeof fetch = fetch): Promise<DeliveryResult[]> {
  if (alertsMode(env) === "mock") {
    return [{ channel: "mock", to: "(not sent — ALERTS_MODE=mock)", ok: true }];
  }
  const results: DeliveryResult[] = [];
  const list = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

  // Twilio: SMS, or WhatsApp when numbers are prefixed "whatsapp:".
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM) {
    for (const to of list(env.ALERT_TO)) {
      const channel = to.startsWith("whatsapp:") ? "whatsapp" : "sms";
      try {
        const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({ From: env.TWILIO_FROM, To: to, Body: msg.text }),
        });
        const body = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
        results.push(res.ok ? { channel, to, ok: true, id: body.sid } : { channel, to, ok: false, error: body.message ?? `HTTP ${res.status}` });
      } catch (e) {
        results.push({ channel, to, ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }
  }

  // Resend: email.
  if (env.RESEND_API_KEY) {
    for (const to of list(env.ALERT_EMAIL_TO)) {
      try {
        const res = await fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: env.ALERT_EMAIL_FROM || "Nafah AI <onboarding@resend.dev>",
            to: [to],
            subject: msg.subject,
            text: msg.text,
          }),
        });
        const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
        results.push(res.ok ? { channel: "email", to, ok: true, id: body.id } : { channel: "email", to, ok: false, error: body.message ?? `HTTP ${res.status}` });
      } catch (e) {
        results.push({ channel: "email", to, ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }
  }

  if (!results.length) results.push({ channel: "mock", to: "(no channel configured)", ok: false, error: "ALERTS_MODE=live but no Twilio or Resend settings" });
  return results;
}

/**
 * Send one message to one subscriber on their chosen channel.
 * Twilio senders: TWILIO_WHATSAPP_FROM / TWILIO_SMS_FROM, or TWILIO_FROM
 * (used for WhatsApp if it starts with "whatsapp:", otherwise for SMS).
 */
export async function deliverTo(
  msg: { subject: string; text: string },
  to: { channel: "whatsapp" | "sms" | "email"; contact: string },
  env: Env,
  fetchImpl: typeof fetch = fetch,
): Promise<DeliveryResult> {
  if (alertsMode(env) === "mock") return { channel: "mock", to: to.contact, ok: true };

  if (to.channel === "email") {
    if (!env.RESEND_API_KEY) return { channel: "email", to: to.contact, ok: false, error: "email is not set up (RESEND_API_KEY)" };
    try {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: env.ALERT_EMAIL_FROM || "Nafah AI <onboarding@resend.dev>", to: [to.contact], subject: msg.subject, text: msg.text }),
      });
      const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      return res.ok ? { channel: "email", to: to.contact, ok: true, id: body.id } : { channel: "email", to: to.contact, ok: false, error: body.message ?? `HTTP ${res.status}` };
    } catch (e) {
      return { channel: "email", to: to.contact, ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }

  const from =
    to.channel === "whatsapp"
      ? env.TWILIO_WHATSAPP_FROM || (env.TWILIO_FROM?.startsWith("whatsapp:") ? env.TWILIO_FROM : undefined)
      : env.TWILIO_SMS_FROM || (env.TWILIO_FROM && !env.TWILIO_FROM.startsWith("whatsapp:") ? env.TWILIO_FROM : undefined);
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !from) {
    return { channel: to.channel, to: to.contact, ok: false, error: `${to.channel} is not set up (Twilio settings)` };
  }
  const toAddr = to.channel === "whatsapp" ? `whatsapp:${to.contact}` : to.contact;
  const fromAddr = to.channel === "whatsapp" && !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from;
  try {
    const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ From: fromAddr, To: toAddr, Body: msg.text }),
    });
    const body = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    return res.ok ? { channel: to.channel, to: to.contact, ok: true, id: body.sid } : { channel: to.channel, to: to.contact, ok: false, error: body.message ?? `HTTP ${res.status}` };
  } catch (e) {
    return { channel: to.channel, to: to.contact, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Which channels are ready to send (for the sign-up form). */
export function channelStatus(env: Env): Record<"whatsapp" | "sms" | "email", boolean> {
  const twilio = !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN);
  return {
    whatsapp: twilio && !!(env.TWILIO_WHATSAPP_FROM || env.TWILIO_FROM?.startsWith("whatsapp:")),
    sms: twilio && !!(env.TWILIO_SMS_FROM || (env.TWILIO_FROM && !env.TWILIO_FROM.startsWith("whatsapp:"))),
    email: !!env.RESEND_API_KEY,
  };
}
