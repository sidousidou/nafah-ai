/**
 * Plain-language insights for the "Today" card: one verdict, a few actions
 * with times, and merged run/pause blocks for the next 24 hours.
 * Pure (works on the API JSON), so it is shared by UI and tests.
 */
import type { ApiForecast, ApiHour } from "./api-types";
import { addHours } from "./engine/analyze";

export type Verdict = "great" | "good" | "limited" | "none";

export interface Block {
  mode: ApiHour["mode"];
  start: string;
  /** Exclusive end. */
  end: string;
  hours: number;
  liters: number;
}

export interface Insights {
  verdict: Verdict;
  liters: number;
  kwhPerLiter: number | null;
  savingPct: number;
  blocks: Block[];
  /** Longest full-power block (the main "run" instruction). */
  runBlock: Block | null;
  /** Longest standby block (the main "pause" instruction). */
  pauseBlock: Block | null;
  dust: { from: string; peak: number | null; severity: string } | null;
  filterHealthPct: number;
}

export function mergeBlocks(hours: ApiHour[]): Block[] {
  const out: Block[] = [];
  for (const h of hours) {
    const last = out[out.length - 1];
    if (last && last.mode === h.mode && last.end === h.time) {
      last.end = addHours(h.time, 1);
      last.hours += 1;
      last.liters += h.scheduledYieldL;
    } else {
      out.push({ mode: h.mode, start: h.time, end: addHours(h.time, 1), hours: 1, liters: h.scheduledYieldL });
    }
  }
  return out.map((b) => ({ ...b, liters: Math.round(b.liters * 10) / 10 }));
}

export function buildInsights(data: ApiForecast): Insights {
  const day = data.analysis.hours.slice(0, 24);
  const n = data.analysis.next24h;
  const blocks = mergeBlocks(day);
  const longest = (m: ApiHour["mode"]) =>
    blocks.filter((b) => b.mode === m).reduce<Block | null>((best, b) => (!best || b.hours > best.hours ? b : best), null);

  const k = n.avgKwhPerLiter;
  let verdict: Verdict = "none";
  if (n.scheduledYieldL > 0 && k != null) verdict = k <= 0.6 ? "great" : k <= 1.5 ? "good" : "limited";

  const d = data.analysis.dust;
  return {
    verdict,
    liters: Math.round(n.scheduledYieldL),
    kwhPerLiter: k,
    savingPct: n.perLiterSavingPct,
    blocks,
    runBlock: longest("full") ?? longest("reduced"),
    pauseBlock: longest("standby"),
    dust: d.firstAlertTime ? { from: d.firstAlertTime, peak: d.peakParticleLoad, severity: d.severity } : null,
    filterHealthPct: data.analysis.filterHealthPct,
  };
}
