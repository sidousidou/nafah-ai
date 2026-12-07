/**
 * AWG yield & energy model (refrigerant / vapour-compression units).
 *
 * Physics: intake air is cooled on a coil and leaves saturated at the coil
 * temperature. The water condensed per m³ of air is the drop in absolute
 * humidity: AH(intake) − AH_sat(coil). We scale the unit's rated output by how
 * much condensable water the air holds compared with the rating point, then
 * apply a compressor-capacity factor for ambient temperature.
 *
 * Energy: draw is roughly constant per hour of running, rising with ambient
 * temperature (condenser penalty). kWh/L = power ÷ yield, so kWh/L rises
 * steeply as humidity falls — the effect operators pay for in dry hours.
 */
import type { AwgConfig } from "../config/awg";
import type { OperatingMode, ReasonCode } from "../types";
import { absoluteHumidity, clamp, saturatedAbsoluteHumidity } from "./psychrometrics";

/** Max output relative to rated, even in very humid air (coil/compressor limit). */
const MAX_OUTPUT_MULTIPLIER = 1.3;

export function ratedLitersPerHour(cfg: AwgConfig): number {
  return cfg.ratedLitersPerDay / 24;
}

/** Condensable water per m³ of air, g/m³ (0 if dew point is below the coil). */
export function condensableWater(tempC: number, rhPct: number, cfg: AwgConfig): number {
  return Math.max(0, absoluteHumidity(tempC, rhPct) - saturatedAbsoluteHumidity(cfg.coilTempC));
}

/** Compressor capacity factor vs. ambient temperature (1 inside the optimal band). */
export function temperatureFactor(tempC: number, cfg: AwgConfig): number {
  if (tempC >= cfg.optimalTempMinC && tempC <= cfg.optimalTempMaxC) return 1;
  if (tempC > cfg.optimalTempMaxC) {
    const f = lerp(tempC, cfg.optimalTempMaxC, cfg.hotLimitC, 1, cfg.hotLimitFactor);
    return clamp(f, 0.3, 1);
  }
  const f = lerp(tempC, cfg.optimalTempMinC, cfg.coldLimitC, 1, cfg.coldLimitFactor);
  return clamp(f, 0.3, 1);
}

/** Potential output at full power, L/h. */
export function potentialYieldLph(tempC: number, rhPct: number, dewPointC: number, cfg: AwgConfig): number {
  if (dewPointC < cfg.minDewPointC) return 0; // condensation gate
  const ratedWater = condensableWater(cfg.ratedTempC, cfg.ratedRhPct, cfg);
  const water = condensableWater(tempC, rhPct, cfg);
  const ratio = Math.min(water / ratedWater, MAX_OUTPUT_MULTIPLIER);
  return ratedLitersPerHour(cfg) * ratio * temperatureFactor(tempC, cfg);
}

/** Electrical draw at full power, kW. */
export function powerDrawKw(tempC: number, cfg: AwgConfig): number {
  const above = Math.max(0, tempC - cfg.ratedTempC);
  return cfg.ratedPowerKw * (1 + cfg.powerPerDegreeAboveRated * above);
}

/** kWh per liter at full power (Infinity when no water forms). */
export function kwhPerLiter(yieldLph: number, powerKw: number): number {
  return yieldLph > 0.01 ? powerKw / yieldLph : Number.POSITIVE_INFINITY;
}

/** 0–100 score: 100 at bestKwhPerL or better, 0 at worstKwhPerL or worse. */
export function efficiencyScore(kwhL: number, cfg: AwgConfig): number {
  if (!Number.isFinite(kwhL)) return 0;
  const s = lerp(kwhL, cfg.bestKwhPerL, cfg.worstKwhPerL, 100, 0);
  return Math.round(clamp(s, 0, 100));
}

/**
 * Rule-based mode for one hour.
 * @param dayBestKwhL lowest finite kWh/L in the same 24-hour block
 *                    (pass `kwhL` itself to use absolute thresholds only).
 */
export function chooseMode(
  dewPointC: number,
  kwhL: number,
  dayBestKwhL: number,
  cfg: AwgConfig,
): { mode: OperatingMode; reason: string; code: ReasonCode } {
  const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : "∞");
  if (dewPointC < cfg.minDewPointC) {
    return { mode: "standby", reason: `dew point ${dewPointC.toFixed(1)} °C below ${cfg.minDewPointC} °C coil limit`, code: "coil-limit" };
  }
  if (!Number.isFinite(kwhL) || kwhL > cfg.maxKwhPerL) {
    return { mode: "standby", reason: `uneconomic: ${fmt(kwhL)} kWh/L > ${cfg.maxKwhPerL} cap`, code: "uneconomic" };
  }
  const best = Number.isFinite(dayBestKwhL) ? dayBestKwhL : kwhL;
  const fullLimit = Math.max(cfg.fullModeMaxKwhPerL, best * cfg.relativeFullFactor);
  const reducedLimit = Math.max(cfg.reducedModeMaxKwhPerL, best * cfg.relativeReducedFactor);
  if (kwhL <= fullLimit) {
    return { mode: "full", reason: `best hours: ${fmt(kwhL)} kWh/L`, code: "best-hours" };
  }
  if (kwhL <= reducedLimit) {
    return { mode: "reduced", reason: `marginal: ${fmt(kwhL)} kWh/L`, code: "marginal" };
  }
  return { mode: "standby", reason: `too dry vs. today's best: ${fmt(kwhL)} kWh/L (best ${fmt(best)})`, code: "too-dry" };
}

export function powerFraction(mode: OperatingMode, cfg: AwgConfig): number {
  return mode === "full" ? 1 : mode === "reduced" ? cfg.reducedPowerFraction : 0;
}

/** Linear interpolation of x from [x0,x1] onto [y0,y1] (not clamped). */
function lerp(x: number, x0: number, x1: number, y0: number, y1: number): number {
  return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
}
