/**
 * analyzeForecast — turns hourly weather + air quality into a modelled
 * operating plan for one AWG unit. Pure function: no I/O, easy to test.
 */
import { DEFAULT_AWG, type AwgConfig } from "../config/awg";
import type { ForecastAnalysis, HarvestWindow, HourlyEstimate, WeatherHour } from "../types";
import { filterHealthLoss, isDustAlert, nextFilterHealth, particleLoad, summarizeDust } from "./dust";
import { absoluteHumidity, dewPointSpread } from "./psychrometrics";
import {
  chooseMode,
  efficiencyScore,
  kwhPerLiter,
  potentialYieldLph,
  powerDrawKw,
  powerFraction,
} from "./yield";

export function estimateHours(weather: WeatherHour[], cfg: AwgConfig = DEFAULT_AWG): HourlyEstimate[] {
  // Pass 1: physics per hour.
  const base = weather.map((w) => {
    const yieldLph = potentialYieldLph(w.temperatureC, w.relativeHumidity, w.dewPointC, cfg);
    const power = powerDrawKw(w.temperatureC, cfg);
    return { yieldLph, power, kwhL: kwhPerLiter(yieldLph, power) };
  });
  // Best (lowest) usable kWh/L in each 24-hour block, for relative scheduling.
  const dayBest = (i: number) => {
    const start = Math.floor(i / 24) * 24;
    const block = base.slice(start, start + 24).map((b) => b.kwhL).filter(Number.isFinite);
    return block.length ? Math.min(...block) : Number.POSITIVE_INFINITY;
  };

  // Pass 2: schedule + filter loading.
  let health = cfg.initialFilterHealthPct;
  return weather.map((w, i) => {
    const { yieldLph, power, kwhL } = base[i];
    const { mode, reason, code } = chooseMode(w.dewPointC, kwhL, dayBest(i), cfg);
    const frac = powerFraction(mode, cfg);
    const load = particleLoad(w);
    health = nextFilterHealth(health, filterHealthLoss(load, frac, cfg));
    return {
      time: w.time,
      temperatureC: w.temperatureC,
      relativeHumidity: w.relativeHumidity,
      dewPointC: w.dewPointC,
      absoluteHumidity: round(absoluteHumidity(w.temperatureC, w.relativeHumidity), 2),
      dewPointSpreadC: round(dewPointSpread(w.temperatureC, w.dewPointC), 1),
      potentialYieldLph: round(yieldLph, 2),
      kwhPerLiter: Number.isFinite(kwhL) ? round(kwhL, 3) : Number.POSITIVE_INFINITY,
      efficiencyScore: efficiencyScore(kwhL, cfg),
      mode,
      reason,
      reasonCode: code,
      scheduledYieldL: round(yieldLph * frac, 2),
      scheduledEnergyKwh: round(power * frac, 2),
      particleLoad: load,
      dustAlert: isDustAlert(w, cfg),
      filterHealthPct: round(health, 1),
    };
  });
}

/** Contiguous runs of non-standby hours. */
export function findWindows(hours: HourlyEstimate[]): HarvestWindow[] {
  const windows: HarvestWindow[] = [];
  let run: HourlyEstimate[] = [];
  const flush = () => {
    if (!run.length) return;
    const yieldL = sum(run.map((h) => h.scheduledYieldL));
    const energy = sum(run.map((h) => h.scheduledEnergyKwh));
    windows.push({
      start: run[0].time,
      end: addHours(run[run.length - 1].time, 1),
      hours: run.length,
      yieldL: round(yieldL, 1),
      avgKwhPerLiter: yieldL > 0 ? round(energy / yieldL, 3) : Number.POSITIVE_INFINITY,
    });
    run = [];
  };
  for (const h of hours) {
    if (h.mode === "standby") flush();
    else run.push(h);
  }
  flush();
  return windows;
}

export function analyzeForecast(weather: WeatherHour[], cfg: AwgConfig = DEFAULT_AWG): ForecastAnalysis {
  const hours = estimateHours(weather, cfg);
  const day = hours.slice(0, 24);

  const scheduledYieldL = sum(day.map((h) => h.scheduledYieldL));
  const scheduledEnergyKwh = sum(day.map((h) => h.scheduledEnergyKwh));
  const continuousYieldL = sum(day.map((h) => h.potentialYieldLph));
  const continuousEnergyKwh = sum(day.map((h) => powerDrawKw(h.temperatureC, cfg)));
  const avgKwhPerLiter = scheduledYieldL > 0 ? scheduledEnergyKwh / scheduledYieldL : Number.POSITIVE_INFINITY;
  const continuousKwhPerLiter = continuousYieldL > 0 ? continuousEnergyKwh / continuousYieldL : Number.POSITIVE_INFINITY;
  // Compare like with like: energy for the same liters at each average kWh/L.
  const perLiterGain =
    Number.isFinite(avgKwhPerLiter) && Number.isFinite(continuousKwhPerLiter) ? continuousKwhPerLiter - avgKwhPerLiter : 0;
  const energySavedKwh = Math.max(0, perLiterGain) * scheduledYieldL;
  const perLiterSavingPct =
    perLiterGain > 0 && Number.isFinite(continuousKwhPerLiter) ? (perLiterGain / continuousKwhPerLiter) * 100 : 0;

  const windows = findWindows(hours);
  const dayEnd = day.length ? addHours(day[day.length - 1].time, 1) : "";
  const candidates = windows.filter((w) => w.start < dayEnd);
  const optimalWindow = candidates.length
    ? candidates.reduce((best, w) => (w.yieldL > best.yieldL ? w : best))
    : null;

  const filterHealthPct = hours.length ? hours[hours.length - 1].filterHealthPct : cfg.initialFilterHealthPct;

  return {
    hours,
    next24h: {
      scheduledYieldL: round(scheduledYieldL, 1),
      scheduledEnergyKwh: round(scheduledEnergyKwh, 1),
      avgKwhPerLiter: Number.isFinite(avgKwhPerLiter) ? round(avgKwhPerLiter, 3) : avgKwhPerLiter,
      efficiencyScore: efficiencyScore(avgKwhPerLiter, cfg),
      continuousYieldL: round(continuousYieldL, 1),
      continuousEnergyKwh: round(continuousEnergyKwh, 1),
      continuousKwhPerLiter: Number.isFinite(continuousKwhPerLiter) ? round(continuousKwhPerLiter, 3) : continuousKwhPerLiter,
      energySavedKwh: round(energySavedKwh, 1),
      perLiterSavingPct: Math.round(perLiterSavingPct),
    },
    optimalWindow,
    windows,
    dust: summarizeDust(hours, filterHealthPct, cfg),
    filterHealthPct,
  };
}

/** Add hours to a naive local ISO string ("YYYY-MM-DDTHH:MM"). */
export function addHours(isoLocal: string, n: number): string {
  const d = new Date(`${isoLocal}:00Z`);
  d.setUTCHours(d.getUTCHours() + n);
  return d.toISOString().slice(0, 16);
}

function sum(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}

function round(x: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(x * f) / f;
}
