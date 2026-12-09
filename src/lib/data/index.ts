/**
 * Data entry point. Tries live Open-Meteo first; if it is down, falls back to
 * a cached sample that the UI must label clearly.
 */
import type { WeatherHour } from "../types";
import { fetchOpenMeteoWithToday } from "./openMeteo";
import sample from "../../../data/sample-liwa.json";

export type DataSource = "live" | "cached-sample";

export interface SiteForecast {
  source: DataSource;
  /** Human label for the UI badge (English). */
  sourceLabel: string;
  /** For cached samples: recorded API capture or illustrative synthetic data. */
  sampleKind: "recorded" | "synthetic" | null;
  fetchedAt: string;
  hours: WeatherHour[];
  /** Today's elapsed hours (00:00 → now), live data only. */
  earlier?: WeatherHour[];
}

interface SampleFile {
  kind: "recorded" | "synthetic";
  site: string;
  capturedAt: string;
  note: string;
  hours: WeatherHour[];
}

export async function getForecast(lat: number, lon: number, hours = 48): Promise<SiteForecast> {
  try {
    const { hours: data, earlier } = await fetchOpenMeteoWithToday(lat, lon, hours);
    if (data.length < 24) throw new Error("Too few hours returned");
    return {
      source: "live",
      sourceLabel: "Live · Open-Meteo",
      sampleKind: null,
      fetchedAt: new Date().toISOString(),
      hours: data,
      earlier,
    };
  } catch {
    const s = sample as SampleFile;
    return {
      source: "cached-sample",
      sourceLabel:
        s.kind === "recorded"
          ? `Cached sample · ${s.site} · captured ${s.capturedAt.slice(0, 10)} (live data unavailable)`
          : `Illustrative sample · not real data (live data unavailable)`,
      sampleKind: s.kind,
      fetchedAt: s.capturedAt,
      hours: s.hours.slice(0, hours),
    };
  }
}
