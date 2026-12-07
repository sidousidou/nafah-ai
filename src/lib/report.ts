/**
 * Operations & Impact report as CSV (UTF-8 with BOM so Excel shows Arabic).
 * Sections: header, next-24h KPIs, monthly impact, inputs & assumptions, hourly plan.
 */
import type { ApiForecast } from "./api-types";
import { IMPACT_ROWS, type ImpactAssumptions, type ImpactInputs, type ImpactResult } from "./impact";
import { translate, type DictKey, type Lang } from "./i18n";
import { DEFAULT_AWG } from "./config/awg";

export function csvCell(v: unknown): string {
  const s = v == null ? "" : typeof v === "number" ? (Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "") : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildReportCsv(
  data: ApiForecast,
  impact: ImpactResult,
  inputs: ImpactInputs,
  assumptions: ImpactAssumptions,
  lang: Lang,
  now = new Date(),
): string {
  const t = (k: DictKey, v?: Record<string, string | number>) => translate(lang, k, v);
  const site = lang === "ar" ? data.site.nameAr : data.site.nameEn;
  const n = data.analysis.next24h;
  const source = data.source === "live" ? t("sourceLive") : data.sampleKind === "recorded" ? t("sourceRecorded", { date: data.fetchedAt.slice(0, 10) }) : t("sourceSample");
  const rows: unknown[][] = [];

  rows.push([t("reportTitle")]);
  rows.push([site, `${data.site.lat}, ${data.site.lon}`]);
  rows.push([t("reportGenerated", { time: now.toISOString().slice(0, 16).replace("T", " ") + " UTC", source })]);
  rows.push([t("modelledTitle")]);
  rows.push([]);

  rows.push([t("reportKpis", { liters: DEFAULT_AWG.ratedLitersPerDay })]);
  rows.push([t("kpiYield"), n.scheduledYieldL, "L"]);
  rows.push([t("rowKwhl"), n.avgKwhPerLiter, "kWh/L"]);
  rows.push(["24/7 kWh/L", n.continuousKwhPerLiter, "kWh/L"]);
  rows.push([t("kpiSaved", { saved: n.perLiterSavingPct })]);
  rows.push([t("kpiWindow"), data.analysis.optimalWindow ? `${data.analysis.optimalWindow.start} → ${data.analysis.optimalWindow.end}` : t("kpiWindowNone")]);
  rows.push([t("kpiFilter"), data.analysis.filterHealthPct, "%"]);
  rows.push([]);

  rows.push([t("colMetric"), "unit", t("colFarm"), t("colFleet", { units: inputs.units })]);
  for (const r of IMPACT_ROWS) {
    rows.push([t(`row_${r.key}` as DictKey), t(`unit_${r.unit}` as DictKey), impact.perFarm[r.key], impact.fleet[r.key]]);
  }
  rows.push([]);

  rows.push([t("reportAssumptions")]);
  rows.push([t("inUnits"), inputs.units]);
  rows.push([t("inNeed"), inputs.farmDailyNeedL]);
  rows.push([t("inTariff"), inputs.tariffAedPerKwh]);
  rows.push([t("inRating"), inputs.unitRatingLpd]);
  rows.push([t("asDays"), assumptions.daysPerMonth]);
  rows.push([t("asTruckCap"), assumptions.truckCapacityL]);
  rows.push([t("asTruckKm"), assumptions.truckRoundTripKm]);
  rows.push([t("asTruckCo2"), assumptions.truckKgCo2PerKm]);
  rows.push([t("asGrid"), assumptions.gridKgCo2PerKwh]);
  rows.push([]);

  rows.push(["time", "temp_c", "rh_pct", "dew_point_c", "potential_l_per_h", "kwh_per_l", "mode", "scheduled_l", "scheduled_kwh", "dust_ug_m3", "pm10_ug_m3", "filter_health_pct"]);
  for (const h of data.analysis.hours) {
    rows.push([h.time, h.temperatureC, h.relativeHumidity, h.dewPointC, h.potentialYieldLph, h.kwhPerLiter, h.mode, h.scheduledYieldL, h.scheduledEnergyKwh, h.dust, h.pm10, h.filterHealthPct]);
  }

  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
