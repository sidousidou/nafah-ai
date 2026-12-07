/**
 * Dust load & pre-filter health.
 *
 * Particle load = max(PM10, dust) — Open-Meteo's dust field is desert dust
 * near the surface; PM10 also captures local sources. Filter loading assumes
 * the filter only sees air while the unit runs (scaled by power fraction).
 */
import type { AwgConfig } from "../config/awg";
import type { DustAlertSummary, WeatherHour } from "../types";
import { clamp } from "./psychrometrics";

export function particleLoad(h: Pick<WeatherHour, "pm10" | "dust">): number | null {
  const values = [h.pm10, h.dust].filter((v): v is number => v != null && Number.isFinite(v));
  return values.length ? Math.max(...values) : null;
}

export function isDustAlert(h: Pick<WeatherHour, "pm10" | "dust">, cfg: AwgConfig): boolean {
  return (h.dust ?? 0) > cfg.dustAlertUgM3 || (h.pm10 ?? 0) > cfg.pm10AlertUgM3;
}

/** Filter health lost in one hour, percentage points. */
export function filterHealthLoss(loadUgM3: number | null, powerFrac: number, cfg: AwgConfig): number {
  if (loadUgM3 == null || powerFrac <= 0) return 0;
  const grams = loadUgM3 * 1e-6 * cfg.airflowM3PerHour * powerFrac * cfg.filterCaptureFraction;
  return (grams / cfg.filterCapacityGrams) * 100;
}

export function nextFilterHealth(current: number, loss: number): number {
  return clamp(current - loss, 0, 100);
}

export function summarizeDust(
  hours: { time: string; particleLoad: number | null; dustAlert: boolean }[],
  finalFilterHealth: number,
  cfg: AwgConfig,
): DustAlertSummary {
  const loads = hours.map((h) => h.particleLoad).filter((v): v is number => v != null);
  const peak = loads.length ? Math.max(...loads) : null;
  const first = hours.find((h) => h.dustAlert)?.time ?? null;
  const threshold = cfg.pm10AlertUgM3;

  const rank = { none: 0, low: 1, medium: 2, high: 3 } as const;
  let severity: DustAlertSummary["severity"] = "none";
  const raise = (s: DustAlertSummary["severity"]) => {
    if (rank[s] > rank[severity]) severity = s;
  };
  if (first) {
    raise("low");
    if (peak != null && peak >= 2 * threshold) raise("medium");
    if (peak != null && peak >= 4 * threshold) raise("high");
  }
  if (finalFilterHealth < 50) raise("medium");
  if (finalFilterHealth < 25) raise("high");

  const required = severity !== "none";
  let message = "Air is clean enough — no filter action needed.";
  if (first) {
    message = `High Dust Load — Schedule Air Filter Purge (from ${first}, peak ${Math.round(peak ?? 0)} µg/m³).`;
  } else if (required) {
    message = `Filter health down to ${Math.round(finalFilterHealth)}% — schedule a pre-filter clean.`;
  }
  return { required, severity, firstAlertTime: first, peakParticleLoad: peak, message };
}
