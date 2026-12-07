/**
 * Impact Evidence model (Track 1: "evidence the solution reduces harm").
 *
 * Basis: one AWG per farm. Each farm uses AWG water up to its daily need;
 * every liter delivered is a liter NOT pumped from groundwater or trucked in.
 * Energy savings compare like with like: the energy to make the SAME delivered
 * liters on Nafah's schedule vs. a fixed 24/7 unit's average kWh/L.
 * The next 24 h forecast is extrapolated to a month — label it as such.
 * Every output is modelled; every assumption is editable in the UI.
 */
import type { AwgConfig } from "./config/awg";

export interface ImpactInputs {
  units: number; // 1–50, one per farm
  farmDailyNeedL: number;
  tariffAedPerKwh: number;
  unitRatingLpd: number; // rated L/day of the customer's unit
}

export interface ImpactAssumptions {
  daysPerMonth: number;
  truckCapacityL: number;
  truckRoundTripKm: number;
  truckKgCo2PerKm: number;
  gridKgCo2PerKwh: number;
}

export const DEFAULT_INPUTS: ImpactInputs = {
  units: 10,
  farmDailyNeedL: 300,
  tariffAedPerKwh: 0.3,
  unitRatingLpd: 500,
};

/** Defaults are planning assumptions, not official factors — replace with your utility's and fleet's figures. */
export const DEFAULT_ASSUMPTIONS: ImpactAssumptions = {
  daysPerMonth: 30,
  truckCapacityL: 10_000,
  truckRoundTripKm: 120,
  truckKgCo2PerKm: 1.0,
  gridKgCo2PerKwh: 0.4,
};

/** What the engine forecast says for one reference unit over 24 h. */
export interface ForecastBasis {
  scheduledYieldL: number;
  avgKwhPerLiter: number | null;
  continuousKwhPerLiter: number | null;
}

export interface ImpactFigures {
  groundwaterOffsetL: number;
  needCoveragePct: number;
  surplusL: number;
  energyUsedKwh: number;
  energyCostAed: number;
  energySavedKwh: number;
  costSavedAed: number;
  truckTripsAvoided: number;
  truckCo2AvoidedKg: number;
  schedulingCo2AvoidedKg: number;
  electricityCo2Kg: number;
}

export interface ImpactResult {
  perFarm: ImpactFigures;
  fleet: ImpactFigures;
  /** AED per liter of AWG water at this tariff (energy only). */
  energyCostPerLiterAed: number | null;
  /** kg CO₂ per liter from AWG electricity at this grid factor. */
  co2PerLiterKg: number | null;
}

export function clampInputs(i: ImpactInputs): ImpactInputs {
  const c = (x: number, lo: number, hi: number, d: number) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d);
  return {
    units: Math.round(c(i.units, 1, 50, DEFAULT_INPUTS.units)),
    farmDailyNeedL: c(i.farmDailyNeedL, 1, 1_000_000, DEFAULT_INPUTS.farmDailyNeedL),
    tariffAedPerKwh: c(i.tariffAedPerKwh, 0, 10, DEFAULT_INPUTS.tariffAedPerKwh),
    unitRatingLpd: c(i.unitRatingLpd, 1, 100_000, DEFAULT_INPUTS.unitRatingLpd),
  };
}

export function computeImpact(
  basis: ForecastBasis,
  rawInputs: ImpactInputs,
  a: ImpactAssumptions,
  cfg: AwgConfig,
): ImpactResult {
  const inp = clampInputs(rawInputs);
  const scale = inp.unitRatingLpd / cfg.ratedLitersPerDay; // output and energy scale with unit size
  const smartKwhL = basis.avgKwhPerLiter != null && Number.isFinite(basis.avgKwhPerLiter) ? basis.avgKwhPerLiter : null;
  const naiveKwhL =
    basis.continuousKwhPerLiter != null && Number.isFinite(basis.continuousKwhPerLiter) ? basis.continuousKwhPerLiter : null;

  const dailyMade = basis.scheduledYieldL * scale;
  const dailyDelivered = Math.min(dailyMade, inp.farmDailyNeedL);
  const days = a.daysPerMonth;

  const delivered = dailyDelivered * days;
  const energyUsed = smartKwhL != null ? delivered * smartKwhL : 0;
  const energyNaive = naiveKwhL != null ? delivered * naiveKwhL : energyUsed;
  const energySaved = Math.max(0, energyNaive - energyUsed);
  const trips = delivered / a.truckCapacityL;

  const perFarm: ImpactFigures = {
    groundwaterOffsetL: delivered,
    needCoveragePct: inp.farmDailyNeedL > 0 ? (dailyDelivered / inp.farmDailyNeedL) * 100 : 0,
    surplusL: Math.max(0, dailyMade - dailyDelivered) * days,
    energyUsedKwh: energyUsed,
    energyCostAed: energyUsed * inp.tariffAedPerKwh,
    energySavedKwh: energySaved,
    costSavedAed: energySaved * inp.tariffAedPerKwh,
    truckTripsAvoided: trips,
    truckCo2AvoidedKg: trips * a.truckRoundTripKm * a.truckKgCo2PerKm,
    schedulingCo2AvoidedKg: energySaved * a.gridKgCo2PerKwh,
    electricityCo2Kg: energyUsed * a.gridKgCo2PerKwh,
  };

  const fleet = Object.fromEntries(
    Object.entries(perFarm).map(([k, v]) => [k, k === "needCoveragePct" ? v : v * inp.units]),
  ) as unknown as ImpactFigures;

  return {
    perFarm,
    fleet,
    energyCostPerLiterAed: smartKwhL != null ? smartKwhL * inp.tariffAedPerKwh : null,
    co2PerLiterKg: smartKwhL != null ? smartKwhL * a.gridKgCo2PerKwh : null,
  };
}

/** Rows for the UI table and CSV, in display order. */
export const IMPACT_ROWS: { key: keyof ImpactFigures; unit: string; dp: number }[] = [
  { key: "groundwaterOffsetL", unit: "L", dp: 0 },
  { key: "needCoveragePct", unit: "%", dp: 0 },
  { key: "energySavedKwh", unit: "kWh", dp: 0 },
  { key: "costSavedAed", unit: "AED", dp: 0 },
  { key: "truckTripsAvoided", unit: "trips", dp: 1 },
  { key: "schedulingCo2AvoidedKg", unit: "kg CO₂", dp: 0 },
  { key: "truckCo2AvoidedKg", unit: "kg CO₂", dp: 0 },
  { key: "energyUsedKwh", unit: "kWh", dp: 0 },
  { key: "energyCostAed", unit: "AED", dp: 0 },
  { key: "electricityCo2Kg", unit: "kg CO₂", dp: 0 },
  { key: "surplusL", unit: "L", dp: 0 },
];
