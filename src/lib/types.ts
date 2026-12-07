/** Shared types for Nafah AI. */

/** One hour of merged weather + air-quality data. */
export interface WeatherHour {
  /** Local ISO time (Asia/Dubai), e.g. "2026-12-07T14:00". */
  time: string;
  /** Air temperature at 2 m, °C. */
  temperatureC: number;
  /** Relative humidity at 2 m, %. */
  relativeHumidity: number;
  /** Dew point at 2 m, °C. */
  dewPointC: number;
  /** PM10, µg/m³ (null if unavailable). */
  pm10: number | null;
  /** PM2.5, µg/m³ (null if unavailable). */
  pm25: number | null;
  /** Saharan/desert dust, µg/m³ (null if unavailable). */
  dust: number | null;
}

export type OperatingMode = "full" | "reduced" | "standby";

/** Why a mode was chosen — lets the UI explain it in any language. */
export type ReasonCode = "coil-limit" | "uneconomic" | "best-hours" | "marginal" | "too-dry";

/** Engine output for one hour. Every number here is MODELLED, not measured. */
export interface HourlyEstimate {
  time: string;
  temperatureC: number;
  relativeHumidity: number;
  dewPointC: number;
  /** Absolute humidity of intake air, g/m³. */
  absoluteHumidity: number;
  /** Dew-point spread ΔT = T − Td, °C. */
  dewPointSpreadC: number;
  /** Water the unit would make this hour if running at full power, L/h. */
  potentialYieldLph: number;
  /** Energy per liter at full power, kWh/L (Infinity when no water can form). */
  kwhPerLiter: number;
  /** 0–100, where 100 = best achievable kWh/L. */
  efficiencyScore: number;
  /** Recommended mode for this hour. */
  mode: OperatingMode;
  /** Short English reason for the mode (logs/API). */
  reason: string;
  /** Machine reason, for localized explanations. */
  reasonCode: ReasonCode;
  /** Water actually produced under the recommended mode, L. */
  scheduledYieldL: number;
  /** Energy used under the recommended mode, kWh. */
  scheduledEnergyKwh: number;
  /** Particle load used for filter maths: max(pm10, dust), µg/m³. */
  particleLoad: number | null;
  /** True when dust or PM10 crosses the purge threshold. */
  dustAlert: boolean;
  /** Filter health at the END of this hour, 0–100 %. */
  filterHealthPct: number;
}

export interface HarvestWindow {
  start: string;
  /** Exclusive end (the hour after the last running hour). */
  end: string;
  hours: number;
  yieldL: number;
  avgKwhPerLiter: number;
}

export interface DustAlertSummary {
  required: boolean;
  severity: "none" | "low" | "medium" | "high";
  firstAlertTime: string | null;
  peakParticleLoad: number | null;
  message: string;
}

export interface ForecastAnalysis {
  hours: HourlyEstimate[];
  /** Totals over the first 24 hours of the series. */
  next24h: {
    scheduledYieldL: number;
    scheduledEnergyKwh: number;
    avgKwhPerLiter: number;
    efficiencyScore: number;
    /** Same unit run 24/7 at full power, for comparison. */
    continuousYieldL: number;
    continuousEnergyKwh: number;
    /** kWh/L if the unit ran 24/7 at full power. */
    continuousKwhPerLiter: number;
    /**
     * Energy saved producing the SAME water as the schedule, vs. a 24/7 unit's
     * average kWh/L: scheduledYieldL × (continuousKwhPerLiter − avgKwhPerLiter).
     */
    energySavedKwh: number;
    /** Per-liter energy saving vs. 24/7, % (0 if no saving). */
    perLiterSavingPct: number;
  };
  optimalWindow: HarvestWindow | null;
  windows: HarvestWindow[];
  dust: DustAlertSummary;
  filterHealthPct: number;
}
