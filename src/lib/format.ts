/** Display helpers. Times are naive Asia/Dubai local strings "YYYY-MM-DDTHH:MM". */
import { translate, type Lang } from "./i18n";

export function hourLabel(t: string): string {
  return t.slice(11, 16);
}

export function dayName(t: string, lang: Lang = "en"): string {
  const d = new Date(`${t}:00Z`);
  return translate(lang, "days").split(",")[d.getUTCDay()];
}

export function dayHourLabel(t: string, lang: Lang = "en"): string {
  return `${dayName(t, lang)} ${t.slice(11, 16)}`;
}

export function windowLabel(start: string, end: string, lang: Lang = "en"): string {
  const sameDay = start.slice(0, 10) === end.slice(0, 10);
  return sameDay || end.slice(11, 16) === "00:00"
    ? `${dayHourLabel(start, lang)}–${hourLabel(end)}`
    : `${dayHourLabel(start, lang)} → ${dayHourLabel(end, lang)}`;
}

export function kwhL(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? "—" : v.toFixed(2);
}

export function num(v: number | null | undefined, dp = 0): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
}

export function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}
