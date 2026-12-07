/**
 * GET /api/cron/alerts — run by Vercel Cron (see vercel.json) at 05:00 and
 * 17:00 GST. For each site in ALERT_SITES it looks 12 h ahead and sends one
 * bilingual digest if there is a dust alert or a worthwhile run window.
 *
 * Auth: Vercel sends "Authorization: Bearer $CRON_SECRET". Manual test:
 *   curl -H "Authorization: Bearer $CRON_SECRET" "https://<app>/api/cron/alerts?dryRun=1"
 */
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { getForecast } from "@/lib/data";
import { analyzeForecast } from "@/lib/engine";
import { SITES } from "@/lib/locations";
import { composeMessage, detectAlerts, DEFAULT_ALERT_OPTIONS } from "@/lib/alerts/compose";
import { deliver, type DeliveryResult } from "@/lib/alerts/send";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (secret ? auth !== `Bearer ${secret}` : process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "unauthorized (set CRON_SECRET)" }, { status: 401 });
  }

  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const ids = (process.env.ALERT_SITES || "liwa").split(",").map((s) => s.trim());
  const capacity = Number(process.env.ALERT_UNIT_CAPACITY_LPD || DEFAULT_AWG.ratedLitersPerDay);
  const env = dryRun ? { ...process.env, ALERTS_MODE: "mock" } : process.env;

  const report: {
    site: string;
    source: string;
    alerts: ReturnType<typeof detectAlerts>;
    message: { subject: string; text: string } | null;
    delivery: DeliveryResult[];
  }[] = [];

  for (const id of ids) {
    const site = SITES.find((s) => s.id === id);
    if (!site) continue;
    const forecast = await getForecast(site.lat, site.lon, 24);
    // Never alert operators from sample data.
    if (forecast.source !== "live" && !dryRun) {
      report.push({ site: id, source: forecast.source, alerts: [], message: null, delivery: [] });
      continue;
    }
    const analysis = analyzeForecast(forecast.hours, DEFAULT_AWG);
    const alerts = detectAlerts(analysis, { ...DEFAULT_ALERT_OPTIONS, capacityScale: capacity / DEFAULT_AWG.ratedLitersPerDay });
    const message = composeMessage(site, alerts);
    const delivery = message ? await deliver(message, env) : [];
    report.push({ site: id, source: forecast.source, alerts, message, delivery });
  }

  return NextResponse.json({ ranAt: new Date().toISOString(), dryRun, sites: report });
}
