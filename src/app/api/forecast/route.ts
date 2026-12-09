/**
 * GET /api/forecast?site=liwa            (preset site)
 * GET /api/forecast?lat=23.1&lon=53.8    (custom point inside the UAE)
 *
 * Returns the merged 48 h forecast plus the engine's modelled analysis.
 */
import { NextResponse, type NextRequest } from "next/server";
import { getForecast } from "@/lib/data";
import { analyzeForecast, estimateHours } from "@/lib/engine";
import { findSite } from "@/lib/locations";
import { toJsonSafe, type ApiForecast } from "@/lib/api-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const lat = q.get("lat");
  const lon = q.get("lon");

  let site = findSite(q.get("site"));
  if (lat != null && lon != null) {
    const la = Number(lat);
    const lo = Number(lon);
    // Keep custom points to the UAE/region so the model's assumptions hold.
    if (!Number.isFinite(la) || !Number.isFinite(lo) || la < 22 || la > 26.5 || lo < 51 || lo > 56.5) {
      return NextResponse.json({ error: "lat/lon must be inside the UAE (lat 22–26.5, lon 51–56.5)" }, { status: 400 });
    }
    site = { id: "custom", nameEn: `Custom (${la.toFixed(2)}, ${lo.toFixed(2)})`, nameAr: `موقع مخصص (${la.toFixed(2)}، ${lo.toFixed(2)})`, lat: la, lon: lo, zone: "inland" };
  }

  const forecast = await getForecast(site.lat, site.lon, 48);
  const analysis = analyzeForecast(forecast.hours);
  const weatherByTime = new Map(forecast.hours.map((h) => [h.time, h]));

  const body: ApiForecast = toJsonSafe({
    site,
    source: forecast.source,
    sourceLabel: forecast.sourceLabel,
    sampleKind: forecast.sampleKind,
    fetchedAt: forecast.fetchedAt,
    analysis: {
      ...analysis,
      hours: analysis.hours.map((h) => ({
        ...h,
        pm10: weatherByTime.get(h.time)?.pm10 ?? null,
        dust: weatherByTime.get(h.time)?.dust ?? null,
      })),
    },
    // Today's elapsed hours, so charts can show the whole day with a "now" marker.
    earlier: estimateHours(forecast.earlier ?? []).map((h, i) => ({
      time: h.time,
      potentialYieldLph: h.potentialYieldLph,
      relativeHumidity: h.relativeHumidity,
      dewPointC: h.dewPointC,
      temperatureC: h.temperatureC,
      pm10: forecast.earlier![i]?.pm10 ?? null,
      dust: forecast.earlier![i]?.dust ?? null,
    })),
  }) as unknown as ApiForecast;

  return NextResponse.json(body, { headers: { "Cache-Control": "s-maxage=900, stale-while-revalidate=300" } });
}
