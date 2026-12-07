/**
 * Public, hardware-agnostic API for IoT sensors and AWG controllers.
 *   GET /api/v1/forecast?lat=23.13&lon=53.78&capacity=500[&hours=48]
 *   GET /api/v1/forecast?site=liwa&capacity=1000
 * Spec: /openapi.json
 */
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { getForecast } from "@/lib/data";
import { analyzeForecast } from "@/lib/engine";
import { SITES } from "@/lib/locations";
import { API_VERSION, buildV1Response, parseV1Query } from "@/lib/v1";

export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(req: NextRequest) {
  const p = parseV1Query(req.nextUrl.searchParams, SITES);
  if ("error" in p) {
    return NextResponse.json({ api_version: API_VERSION, error: p.error }, { status: 400, headers: CORS });
  }

  const forecast = await getForecast(p.lat, p.lon, p.hours);
  const analysis = analyzeForecast(forecast.hours, DEFAULT_AWG);
  const body = buildV1Response({
    lat: p.lat,
    lon: p.lon,
    name: p.name,
    capacity: p.capacity,
    analysis,
    weather: forecast.hours,
    source: forecast.source,
    sampleKind: forecast.sampleKind,
    fetchedAt: forecast.fetchedAt,
    cfg: DEFAULT_AWG,
  });

  return NextResponse.json(body, {
    headers: {
      ...CORS,
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=300",
      "X-Nafah-Data-Source": forecast.source,
    },
  });
}
