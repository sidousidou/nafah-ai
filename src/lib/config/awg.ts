/**
 * AWG unit & engine constants — the ONLY place to recalibrate the model.
 *
 * Defaults describe a generic commercial refrigerant (vapour-compression) AWG
 * rated 500 L/day at 27 °C / 60 % RH. Replace them with a manufacturer's
 * datasheet values (e.g. a Ma Hawa unit) to calibrate for real hardware.
 * Every output that depends on these values is labelled "modelled" in the UI.
 */
export interface AwgConfig {
  /** Rated daily output at the rating point, L/day. */
  ratedLitersPerDay: number;
  /** Rating point: ambient temperature, °C. */
  ratedTempC: number;
  /** Rating point: relative humidity, %. */
  ratedRhPct: number;
  /** Electrical draw at the rating point, kW. */
  ratedPowerKw: number;
  /** Air leaves the cold coil saturated at this temperature, °C. */
  coilTempC: number;
  /**
   * Practical condensation gate: below this dew point the coil cannot
   * condense useful water (frosting / defrost cycles), °C.
   */
  minDewPointC: number;
  /** Ambient band where the compressor works at full capacity, °C. */
  optimalTempMinC: number;
  optimalTempMaxC: number;
  /** Capacity factor at the hot/cold limits (linear fade outside the band). */
  hotLimitC: number;
  hotLimitFactor: number;
  coldLimitC: number;
  coldLimitFactor: number;
  /** Extra power per °C above the rating temperature (condenser penalty). */
  powerPerDegreeAboveRated: number;
  /** Air flow through the unit at full power, m³/h (used for filter loading). */
  airflowM3PerHour: number;

  // --- Scheduling thresholds ---
  // An hour runs FULL if kWh/L ≤ max(fullModeMaxKwhPerL, dayBest × relativeFullFactor),
  // REDUCED if ≤ max(reducedModeMaxKwhPerL, dayBest × relativeReducedFactor),
  // and never runs above maxKwhPerL. The relative rule keeps the unit useful in
  // dry seasons (e.g. a Liwa winter) by running only that day's best hours.
  /** Always run at 100 % at or below this kWh/L. */
  fullModeMaxKwhPerL: number;
  /** Always allow reduced power at or below this kWh/L. */
  reducedModeMaxKwhPerL: number;
  /** Full power if within this factor of the day's best kWh/L. */
  relativeFullFactor: number;
  /** Reduced power if within this factor of the day's best kWh/L. */
  relativeReducedFactor: number;
  /** Hard ceiling: never run above this kWh/L (uneconomic). */
  maxKwhPerL: number;
  /** Fraction of full output/power used in "reduced" mode. */
  reducedPowerFraction: number;
  /** kWh/L that maps to an efficiency score of 100 and of 0. */
  bestKwhPerL: number;
  worstKwhPerL: number;

  // --- Dust & filter ---
  /** Purge alert thresholds, µg/m³. */
  dustAlertUgM3: number;
  pm10AlertUgM3: number;
  /** Grams of particles the pre-filter holds before it needs a purge. */
  filterCapacityGrams: number;
  /** Fraction of incoming particles the pre-filter captures. */
  filterCaptureFraction: number;
  /** Filter health at the start of the forecast (from last service), %. */
  initialFilterHealthPct: number;
}

export const DEFAULT_AWG: AwgConfig = {
  ratedLitersPerDay: 500,
  ratedTempC: 27,
  ratedRhPct: 60,
  ratedPowerKw: 7.3, // ≈ 0.35 kWh/L at the rating point
  coilTempC: 5,
  minDewPointC: 5,
  optimalTempMinC: 20,
  optimalTempMaxC: 35,
  hotLimitC: 48,
  hotLimitFactor: 0.55,
  coldLimitC: 8,
  coldLimitFactor: 0.6,
  powerPerDegreeAboveRated: 0.012,
  airflowM3PerHour: 3500,

  fullModeMaxKwhPerL: 0.5,
  reducedModeMaxKwhPerL: 0.9,
  relativeFullFactor: 1.15,
  relativeReducedFactor: 1.4,
  maxKwhPerL: 2.5,
  reducedPowerFraction: 0.5,
  bestKwhPerL: 0.3,
  worstKwhPerL: 3.0,

  dustAlertUgM3: 150,
  pm10AlertUgM3: 100,
  filterCapacityGrams: 500,
  filterCaptureFraction: 0.9,
  initialFilterHealthPct: 100,
};
