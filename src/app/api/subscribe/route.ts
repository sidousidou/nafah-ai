/**
 * GET  /api/subscribe  → which channels are ready + whether storage is set up (for the form)
 * POST /api/subscribe  → { name?, site, channel, contact, kinds[], lang, consent:true }
 *   Saves the subscriber and sends a bilingual welcome message.
 */
import { NextResponse, type NextRequest } from "next/server";
import { findSite } from "@/lib/locations";
import { alertsMode, channelStatus, deliverTo } from "@/lib/alerts/send";
import { welcomeMessage } from "@/lib/alerts/compose";
import { appUrl, unsubscribeLink } from "@/lib/appUrl";
import {
  getSubscriber,
  maskContact,
  randomToken,
  saveSubscriber,
  storeConfig,
  subscriberId,
  validateSubscription,
  type Subscriber,
} from "@/lib/subscribers";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    mode: alertsMode(process.env),
    storage: !!storeConfig(process.env),
    channels: channelStatus(process.env),
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {}
  // Simple bot trap: real users never fill the hidden "website" field.
  if (typeof body.website === "string" && body.website) return NextResponse.json({ ok: true });

  const v = validateSubscription(body);
  if (!v.ok) return NextResponse.json({ ok: false, error: v.error }, { status: 400 });

  const env = process.env;
  if (!storeConfig(env)) return NextResponse.json({ ok: false, error: "storage" }, { status: 503 });

  const id = await subscriberId(v.value.channel, v.value.contact, v.value.site);
  const existing = await getSubscriber(id, env).catch(() => null);
  const sub: Subscriber = {
    ...v.value,
    id,
    token: existing?.token ?? randomToken(),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  try {
    await saveSubscriber(sub, env);
  } catch {
    return NextResponse.json({ ok: false, error: "storage" }, { status: 503 });
  }

  const site = findSite(sub.site);
  const link = unsubscribeLink(appUrl(env, req.nextUrl.origin), sub.id, sub.token);
  const welcome = await deliverTo(welcomeMessage(site, sub.kinds, link), { channel: sub.channel, contact: sub.contact }, env);

  return NextResponse.json({
    ok: true,
    updated: !!existing,
    masked: maskContact(sub.contact),
    mode: alertsMode(env),
    welcome: { sent: welcome.ok && welcome.channel !== "mock", error: welcome.ok ? null : welcome.error },
  });
}
