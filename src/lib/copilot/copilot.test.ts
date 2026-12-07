import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AWG as cfg } from "../config/awg";
import { analyzeForecast, addHours } from "../engine/analyze";
import { dewPoint } from "../engine/psychrometrics";
import type { WeatherHour } from "../types";
import { checkCoverage, mergeBlocks, rulePlan, runsWhenImpossible } from "./fallback";
import { buildUserPrompt } from "./prompt";
import { ALL_KEYS, translate } from "../i18n";
import type { CopilotPlan } from "./types";

const site = { nameEn: "Liwa Oasis", nameAr: "واحة ليوا" };

function day(opts: { dustPeak?: number; veryDryFrom?: number } = {}): WeatherHour[] {
  return Array.from({ length: 24 }, (_, i) => {
    const time = addHours("2026-12-07T00:00", i);
    const dry = i >= 11 && i <= 16;
    const veryDry = opts.veryDryFrom != null && i >= opts.veryDryFrom;
    const t = dry ? 27 : 17;
    const rh = veryDry ? 12 : dry ? 32 : 76;
    const dust = opts.dustPeak && i >= 14 && i <= 18 ? opts.dustPeak : 30;
    return { time, temperatureC: t, relativeHumidity: rh, dewPointC: dewPoint(t, rh), pm10: dust, pm25: 10, dust };
  });
}

test("rule plan covers all 24 hours with contiguous blocks", () => {
  const a = analyzeForecast(day(), cfg);
  const plan = rulePlan(a, site, cfg);
  assert.equal(checkCoverage(plan, a.hours.map((h) => h.time)), null);
  assert.ok(plan.operating_schedule.length >= 2);
  assert.ok(plan.summary_en.length > 20 && plan.summary_ar.length > 20);
  assert.match(plan.summary_ar, /[؀-ۿ]/, "Arabic summary should contain Arabic script");
  assert.equal(plan.maintenance_alert.required, false);
});

test("rule plan flags dust maintenance with severity", () => {
  const a = analyzeForecast(day({ dustPeak: 450 }), cfg);
  const plan = rulePlan(a, site, cfg);
  assert.equal(plan.maintenance_alert.required, true);
  assert.equal(plan.maintenance_alert.severity, "high");
  assert.match(plan.maintenance_alert.action_en, /450/);
});

test("mergeBlocks merges same-mode runs and keeps bilingual reasons", () => {
  const a = analyzeForecast(day(), cfg);
  const blocks = mergeBlocks(a.hours, cfg);
  for (let i = 1; i < blocks.length; i++) assert.notEqual(blocks[i].mode, blocks[i - 1].mode);
  assert.ok(blocks.every((b) => b.reason_en && b.reason_ar && !b.reason_en.includes("{")));
});

test("checkCoverage rejects gaps, wrong start and wrong end", () => {
  const a = analyzeForecast(day(), cfg);
  const times = a.hours.map((h) => h.time);
  const good = rulePlan(a, site, cfg);
  const clone = (): CopilotPlan => JSON.parse(JSON.stringify(good));

  const gap = clone();
  gap.operating_schedule[1].from = addHours(gap.operating_schedule[1].from, 1);
  assert.match(checkCoverage(gap, times) ?? "", /gap|from ≥ to/);

  const late = clone();
  late.operating_schedule[0].from = times[1];
  assert.match(checkCoverage(late, times) ?? "", /starts/);

  const short = clone();
  short.operating_schedule[short.operating_schedule.length - 1].to = times[23];
  assert.match(checkCoverage(short, times) ?? "", /ends/);
});

test("runsWhenImpossible catches running below the coil limit", () => {
  const a = analyzeForecast(day({ veryDryFrom: 20 }), cfg); // RH 12% at 17 °C → Td < 5 °C
  assert.ok(a.hours.some((h) => h.reasonCode === "coil-limit"));
  const plan = rulePlan(a, site, cfg);
  assert.equal(runsWhenImpossible(plan, a.hours), false);
  plan.operating_schedule = [{ from: a.hours[0].time, to: addHours(a.hours[23].time, 1), mode: "full", reason_en: "x", reason_ar: "x" }];
  assert.equal(runsWhenImpossible(plan, a.hours), true);
});

test("prompt has a header and exactly 24 data rows with raw dust", () => {
  const w = day({ dustPeak: 300 });
  const a = analyzeForecast(w, cfg);
  const p = buildUserPrompt("Liwa Oasis", a, w, cfg);
  const rows = p.split("\n").filter((l) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2},/.test(l));
  assert.equal(rows.length, 24);
  assert.ok(rows.some((r) => r.split(",")[8] === "300"), "dust column should carry raw dust");
});

test("Arabic dictionary has every key, non-empty, with the same placeholders", () => {
  for (const k of ALL_KEYS) {
    const en = translate("en", k);
    const ar = translate("ar", k);
    assert.ok(ar.length > 0, `missing ar for ${k}`);
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    assert.equal(ph(ar), ph(en), `placeholder mismatch for ${k}`);
  }
});
