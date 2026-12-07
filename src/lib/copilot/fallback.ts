/**
 * Rule-based copilot: the same plan shape as Claude's, built from the engine.
 * Used when no API key is set, the API fails, or Claude's answer fails
 * validation — so the demo never breaks.
 */
import type { AwgConfig } from "../config/awg";
import { translate } from "../i18n";
import { windowLabel } from "../format";
import type { ForecastAnalysis, HourlyEstimate } from "../types";
import { addHours } from "../engine/analyze";
import type { CopilotPlan, ScheduleBlock } from "./types";

export function rulePlan(analysis: ForecastAnalysis, site: { nameEn: string; nameAr: string }, cfg: AwgConfig): CopilotPlan {
  const hours = analysis.hours.slice(0, 24);
  const n = analysis.next24h;
  const dust = analysis.dust;

  const schedule = mergeBlocks(hours, cfg);

  const severity = dust.severity === "none" ? "low" : dust.severity;
  const peak = Math.round(dust.peakParticleLoad ?? 0);
  const t = dust.firstAlertTime?.slice(11, 16) ?? "";
  const maintenance = dust.required
    ? {
        required: true,
        severity,
        action_en: dust.firstAlertTime
          ? `Clean the pre-filter after the dust peak (${peak} µg/m³ from ${t}); inspect intake before restarting.`
          : `Filter health ${Math.round(analysis.filterHealthPct)}% — clean the pre-filter at the next standby block.`,
        action_ar: dust.firstAlertTime
          ? `نظّف المرشح الأولي بعد ذروة الغبار (${peak} ميكروغرام/م³ من الساعة ${t})، وافحص فتحة السحب قبل إعادة التشغيل.`
          : `حالة المرشح ${Math.round(analysis.filterHealthPct)}% — نظّف المرشح الأولي في فترة الاستعداد القادمة.`,
      }
    : {
        required: false,
        severity: "low" as const,
        action_en: "No filter action needed in the next 24 hours.",
        action_ar: "لا حاجة لأي إجراء على المرشح خلال الـ24 ساعة القادمة.",
      };

  const w = analysis.optimalWindow;
  const liters = Math.round(n.scheduledYieldL);
  const kwhl = n.avgKwhPerLiter != null && Number.isFinite(n.avgKwhPerLiter) ? n.avgKwhPerLiter.toFixed(2) : "—";
  const saved = n.perLiterSavingPct;

  const summary_en =
    liters > 0 && w
      ? `${site.nameEn} can make about ${liters} L in the next 24 h at ${kwhl} kWh/L, using ${saved}% less energy per liter than running 24/7; the best window is ${windowLabel(w.start, w.end, "en")}. ${maintenance.required ? maintenance.action_en : "No filter maintenance is needed."}`
      : `The air at ${site.nameEn} is too dry to condense water economically in the next 24 h, so keep the unit on standby. ${maintenance.required ? maintenance.action_en : "No filter maintenance is needed."}`;

  const summary_ar =
    liters > 0 && w
      ? `يمكن إنتاج نحو ${liters} لتر في ${site.nameAr} خلال الـ24 ساعة القادمة بمعدل ${kwhl} كيلوواط ساعة/لتر، أي بطاقة أقل لكل لتر بنسبة ${saved}% مقارنة بالتشغيل المتواصل، وأفضل نافذة هي ${windowLabel(w.start, w.end, "ar")}. ${maintenance.required ? maintenance.action_ar : "لا حاجة لصيانة المرشح."}`
      : `الهواء في ${site.nameAr} جاف جداً لتكثيف المياه بكفاءة خلال الـ24 ساعة القادمة، لذا أبقِ الوحدة في وضع الاستعداد. ${maintenance.required ? maintenance.action_ar : "لا حاجة لصيانة المرشح."}`;

  return { operating_schedule: schedule, maintenance_alert: maintenance, summary_en, summary_ar };
}

/** Merge consecutive hours with the same mode into blocks with bilingual reasons. */
export function mergeBlocks(hours: HourlyEstimate[], cfg: AwgConfig): ScheduleBlock[] {
  // Group consecutive hours with the same mode.
  const groups: HourlyEstimate[][] = [];
  for (const h of hours) {
    const g = groups[groups.length - 1];
    if (g && g[0].mode === h.mode) g.push(h);
    else groups.push([h]);
  }
  return groups.map((g) => {
    const finite = g.map((h) => h.kwhPerLiter).filter(Number.isFinite);
    const lo = finite.length ? Math.min(...finite) : Infinity;
    const hi = finite.length ? Math.max(...finite) : Infinity;
    const kwhl = !Number.isFinite(lo) ? "∞" : lo.toFixed(2) === hi.toFixed(2) ? lo.toFixed(2) : `${lo.toFixed(2)}–${hi.toFixed(2)}`;
    // Most common reason in the block.
    const counts = new Map<HourlyEstimate["reasonCode"], number>();
    for (const h of g) counts.set(h.reasonCode, (counts.get(h.reasonCode) ?? 0) + 1);
    const code = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const vars = { kwhl, coil: cfg.minDewPointC, cap: cfg.maxKwhPerL };
    return {
      from: g[0].time,
      to: addHours(g[g.length - 1].time, 1),
      mode: g[0].mode,
      reason_en: capitalize(translate("en", `reason-${code}`, vars)),
      reason_ar: translate("ar", `reason-${code}`, vars),
    };
  });
}

/**
 * Checks a plan covers exactly the given hours with contiguous blocks.
 * Returns an error message, or null when valid.
 */
export function checkCoverage(plan: CopilotPlan, hourTimes: string[]): string | null {
  const blocks = plan.operating_schedule;
  if (!blocks.length) return "empty schedule";
  if (blocks[0].from !== hourTimes[0]) return `schedule starts at ${blocks[0].from}, expected ${hourTimes[0]}`;
  const expectedEnd = addHours(hourTimes[hourTimes.length - 1], 1);
  if (blocks[blocks.length - 1].to !== expectedEnd) return `schedule ends at ${blocks[blocks.length - 1].to}, expected ${expectedEnd}`;
  for (let i = 0; i < blocks.length; i++) {
    if (!(blocks[i].from < blocks[i].to)) return `block ${i} has from ≥ to`;
    if (i > 0 && blocks[i].from !== blocks[i - 1].to) return `gap or overlap at ${blocks[i].from}`;
  }
  return null;
}

/** True when a block runs the unit through an hour where no water can form. */
export function runsWhenImpossible(plan: CopilotPlan, hours: HourlyEstimate[]): boolean {
  return hours.some(
    (h) =>
      h.reasonCode === "coil-limit" &&
      plan.operating_schedule.some((b) => b.mode !== "standby" && b.from <= h.time && h.time < b.to),
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
