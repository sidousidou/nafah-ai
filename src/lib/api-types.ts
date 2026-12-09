/**
 * JSON shapes returned by /api/forecast. JSON has no Infinity, so every
 * kWh/L that can be infinite (no water forms) is sent as null.
 */
import type { DataSource } from "./data";
import type { DustAlertSummary, ForecastAnalysis, HarvestWindow, HourlyEstimate } from "./types";

type Nullable<T, K extends keyof T> = Omit<T, K> & { [P in K]: number | null };

export type ApiHour = Nullable<HourlyEstimate, "kwhPerLiter"> & {
  pm10: number | null;
  dust: number | null;
};
export type ApiWindow = Nullable<HarvestWindow, "avgKwhPerLiter">;

export interface ApiForecast {
  site: { id: string; nameEn: string; nameAr: string; lat: number; lon: number; zone: string };
  source: DataSource;
  sourceLabel: string;
  sampleKind: "recorded" | "synthetic" | null;
  fetchedAt: string;
  analysis: {
    hours: ApiHour[];
    next24h: Nullable<ForecastAnalysis["next24h"], "avgKwhPerLiter">;
    optimalWindow: ApiWindow | null;
    windows: ApiWindow[];
    dust: DustAlertSummary;
    filterHealthPct: number;
  };
  /** Today's elapsed hours (00:00 → now), modelled from the same live data. */
  earlier?: {
    time: string;
    potentialYieldLph: number;
    relativeHumidity: number;
    dewPointC: number;
    temperatureC: number;
    pm10: number | null;
    dust: number | null;
  }[];
}

/** Replace non-finite numbers with null (deep), for JSON. */
export function toJsonSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "number" && !Number.isFinite(v) ? null : v)));
}
