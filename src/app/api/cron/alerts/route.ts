/**
 * GET /api/cron/alerts — run by Vercel Cron (vercel.json) at 05:00 and 17:00 GST.
 * For every site that has subscribers (plus ALERT_SITES / ALERT_TO fixed
 * recipients), it looks 12 h ahead and messages each subscriber only the
 * alert kinds they chose, with an unsubscribe link.
 *
 * Auth: Vercel sends "Authorization: Bearer $CRON_SECRET". Preview without sending:
 *   curl -H "Authorization: Bearer $CRON_SECRET" "https://<app>/api/cron/alerts?dryRun=1"
 */
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { getForecast } from "@/lib/data";
import { analyzeForecast } from "@/lib/engine";
import { SITES } from "@/lib/locations";
import { composeForSubscriber, composeMessage, detectAlerts, DEFAULT_ALERT_OPTIONS } from "@/lib/alerts/compose";
import { deliver, deliverTo, type DeliveryResult } from "@/lib/alerts/send";
import { listSubscribers, maskContact } from "@/lib/subscribers";
import { appUrl, unsubscribeLink } from "@/lib/appUrl";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (secret ? auth !== `Bearer ${secret}` : process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "unauthorized (set CRON_SECRET)" }, { status: 401 });
  }

  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const env = dryRun ? { ...process.env, ALERTS_MODE: "mock" } : process.env;
  const capacity = Number(process.env.ALERT_UNIT_CAPACITY_LPD || DEFAULT_AWG.ratedLitersPerDay);
  const subscribers = await listSubscribers(process.env).catch(() => []);
  const fixedSites = (process.env.ALERT_SITES || "").split(",").map((s) => s.trim()).filter(Boolean);
  const siteIds = [...new Set([...subscribers.map((s) => s.site), ...(process.env.ALERT_TO || process.env.ALERT_EMAIL_TO ? fixedSites : [])])];
  const base = appUrl(process.env, req.nextUrl.origin);

  const report: { site: string; source: string; alerts: number; sent: { to: string; channel: string; ok: boolean; error?: string }[] }[] = [];

  for (const id of siteIds) {
    const site = SITES.find((s) => s.id === id);
    if (!site) continue;
    const forecast = await getForecast(site.lat, site.lon, 24);
    if (forecast.source !== "live" && !dryRun) {
      report.push({ site: id, source: forecast.source, alerts: 0, sent: [] }); // never alert from sample data
      continue;
    }
    const analysis = analyzeForecast(forecast.hours, DEFAULT_AWG);
    const items = detectAlerts(analysis, { ...DEFAULT_ALERT_OPTIONS, capacityScale: capacity / DEFAULT_AWG.ratedLitersPerDay });
    const sent: (typeof report)[number]["sent"] = [];

    for (const sub of subscribers.filter((s) => s.site === id)) {
      const msg = composeForSubscriber(site, items, sub.kinds, unsubscribeLink(base, sub.id, sub.token));
      if (!msg) continue;
      const r: DeliveryResult = await deliverTo(msg, sub, env);
      sent.push({ to: maskContact(sub.contact), channel: r.channel, ok: r.ok, error: r.error });
    }

    if (fixedSites.includes(id)) {
      const msg = composeMessage(site, items);
      if (msg) for (const r of await deliver(msg, env)) sent.push({ to: r.to.includes("@") || r.to.startsWith("+") || r.to.startsWith("whatsapp:") ? maskContact(r.to.replace("whatsapp:", "")) : r.to, channel: r.channel, ok: r.ok, error: r.error });
    }
    report.push({ site: id, source: forecast.source, alerts: items.length, sent });
  }

  return NextResponse.json({ ranAt: new Date().toISOString(), dryRun, subscribers: subscribers.length, sites: report });
}
