/**
 * Alert subscribers: validation + storage in Upstash Redis via its REST API
 * (no extra packages). Vercel's Upstash integration injects KV_REST_API_URL /
 * KV_REST_API_TOKEN; UPSTASH_REDIS_REST_URL / _TOKEN also work.
 */
export type Channel = "whatsapp" | "sms" | "email";
export type AlertKind = "dust" | "window";

export interface Subscriber {
  id: string;
  /** Secret for the unsubscribe link. */
  token: string;
  name: string;
  site: string;
  channel: Channel;
  /** E.164 phone (+9715...) or lower-case email. */
  contact: string;
  kinds: AlertKind[];
  lang: "en" | "ar";
  createdAt: string;
}

export interface SubscribeInput {
  name?: unknown;
  site?: unknown;
  channel?: unknown;
  contact?: unknown;
  kinds?: unknown;
  lang?: unknown;
  consent?: unknown;
}

const SITE_IDS = ["liwa", "madinat-zayed", "ruwais", "al-sila"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Normalise a phone number to E.164. Accepts spaces, dashes, 00 prefix and UAE local 05x numbers. */
export function normalizePhone(raw: string): string | null {
  let s = raw.replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (/^05\d{8}$/.test(s)) s = "+971" + s.slice(1); // UAE mobile written locally
  if (!/^\+\d{8,15}$/.test(s)) return null;
  return s;
}

export function validateSubscription(
  input: SubscribeInput,
): { ok: true; value: Omit<Subscriber, "id" | "token" | "createdAt"> } | { ok: false; error: string } {
  if (input.consent !== true) return { ok: false, error: "consent" };
  const site = typeof input.site === "string" && SITE_IDS.includes(input.site) ? input.site : null;
  if (!site) return { ok: false, error: "site" };
  const channel = input.channel === "whatsapp" || input.channel === "sms" || input.channel === "email" ? input.channel : null;
  if (!channel) return { ok: false, error: "channel" };
  const rawContact = typeof input.contact === "string" ? input.contact.trim() : "";
  let contact: string | null;
  if (channel === "email") contact = EMAIL_RE.test(rawContact) && rawContact.length <= 254 ? rawContact.toLowerCase() : null;
  else contact = normalizePhone(rawContact);
  if (!contact) return { ok: false, error: channel === "email" ? "email" : "phone" };
  const kinds = Array.isArray(input.kinds) ? (input.kinds.filter((k) => k === "dust" || k === "window") as AlertKind[]) : [];
  if (!kinds.length) return { ok: false, error: "kinds" };
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 60) : "";
  const lang = input.lang === "ar" ? "ar" : "en";
  return { ok: true, value: { name, site, channel, contact, kinds: [...new Set(kinds)], lang } };
}

/** Stable id per channel+contact+site, so re-subscribing updates instead of duplicating. */
export async function subscriberId(channel: string, contact: string, site: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${channel}|${contact}|${site}`));
  return [...new Uint8Array(d)].slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(): string {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------------- storage ----------------

type Env = Record<string, string | undefined>;
const KEY = "nafah:subscribers";

export function storeConfig(env: Env): { url: string; token: string } | null {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

async function redis(cfg: { url: string; token: string }, command: (string | number)[], fetchImpl: typeof fetch): Promise<unknown> {
  const res = await fetchImpl(cfg.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const body = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
  if (!res.ok || body.error) throw new Error(body.error ?? `Redis HTTP ${res.status}`);
  return body.result;
}

export async function saveSubscriber(s: Subscriber, env: Env, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const cfg = storeConfig(env);
  if (!cfg) return false;
  await redis(cfg, ["HSET", KEY, s.id, JSON.stringify(s)], fetchImpl);
  return true;
}

export async function getSubscriber(id: string, env: Env, fetchImpl: typeof fetch = fetch): Promise<Subscriber | null> {
  const cfg = storeConfig(env);
  if (!cfg) return null;
  const raw = await redis(cfg, ["HGET", KEY, id], fetchImpl);
  return typeof raw === "string" ? (JSON.parse(raw) as Subscriber) : null;
}

export async function listSubscribers(env: Env, fetchImpl: typeof fetch = fetch): Promise<Subscriber[]> {
  const cfg = storeConfig(env);
  if (!cfg) return [];
  const flat = (await redis(cfg, ["HGETALL", KEY], fetchImpl)) as string[] | null;
  const out: Subscriber[] = [];
  for (let i = 1; flat && i < flat.length; i += 2) {
    try {
      out.push(JSON.parse(flat[i]) as Subscriber);
    } catch {}
  }
  return out;
}

export async function removeSubscriber(id: string, env: Env, fetchImpl: typeof fetch = fetch): Promise<void> {
  const cfg = storeConfig(env);
  if (cfg) await redis(cfg, ["HDEL", KEY, id], fetchImpl);
}

/** Shown to people: +971 50 *** 4567 / s***@gmail.com */
export function maskContact(contact: string): string {
  if (contact.includes("@")) {
    const [u, d] = contact.split("@");
    return `${u.slice(0, 1)}***@${d}`;
  }
  return contact.length > 7 ? `${contact.slice(0, 6)} *** ${contact.slice(-4)}` : "***";
}
