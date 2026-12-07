import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AWG as cfg } from "./config/awg";
import { DEFAULT_ASSUMPTIONS as A, DEFAULT_INPUTS, clampInputs, computeImpact } from "./impact";

const basis = { scheduledYieldL: 76.2, avgKwhPerLiter: 1.436, continuousKwhPerLiter: 1.599 };
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("need above output: everything made is delivered, no surplus", () => {
  const r = computeImpact(basis, { ...DEFAULT_INPUTS, units: 1, farmDailyNeedL: 300 }, A, cfg);
  near(r.perFarm.groundwaterOffsetL, 76.2 * 30);
  near(r.perFarm.surplusL, 0);
  near(r.perFarm.needCoveragePct, (76.2 / 300) * 100);
});

test("need below output: delivery capped at need, rest is surplus", () => {
  const r = computeImpact(basis, { ...DEFAULT_INPUTS, units: 1, farmDailyNeedL: 50 }, A, cfg);
  near(r.perFarm.groundwaterOffsetL, 50 * 30);
  near(r.perFarm.surplusL, 26.2 * 30, 1e-6);
  near(r.perFarm.needCoveragePct, 100);
});

test("energy saving compares the same liters (per-liter difference)", () => {
  const r = computeImpact(basis, { ...DEFAULT_INPUTS, units: 1 }, A, cfg);
  const delivered = 76.2 * 30;
  near(r.perFarm.energySavedKwh, delivered * (1.599 - 1.436), 1e-6);
  near(r.perFarm.costSavedAed, r.perFarm.energySavedKwh * 0.3, 1e-9);
  near(r.perFarm.schedulingCo2AvoidedKg, r.perFarm.energySavedKwh * 0.4, 1e-9);
});

test("fleet scales sums by units, keeps coverage %", () => {
  const one = computeImpact(basis, { ...DEFAULT_INPUTS, units: 1 }, A, cfg);
  const ten = computeImpact(basis, { ...DEFAULT_INPUTS, units: 10 }, A, cfg);
  near(ten.fleet.groundwaterOffsetL, one.perFarm.groundwaterOffsetL * 10, 1e-6);
  near(ten.fleet.needCoveragePct, one.perFarm.needCoveragePct);
});

test("unit rating scales output (1000 L/day unit makes twice the water)", () => {
  const r = computeImpact(basis, { ...DEFAULT_INPUTS, units: 1, unitRatingLpd: 1000, farmDailyNeedL: 10_000 }, A, cfg);
  near(r.perFarm.groundwaterOffsetL, 76.2 * 2 * 30, 1e-6);
});

test("truck trips and CO₂", () => {
  const r = computeImpact(basis, { ...DEFAULT_INPUTS, units: 1 }, A, cfg);
  near(r.perFarm.truckTripsAvoided, (76.2 * 30) / 10_000);
  near(r.perFarm.truckCo2AvoidedKg, r.perFarm.truckTripsAvoided * 120 * 1.0, 1e-9);
});

test("no water (dry air) gives zeros, not NaN", () => {
  const r = computeImpact({ scheduledYieldL: 0, avgKwhPerLiter: null, continuousKwhPerLiter: null }, DEFAULT_INPUTS, A, cfg);
  for (const v of Object.values(r.fleet)) assert.ok(Number.isFinite(v) && v >= 0);
  assert.equal(r.energyCostPerLiterAed, null);
});

test("inputs are clamped to the allowed ranges", () => {
  const c = clampInputs({ units: 99, farmDailyNeedL: -5, tariffAedPerKwh: NaN, unitRatingLpd: 500 });
  assert.equal(c.units, 50);
  assert.equal(c.farmDailyNeedL, 1);
  assert.equal(c.tariffAedPerKwh, DEFAULT_INPUTS.tariffAedPerKwh);
});

// --- CSV report ---
import { buildReportCsv, csvCell } from "./report";
import { analyzeForecast } from "./engine/analyze";
import { toJsonSafe, type ApiForecast } from "./api-types";
import sample from "../../data/sample-liwa.json";

test("csvCell escapes commas, quotes and newlines; drops non-finite", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell(Infinity), "");
  assert.equal(csvCell(1.23456), "1.23");
});

test("CSV report has BOM, all impact rows and 48 hourly rows, in both languages", () => {
  const hours = (sample as { hours: never[] }).hours;
  const analysis = analyzeForecast(hours, cfg);
  const data = toJsonSafe({
    site: { id: "liwa", nameEn: "Liwa Oasis", nameAr: "واحة ليوا", lat: 23.13, lon: 53.78, zone: "inland" },
    source: "cached-sample",
    sourceLabel: "x",
    sampleKind: "synthetic",
    fetchedAt: "2026-12-07T00:00:00Z",
    analysis: { ...analysis, hours: analysis.hours.map((h, i) => ({ ...h, pm10: hours[i]["pm10"], dust: hours[i]["dust"] })) },
  }) as unknown as ApiForecast;
  const impact = computeImpact(data.analysis.next24h, DEFAULT_INPUTS, A, cfg);
  for (const lang of ["en", "ar"] as const) {
    const csv = buildReportCsv(data, impact, DEFAULT_INPUTS, A, lang, new Date("2026-12-07T10:00:00Z"));
    assert.ok(csv.startsWith("﻿"));
    const lines = csv.trim().split("\r\n");
    assert.equal(lines.filter((l) => /^2026-12-0\dT\d\d:00,/.test(l)).length, 48);
    assert.ok(!csv.includes("{"), "no unfilled placeholders");
    if (lang === "ar") assert.match(csv, /مياه جوفية لم تُضخ/);
  }
});
