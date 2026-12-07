/**
 * Alert detection + bilingual message (pure). The cron job runs twice a day
 * (05:00 and 17:00 GST) and looks `horizonHours` ahead, so each event is
 * announced once, with lead time, in a short SMS/WhatsApp-friendly digest.
 */
import type { ForecastAnalysis } from "../types";
import { dayHourLabel, hourLabel, windowLabel } from "../format";

export type AlertItem =
  | { kind: "dust"; from: string; peak: number | null; severity: "low" | "medium" | "high" }
  | { kind: "window"; start: string; end: string; yieldL: number; kwhPerLiter: number | null };

export interface AlertOptions {
  horizonHours: number;
  /** Only announce windows worth acting on (liters for the unit in question). */
  minWindowYieldL: number;
  /** Scale reference-unit liters to the customer's unit (capacity / 500). */
  capacityScale: number;
}

export const DEFAULT_ALERT_OPTIONS: AlertOptions = { horizonHours: 12, minWindowYieldL: 10, capacityScale: 1 };

export function detectAlerts(a: ForecastAnalysis, opts: AlertOptions = DEFAULT_ALERT_OPTIONS): AlertItem[] {
  const hours = a.hours.slice(0, opts.horizonHours);
  if (!hours.length) return [];
  const horizonEnd = hours[hours.length - 1].time;
  const items: AlertItem[] = [];

  const dustHours = hours.filter((h) => h.dustAlert);
  if (dustHours.length) {
    const loads = dustHours.map((h) => h.particleLoad ?? 0);
    const sev = a.dust.severity === "none" ? "low" : a.dust.severity;
    items.push({ kind: "dust", from: dustHours[0].time, peak: Math.max(...loads), severity: sev });
  }

  const upcoming = a.windows
    .filter((w) => w.start <= horizonEnd && w.yieldL * opts.capacityScale >= opts.minWindowYieldL)
    .sort((x, y) => y.yieldL - x.yieldL);
  if (upcoming.length) {
    const w = upcoming[0];
    items.push({
      kind: "window",
      start: w.start,
      end: w.end,
      yieldL: Math.round(w.yieldL * opts.capacityScale),
      kwhPerLiter: Number.isFinite(w.avgKwhPerLiter) ? w.avgKwhPerLiter : null,
    });
  }
  return items;
}

export function composeMessage(site: { nameEn: string; nameAr: string }, items: AlertItem[]): { subject: string; text: string } | null {
  if (!items.length) return null;
  const en: string[] = [`Nafah AI · ${site.nameEn}`];
  const ar: string[] = [`نفح · ${site.nameAr}`];
  for (const it of items) {
    if (it.kind === "dust") {
      const peak = it.peak != null ? Math.round(it.peak) : "?";
      en.push(`⚠ Dust (${it.severity}) from ${dayHourLabel(it.from, "en")}, peak ${peak} µg/m³. Schedule an air-filter purge after the peak.`);
      ar.push(`⚠ غبار (${sevAr(it.severity)}) من ${dayHourLabel(it.from, "ar")}، الذروة ${peak} ميكروغرام/م³. جدولة تنظيف مرشح الهواء بعد الذروة.`);
    } else {
      const k = it.kwhPerLiter != null ? it.kwhPerLiter.toFixed(2) : "—";
      en.push(`💧 Best run window ${windowLabel(it.start, it.end, "en")}: ~${it.yieldL} L at ${k} kWh/L. Follow the Nafah schedule.`);
      ar.push(`💧 أفضل نافذة تشغيل ${windowLabel(it.start, it.end, "ar")}: نحو ${it.yieldL} لتر بمعدل ${k} كيلوواط ساعة/لتر. اتبع جدول نفح.`);
    }
  }
  en.push("Modelled forecast.");
  ar.push("توقعات تقديرية.");
  const subjectParts = items.map((i) => (i.kind === "dust" ? `dust alert from ${hourLabel(i.from)}` : `run window ${hourLabel(i.start)}–${hourLabel(i.end)}`));
  return { subject: `Nafah · ${site.nameEn}: ${subjectParts.join(", ")}`, text: `${en.join("\n")}\n—\n${ar.join("\n")}` };
}

/** Message for one subscriber: only the alert kinds they chose, plus an unsubscribe link. */
export function composeForSubscriber(
  site: { nameEn: string; nameAr: string },
  items: AlertItem[],
  kinds: ("dust" | "window")[],
  unsubscribeUrl: string | null,
): { subject: string; text: string } | null {
  const msg = composeMessage(site, items.filter((i) => kinds.includes(i.kind)));
  if (!msg) return null;
  return unsubscribeUrl ? { ...msg, text: `${msg.text}\n\nStop alerts / إيقاف التنبيهات: ${unsubscribeUrl}` } : msg;
}

/** Bilingual welcome message sent right after sign-up. */
export function welcomeMessage(
  site: { nameEn: string; nameAr: string },
  kinds: ("dust" | "window")[],
  unsubscribeUrl: string | null,
): { subject: string; text: string } {
  const en = kinds.map((k) => (k === "dust" ? "dust warnings" : "best water-harvesting windows")).join(" and ");
  const ar = kinds.map((k) => (k === "dust" ? "تحذيرات الغبار" : "أفضل نوافذ حصاد المياه")).join(" و");
  const text =
    `Nafah AI ✓ You're subscribed to ${en} for ${site.nameEn}. We check twice a day (05:00 and 17:00 UAE time) and only message you when there is something to act on.` +
    `\n—\nنفح ✓ تم اشتراكك في ${ar} لموقع ${site.nameAr}. نتحقق مرتين يومياً (05:00 و17:00 بتوقيت الإمارات) ونرسل لك فقط عند وجود ما يستدعي إجراءً.` +
    (unsubscribeUrl ? `\n\nStop alerts / إيقاف التنبيهات: ${unsubscribeUrl}` : "");
  return { subject: `Nafah AI · ${site.nameEn}: alerts on`, text };
}

function sevAr(s: "low" | "medium" | "high"): string {
  return s === "high" ? "مرتفع" : s === "medium" ? "متوسط" : "منخفض";
}
