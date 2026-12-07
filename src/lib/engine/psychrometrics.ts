/**
 * Psychrometric helpers (Magnus formula, Sonntag/WMO coefficients).
 * Valid for roughly −45 °C … 60 °C over water, which covers Al Dhafra.
 */

const A = 17.62;
const B = 243.12; // °C

/** Saturation vapour pressure over water, hPa. */
export function saturationVaporPressureHpa(tempC: number): number {
  return 6.112 * Math.exp((A * tempC) / (B + tempC));
}

/** Actual vapour pressure, hPa. */
export function vaporPressureHpa(tempC: number, rhPct: number): number {
  return (clamp(rhPct, 0, 100) / 100) * saturationVaporPressureHpa(tempC);
}

/** Absolute humidity (water vapour density), g/m³. */
export function absoluteHumidity(tempC: number, rhPct: number): number {
  return (216.7 * vaporPressureHpa(tempC, rhPct)) / (tempC + 273.15);
}

/** Absolute humidity of saturated air at a temperature, g/m³. */
export function saturatedAbsoluteHumidity(tempC: number): number {
  return absoluteHumidity(tempC, 100);
}

/** Dew point from temperature and RH, °C. */
export function dewPoint(tempC: number, rhPct: number): number {
  const rh = clamp(rhPct, 0.1, 100);
  const gamma = Math.log(rh / 100) + (A * tempC) / (B + tempC);
  return (B * gamma) / (A - gamma);
}

/** Dew-point spread ΔT = T − Td, °C. Smaller = more water available. */
export function dewPointSpread(tempC: number, dewPointC: number): number {
  return tempC - dewPointC;
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
