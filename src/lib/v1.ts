/**
 * Public API v1 response — stable, documented in public/openapi.json.
 * `capacity` (L/day) scales liters and kWh linearly; kWh/L and modes are unchanged.
 */
import type { AwgConfig } from "./config/awg";
import type { DataSource } from "./data";
import type { ForecastAnalysis, WeatherHour } from "./types";

export const API_VERSION = "1.0.0";

export interface V1Hour {
  time: string;
  temperature_c: number;
  relative_humidity_pct: number;
  dew_point_c: number;
  absolute_humidity_g_m3: number;
  potential_yield_l_per_h: number;
  kwh_per_liter: number | null;
  mode: "full" | "reduced" | "standby";
  reason: string;
  scheduled_yield_l: number;
  scheduled_energy_kwh: number;
  dust_ug_m3: number | null;
  pm10_ug_m3: number | null;
  pm2_5_ug_m3: number | null;
  dust_alert: boolean;
  filter_health_pct: number;
}

export interface V1Window {
  start: string;
  end: string;
  hours: number;
  yield_l: number;
  avg_kwh_per_liter: number | null;
}

export interface V1Response {
  api_version: string;
  modelled: true;
  disclaimer: string;
  location: { lat: number; lon: number; name: string | null; timezone: "Asia/Dubai" };
  unit: { capacity_l_per_day: number; reference_capacity_l_per_day: number; type: "refrigerant-awg" };
  data_source: { kind: DataSource; provider: "open-meteo"; sample_kind: "recorded" | "synthetic" | null; fetched_at: string };
  generated_at: string;
  next_24h: {
    scheduled_yield_l: number;
    scheduled_energy_kwh: number;
    avg_kwh_per_liter: number | null;
    continuous_kwh_per_liter: number | null;
    per_liter_saving_pct: number;
    efficiency_score: number;
  };
  optimal_window: V1Window | null;
  run_windows: V1Window[];
  dust: {
    alert: boolean;
    severity: "none" | "low" | "medium" | "high";
    first_alert_time: string | null;
    peak_particle_load_ug_m3: number | null;
    message: string;
  };
  hourly: V1Hour[];
}

const fin = (x: number) => (Number.isFinite(x) ? x : null);
const r = (x: number, dp = 2) => Math.round(x * 10 ** dp) / 10 ** dp;

export function buildV1Response(args: {
  lat: number;
  lon: number;
  name: string | null;
  capacity: number;
  analysis: ForecastAnalysis;
  weather: WeatherHour[];
  source: DataSource;
  sampleKind: "recorded" | "synthetic" | null;
  fetchedAt: string;
  cfg: AwgConfig;
  now?: Date;
}): V1Response {
  const { analysis: a, cfg } = args;
  const k = args.capacity / cfg.ratedLitersPerDay;
  const raw = new Map(args.weather.map((w) => [w.time, w]));
  const win = (w: ForecastAnalysis["windows"][number]): V1Window => ({
    start: w.start,
    end: w.end,
    hours: w.hours,
    yield_l: r(w.yieldL * k, 1),
    avg_kwh_per_liter: fin(w.avgKwhPerLiter),
  });

  return {
    api_version: API_VERSION,
    modelled: true,
    disclaimer:
      "All yield, energy and filter values are modelled estimates from forecast weather for a generic refrigerant AWG, not measurements.",
    location: { lat: args.lat, lon: args.lon, name: args.name, timezone: "Asia/Dubai" },
    unit: { capacity_l_per_day: args.capacity, reference_capacity_l_per_day: cfg.ratedLitersPerDay, type: "refrigerant-awg" },
    data_source: { kind: args.source, provider: "open-meteo", sample_kind: args.sampleKind, fetched_at: args.fetchedAt },
    generated_at: (args.now ?? new Date()).toISOString(),
    next_24h: {
      scheduled_yield_l: r(a.next24h.scheduledYieldL * k, 1),
      scheduled_energy_kwh: r(a.next24h.scheduledEnergyKwh * k, 1),
      avg_kwh_per_liter: fin(a.next24h.avgKwhPerLiter),
      continuous_kwh_per_liter: fin(a.next24h.continuousKwhPerLiter),
      per_liter_saving_pct: a.next24h.perLiterSavingPct,
      efficiency_score: a.next24h.efficiencyScore,
    },
    optimal_window: a.optimalWindow ? win(a.optimalWindow) : null,
    run_windows: a.windows.map(win),
    dust: {
      alert: a.dust.required,
      severity: a.dust.severity,
      first_alert_time: a.dust.firstAlertTime,
      peak_particle_load_ug_m3: a.dust.peakParticleLoad,
      message: a.dust.message,
    },
    hourly: a.hours.map((h) => {
      const w = raw.get(h.time);
      return {
        time: h.time,
        temperature_c: h.temperatureC,
        relative_humidity_pct: h.relativeHumidity,
        dew_point_c: h.dewPointC,
        absolute_humidity_g_m3: h.absoluteHumidity,
        potential_yield_l_per_h: r(h.potentialYieldLph * k),
        kwh_per_liter: fin(h.kwhPerLiter),
        mode: h.mode,
        reason: h.reason,
        scheduled_yield_l: r(h.scheduledYieldL * k),
        scheduled_energy_kwh: r(h.scheduledEnergyKwh * k),
        dust_ug_m3: w?.dust ?? null,
        pm10_ug_m3: w?.pm10 ?? null,
        pm2_5_ug_m3: w?.pm25 ?? null,
        dust_alert: h.dustAlert,
        filter_health_pct: h.filterHealthPct,
      };
    }),
  };
}

/** Parse & validate query params. Returns an error string or the parsed values. */
export function parseV1Query(q: URLSearchParams, sites: { id: string; lat: number; lon: number; nameEn: string }[]):
  | { error: string }
  | { lat: number; lon: number; name: string | null; capacity: number; hours: number } {
  const site = q.get("site");
  let lat: number, lon: number, name: string | null = null;
  if (site) {
    const s = sites.find((x) => x.id === site);
    if (!s) return { error: `unknown site '${site}'. Use one of: ${sites.map((x) => x.id).join(", ")}` };
    ({ lat, lon } = s);
    name = s.nameEn;
  } else {
    if (q.get("lat") == null || q.get("lon") == null) return { error: "provide lat & lon, or site" };
    lat = Number(q.get("lat"));
    lon = Number(q.get("lon"));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return { error: "lat and lon must be numbers" };
    if (lat < 22 || lat > 26.5 || lon < 51 || lon > 56.5) return { error: "lat/lon must be inside the UAE (lat 22–26.5, lon 51–56.5)" };
  }
  const capacity = q.get("capacity") == null ? 500 : Number(q.get("capacity"));
  if (!Number.isFinite(capacity) || capacity < 1 || capacity > 100_000) return { error: "capacity must be 1–100000 L/day" };
  const hours = q.get("hours") == null ? 48 : Number(q.get("hours"));
  if (!Number.isInteger(hours) || hours < 1 || hours > 72) return { error: "hours must be an integer 1–72" };
  return { lat, lon, name, capacity, hours };
}
