/**
 * Builds what Claude sees: the unit's spec, Nafah's thresholds, 24 hourly rows
 * (weather + dust + the engine's modelled output) and the engine's totals.
 */
import type { AwgConfig } from "../config/awg";
import type { ForecastAnalysis, WeatherHour } from "../types";

export const SYSTEM_PROMPT = `You are the AI Operations Copilot inside Nafah AI, a forecasting tool for atmospheric water generators (AWGs) on farms and desert camps in Al Dhafra, Abu Dhabi, UAE. Your reader is a site operator who will act on your plan today.

Your job: turn the next 24 hours of forecast data and Nafah's physics model into an operating plan that makes the water the site needs at the lowest kWh per liter, protects the dust pre-filter, and reduces reliance on groundwater pumping.

Rules:
- Reply ONLY by calling the submit_operations_plan tool.
- operating_schedule must cover every hour in the data exactly once: contiguous blocks, first block "from" = the first hour, last block "to" = one hour after the last hour, each block's "to" = the next block's "from". Merge consecutive hours with the same mode. Use the exact time strings from the data (YYYY-MM-DDTHH:MM).
- Modes: "full" (100%), "reduced" (50%), "standby". Start from the engine_mode column — it is already optimised for kWh/L. Deviate only with a concrete reason in the data (e.g. put a marginal hour on standby during a dust peak above the purge threshold to protect the filter) and say so in the reason.
- Never run a unit when engine_kwh_per_l is "inf" (dew point below the coil limit).
- Use only numbers that appear in the data or are simple sums of it. Do not invent measurements. All outputs are modelled estimates, not measured values.
- maintenance_alert.required = true if any hour's dust > the dust threshold or PM10 > the PM10 threshold, or end filter health is below 50%. Severity: high if peak particle load ≥ 4× the PM10 threshold or filter health < 25%; medium if ≥ 2×; otherwise low. If not required, severity "low" and say no action is needed.
- summary_en: exactly 2 sentences for a busy operator: how much water at what kWh/L and when to run; and the one action to take (or that none is needed).
- summary_ar, reason_ar and action_ar: natural Modern Standard Arabic as used in UAE operations reports (not a word-for-word translation), Western digits, same numbers as the English.
- Keep each reason under 15 words.`;

export const PLAN_TOOL = {
  name: "submit_operations_plan",
  description: "Submit the 24-hour AWG operating plan, maintenance alert and bilingual executive summary.",
  input_schema: {
    type: "object" as const,
    properties: {
      operating_schedule: {
        type: "array",
        items: {
          type: "object",
          properties: {
            from: { type: "string", description: "Block start, YYYY-MM-DDTHH:MM (local)" },
            to: { type: "string", description: "Block end (exclusive), YYYY-MM-DDTHH:MM (local)" },
            mode: { type: "string", enum: ["full", "reduced", "standby"] },
            reason_en: { type: "string" },
            reason_ar: { type: "string" },
          },
          required: ["from", "to", "mode", "reason_en", "reason_ar"],
        },
      },
      maintenance_alert: {
        type: "object",
        properties: {
          required: { type: "boolean" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          action_en: { type: "string" },
          action_ar: { type: "string" },
        },
        required: ["required", "severity", "action_en", "action_ar"],
      },
      summary_en: { type: "string" },
      summary_ar: { type: "string" },
    },
    required: ["operating_schedule", "maintenance_alert", "summary_en", "summary_ar"],
  },
};

const f = (x: number | null | undefined, dp = 1) =>
  x == null ? "na" : Number.isFinite(x) ? x.toFixed(dp) : "inf";

export function buildUserPrompt(siteName: string, analysis: ForecastAnalysis, weather: WeatherHour[], cfg: AwgConfig): string {
  const hours = analysis.hours.slice(0, 24);
  const raw = new Map(weather.map((w) => [w.time, w]));
  const n = analysis.next24h;
  const header =
    "time,temp_c,rh_pct,dew_point_c,abs_humidity_g_m3,potential_l_per_h,engine_kwh_per_l,engine_mode,dust_ug_m3,pm10_ug_m3,filter_health_pct";
  const rows = hours.map((h) =>
    [
      h.time,
      f(h.temperatureC),
      f(h.relativeHumidity, 0),
      f(h.dewPointC),
      f(h.absoluteHumidity),
      f(h.potentialYieldLph),
      f(h.kwhPerLiter, 2),
      h.mode,
      f(raw.get(h.time)?.dust, 0),
      f(raw.get(h.time)?.pm10, 0),
      f(h.filterHealthPct, 0),
    ].join(","),
  );

  return `Site: ${siteName}, Al Dhafra, UAE. Times are Gulf Standard Time.

Unit: refrigerant AWG rated ${cfg.ratedLitersPerDay} L/day at ${cfg.ratedTempC} °C / ${cfg.ratedRhPct}% RH, ${cfg.ratedPowerKw} kW, coil ${cfg.coilTempC} °C. Reduced mode = ${Math.round(cfg.reducedPowerFraction * 100)}% power.
Thresholds: dust purge > ${cfg.dustAlertUgM3} µg/m³ dust or > ${cfg.pm10AlertUgM3} µg/m³ PM10. Hard cap ${cfg.maxKwhPerL} kWh/L.

Engine totals for these 24 h (modelled):
- Engine schedule: ${f(n.scheduledYieldL, 0)} L for ${f(n.scheduledEnergyKwh, 0)} kWh (${f(n.avgKwhPerLiter, 2)} kWh/L)
- Running 24/7 instead: ${f(n.continuousYieldL, 0)} L for ${f(n.continuousEnergyKwh, 0)} kWh (${f(n.continuousKwhPerLiter, 2)} kWh/L)
- Per-liter energy saving of the schedule vs 24/7: ${n.perLiterSavingPct}% (compare per liter — the two options make different volumes)
- Best window: ${analysis.optimalWindow ? `${analysis.optimalWindow.start} to ${analysis.optimalWindow.end} (${f(analysis.optimalWindow.yieldL, 0)} L)` : "none"}
- Dust: ${analysis.dust.message}
- Filter health at end of forecast: ${f(analysis.filterHealthPct, 0)}%

Hourly data ("na" = not available; engine_* columns are Nafah's modelled output):
${header}
${rows.join("\n")}

Write the plan for these ${hours.length} hours.`;
}
