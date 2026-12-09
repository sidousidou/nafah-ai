/**
 * Open-Meteo data source (no API key). Weather + air quality are fetched in
 * parallel and merged by timestamp. All times are Asia/Dubai local.
 *
 * Other providers (OpenWeatherMap, IQAir) can be added as sibling modules that
 * return the same WeatherHour[] shape — see ./index.ts.
 */
import type { WeatherHour } from "../types";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const TIMEZONE = "Asia/Dubai";

interface ForecastResponse {
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    relative_humidity_2m: (number | null)[];
    dew_point_2m: (number | null)[];
  };
}

interface AirResponse {
  hourly: {
    time: string[];
    pm10: (number | null)[];
    pm2_5: (number | null)[];
    dust: (number | null)[];
  };
}

export function forecastUrl(lat: number, lon: number, days = 3): string {
  const p = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: "temperature_2m,relative_humidity_2m,dew_point_2m",
    forecast_days: String(days),
    timezone: TIMEZONE,
  });
  return `${FORECAST_URL}?${p}`;
}

export function airQualityUrl(lat: number, lon: number, days = 3): string {
  const p = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: "pm10,pm2_5,dust",
    forecast_days: String(days),
    timezone: TIMEZONE,
  });
  return `${AIR_URL}?${p}`;
}

/** Merge the two Open-Meteo responses into WeatherHour[] (weather drives the timeline). */
export function mergeOpenMeteo(forecast: ForecastResponse, air: AirResponse | null): WeatherHour[] {
  const airIndex = new Map<string, number>();
  air?.hourly.time.forEach((t, i) => airIndex.set(t, i));
  const out: WeatherHour[] = [];
  forecast.hourly.time.forEach((time, i) => {
    const t = forecast.hourly.temperature_2m[i];
    const rh = forecast.hourly.relative_humidity_2m[i];
    const td = forecast.hourly.dew_point_2m[i];
    if (t == null || rh == null || td == null) return;
    const j = airIndex.get(time);
    out.push({
      time,
      temperatureC: t,
      relativeHumidity: rh,
      dewPointC: td,
      pm10: j != null ? air!.hourly.pm10[j] ?? null : null,
      pm25: j != null ? air!.hourly.pm2_5[j] ?? null : null,
      dust: j != null ? air!.hourly.dust[j] ?? null : null,
    });
  });
  return out;
}

/**
 * Fetch 48+ hours starting at the current local hour.
 * Air quality failing is non-fatal (dust fields become null).
 */
export async function fetchOpenMeteo(lat: number, lon: number, hours = 48): Promise<WeatherHour[]> {
  return (await fetchOpenMeteoWithToday(lat, lon, hours)).hours;
}

/** Same as fetchOpenMeteo, plus today's already-elapsed hours (00:00 → now, Asia/Dubai). */
export async function fetchOpenMeteoWithToday(
  lat: number,
  lon: number,
  hours = 48,
): Promise<{ hours: WeatherHour[]; earlier: WeatherHour[] }> {
  const [fRes, aRes] = await Promise.allSettled([
    fetch(forecastUrl(lat, lon), { next: { revalidate: 900 } } as RequestInit),
    fetch(airQualityUrl(lat, lon), { next: { revalidate: 900 } } as RequestInit),
  ]);
  if (fRes.status !== "fulfilled" || !fRes.value.ok) {
    throw new Error("Open-Meteo forecast unavailable");
  }
  const forecast = (await fRes.value.json()) as ForecastResponse;
  let air: AirResponse | null = null;
  if (aRes.status === "fulfilled" && aRes.value.ok) {
    air = (await aRes.value.json()) as AirResponse;
  }
  const merged = mergeOpenMeteo(forecast, air);
  const upcoming = sliceFromNow(merged, hours);
  const first = upcoming[0]?.time ?? "";
  const dayStart = first.slice(0, 10) + "T00:00";
  const earlier = merged.filter((h) => h.time >= dayStart && h.time < first);
  return { hours: upcoming, earlier };
}

/** Drop past hours (Asia/Dubai = UTC+4, no DST) and keep the next `hours`. */
export function sliceFromNow(series: WeatherHour[], hours: number, now = new Date()): WeatherHour[] {
  const dubai = new Date(now.getTime() + 4 * 3600_000);
  const currentHour = dubai.toISOString().slice(0, 13) + ":00";
  const start = series.findIndex((h) => h.time >= currentHour);
  return series.slice(start === -1 ? 0 : start, (start === -1 ? 0 : start) + hours);
}
