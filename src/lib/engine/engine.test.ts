import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AWG as cfg } from "../config/awg";
import type { WeatherHour } from "../types";
import {
  absoluteHumidity,
  dewPoint,
  saturationVaporPressureHpa,
} from "./psychrometrics";
import {
  chooseMode,
  efficiencyScore,
  kwhPerLiter,
  potentialYieldLph,
  powerDrawKw,
  ratedLitersPerHour,
  temperatureFactor,
} from "./yield";
import { filterHealthLoss, isDustAlert, particleLoad, summarizeDust } from "./dust";
import { addHours, analyzeForecast, findWindows } from "./analyze";

const near = (a: number, b: number, tol: number, msg?: string) =>
  assert.ok(Math.abs(a - b) <= tol, msg ?? `${a} not within ${tol} of ${b}`);

const hour = (time: string, t: number, rh: number, extra: Partial<WeatherHour> = {}): WeatherHour => ({
  time,
  temperatureC: t,
  relativeHumidity: rh,
  dewPointC: dewPoint(t, rh),
  pm10: 40,
  pm25: 12,
  dust: 30,
  ...extra,
});

// --- Psychrometrics: check against published reference values ---
test("saturation vapour pressure matches reference tables", () => {
  near(saturationVaporPressureHpa(0), 6.112, 0.01);
  near(saturationVaporPressureHpa(20), 23.37, 0.1);
  near(saturationVaporPressureHpa(30), 42.43, 0.3);
});

test("absolute humidity matches reference values", () => {
  near(absoluteHumidity(30, 100), 30.4, 0.3); // saturated air at 30 °C ≈ 30.4 g/m³
  near(absoluteHumidity(20, 50), 8.65, 0.1);
});

test("dew point round-trips through RH", () => {
  near(dewPoint(30, 50), 18.4, 0.2);
  near(dewPoint(25, 100), 25, 0.01);
});

// --- Yield model ---
test("rating point reproduces rated output and ~0.35 kWh/L", () => {
  const td = dewPoint(cfg.ratedTempC, cfg.ratedRhPct);
  const y = potentialYieldLph(cfg.ratedTempC, cfg.ratedRhPct, td, cfg);
  near(y, ratedLitersPerHour(cfg), 0.01);
  near(kwhPerLiter(y, powerDrawKw(cfg.ratedTempC, cfg)), 0.35, 0.01);
});

test("condensation gate: dew point below coil limit gives zero water", () => {
  const y = potentialYieldLph(35, 15, dewPoint(35, 15), cfg); // Td ≈ 4.5 °C
  assert.equal(y, 0);
  assert.equal(kwhPerLiter(y, 7), Number.POSITIVE_INFINITY);
  assert.equal(chooseMode(dewPoint(35, 15), Infinity, Infinity, cfg).mode, "standby");
});

test("yield rises with humidity at fixed temperature", () => {
  const at = (rh: number) => potentialYieldLph(30, rh, dewPoint(30, rh), cfg);
  assert.ok(at(30) < at(45) && at(45) < at(60) && at(60) <= at(80));
});

test("kWh/L spikes below 30% RH (dry-hour penalty)", () => {
  const kwh = (rh: number) => kwhPerLiter(potentialYieldLph(30, rh, dewPoint(30, rh), cfg), powerDrawKw(30, cfg));
  assert.ok(kwh(25) > 2 * kwh(45), `25%: ${kwh(25)}, 45%: ${kwh(45)}`);
  assert.equal(chooseMode(dewPoint(30, 25), kwh(25), kwh(50), cfg).mode, "standby");
  assert.equal(chooseMode(dewPoint(30, 50), kwh(50), kwh(50), cfg).mode, "full");
});

test("output is capped in very humid air", () => {
  const y = potentialYieldLph(32, 95, dewPoint(32, 95), cfg);
  assert.ok(y <= ratedLitersPerHour(cfg) * 1.3 + 1e-9);
});

test("temperature factor is 1 inside 20–35 °C and fades outside", () => {
  assert.equal(temperatureFactor(25, cfg), 1);
  assert.ok(temperatureFactor(42, cfg) < 1);
  assert.ok(temperatureFactor(12, cfg) < 1);
});

test("efficiency score bounds", () => {
  assert.equal(efficiencyScore(0.2, cfg), 100);
  assert.equal(efficiencyScore(5, cfg), 0);
  assert.equal(efficiencyScore(Infinity, cfg), 0);
});

// --- Dust & filter ---
test("dust alert thresholds", () => {
  assert.equal(isDustAlert({ pm10: 90, dust: 140 }, cfg), false);
  assert.equal(isDustAlert({ pm10: 101, dust: 10 }, cfg), true);
  assert.equal(isDustAlert({ pm10: null, dust: 151 }, cfg), true);
  assert.equal(particleLoad({ pm10: null, dust: null }), null);
  assert.equal(particleLoad({ pm10: 80, dust: 120 }), 120);
});

test("filter only loads while running", () => {
  assert.equal(filterHealthLoss(500, 0, cfg), 0);
  assert.ok(filterHealthLoss(500, 1, cfg) > filterHealthLoss(500, 0.5, cfg));
});

test("severe dust gives high severity", () => {
  const s = summarizeDust(
    [{ time: "2026-12-08T15:00", particleLoad: 450, dustAlert: true }],
    90,
    cfg,
  );
  assert.equal(s.required, true);
  assert.equal(s.severity, "high");
});

// --- Full analysis ---
test("analyzeForecast: humid night runs, dry afternoon idles, windows found", () => {
  const series: WeatherHour[] = [];
  for (let i = 0; i < 24; i++) {
    const time = addHours("2026-12-07T00:00", i);
    const dry = i >= 10 && i <= 17;
    series.push(hour(time, dry ? 34 : 22, dry ? 18 : 70));
  }
  const a = analyzeForecast(series, cfg);
  assert.equal(a.hours.length, 24);
  assert.ok(a.hours.filter((h) => h.mode === "standby").length >= 8);
  assert.ok(a.next24h.scheduledEnergyKwh < a.next24h.continuousEnergyKwh);
  assert.ok(a.next24h.energySavedKwh > 0);
  assert.ok(a.next24h.perLiterSavingPct > 0);
  assert.equal(a.windows.length, 2);
  assert.ok(a.optimalWindow);
  assert.equal(a.dust.required, false);
});

test("dry winter day (Td ≈ 10 °C): still runs the day's best hours, idles the worst", () => {
  const series: WeatherHour[] = [];
  for (let i = 0; i < 24; i++) {
    const time = addHours("2026-12-07T00:00", i);
    const afternoon = i >= 11 && i <= 16;
    const t = afternoon ? 27 : 16;
    series.push({ ...hour(time, t, 50), dewPointC: afternoon ? 8.7 : 10.4, relativeHumidity: afternoon ? 32 : 76 });
  }
  const a = analyzeForecast(series, cfg);
  assert.ok(a.hours.some((h) => h.mode === "full"), "expected some full-power hours");
  assert.ok(a.hours.filter((h) => h.mode === "standby").length >= 6, "expected dry afternoon on standby");
  assert.ok(a.next24h.scheduledYieldL > 0);
  assert.ok(a.next24h.avgKwhPerLiter < a.next24h.continuousEnergyKwh / a.next24h.continuousYieldL);
});

test("findWindows uses exclusive end time", () => {
  const a = analyzeForecast([hour("2026-12-07T22:00", 22, 75), hour("2026-12-07T23:00", 22, 75)], cfg);
  const w = findWindows(a.hours);
  assert.equal(w[0].end, "2026-12-08T00:00");
  assert.equal(w[0].hours, 2);
});
