"use client";

/**
 * The first thing people see: one verdict in plain words, what to do and when,
 * and three big numbers. Details live in the other tabs.
 */
import type { ReactNode } from "react";
import type { ApiForecast } from "@/lib/api-types";
import { buildInsights, type Verdict } from "@/lib/insights";
import { dayHourLabel, hourLabel, kwhL, num } from "@/lib/format";
import type { DictKey } from "@/lib/i18n";
import { useLang } from "./LangProvider";
import { Modelled, SourceBadge, useSiteName } from "./ui";

const VERDICT: Record<Verdict, { icon: string; ring: string; glow: string; text: string }> = {
  great: { icon: "💧", ring: "border-water-400/50", glow: "from-water-500/25", text: "text-water-300" },
  good: { icon: "💧", ring: "border-water-500/40", glow: "from-water-600/20", text: "text-water-300" },
  limited: { icon: "🌙", ring: "border-sand-500/40", glow: "from-sand-500/15", text: "text-sand-300" },
  none: { icon: "⏸", ring: "border-night-600", glow: "from-night-700/40", text: "text-slate-300" },
};

export default function TodayCard({ data, onAlerts, onDetails }: { data: ApiForecast; onAlerts: () => void; onDetails: () => void }) {
  const { t, lang } = useLang();
  const siteName = useSiteName();
  const ins = buildInsights(data);
  const v = VERDICT[ins.verdict];
  const time = (s: string) => (s.slice(0, 10) === ins.blocks[0]?.start.slice(0, 10) ? hourLabel(s) : dayHourLabel(s, lang));

  return (
    <section className={`relative overflow-hidden rounded-3xl border ${v.ring} bg-night-900/90 shadow-2xl shadow-black/30`}>
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${v.glow} via-transparent to-transparent`} />
      <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.25fr_1fr]">
        {/* Verdict + actions */}
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
            <span>{t("todayFor", { site: siteName(data.site) })}</span>
            <SourceBadge data={data} />
          </div>
          <h2 className="mt-3 flex items-start gap-3 text-2xl font-semibold leading-tight text-white sm:text-3xl">
            <span aria-hidden className="text-3xl leading-none">{v.icon}</span>
            <span>{t(`verdict_${ins.verdict}` as DictKey)}</span>
          </h2>

          <ul className="mt-6 space-y-3">
            {ins.runBlock && (
              <Action tone="run" title={t("actRun")}>
                {t("actRunBody", { start: time(ins.runBlock.start), end: time(ins.runBlock.end), liters: num(ins.runBlock.liters) })}
              </Action>
            )}
            {ins.pauseBlock && (
              <Action tone="pause" title={t("actPause")}>
                {t("actPauseBody", { start: time(ins.pauseBlock.start), end: time(ins.pauseBlock.end) })}
              </Action>
            )}
            {ins.dust ? (
              <Action tone="warn" title={t("actFilter")}>
                {t("actFilterBody", { time: hourLabel(ins.dust.from), peak: num(ins.dust.peak) })}
              </Action>
            ) : (
              <Action tone="ok" title={t("actFilterOk")}>
                {t("actFilterOkBody")}
              </Action>
            )}
          </ul>

          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={onAlerts} className="rounded-xl bg-water-500 px-4 py-2.5 text-sm font-semibold text-night-950 shadow-lg shadow-water-500/20 transition hover:bg-water-400">
              🔔 {t("ctaAlerts")}
            </button>
            <button type="button" onClick={onDetails} className="rounded-xl border border-night-600 px-4 py-2.5 text-sm text-slate-200 transition hover:border-water-500">
              {t("seeDetails")} →
            </button>
          </div>
        </div>

        {/* Big numbers */}
        <div className="grid content-start gap-3 sm:grid-cols-3 lg:grid-cols-1">
          <Stat label={t("statWater")} value={`${num(ins.liters)}`} unit="L" />
          <Stat label={t("statEnergy")} value={kwhL(ins.kwhPerLiter)} unit="kWh/L" />
          <Stat
            label={t("statSaving")}
            value={ins.savingPct > 0 ? `−${ins.savingPct}%` : "0%"}
            unit=""
            sub={t("statSavingSub")}
            accent
          />
          <div className="sm:col-span-3 lg:col-span-1">
            <Modelled />
          </div>
        </div>
      </div>
    </section>
  );
}

const TONES = {
  run: { dot: "bg-water-400", ring: "bg-water-500/15 text-water-300", icon: "▶" },
  pause: { dot: "bg-slate-500", ring: "bg-night-700 text-slate-300", icon: "⏸" },
  warn: { dot: "bg-[#fbb315]", ring: "bg-[#fbb315]/15 text-[#fbb315]", icon: "⚠" },
  ok: { dot: "bg-[#0aac23]", ring: "bg-[#0aac23]/15 text-[#5bd36b]", icon: "✓" },
} as const;

function Action({ tone, title, children }: { tone: keyof typeof TONES; title: string; children: ReactNode }) {
  const s = TONES[tone];
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-night-700 bg-night-950/40 px-4 py-3">
      <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ${s.ring}`}>
        {s.icon}
      </span>
      <div className="min-w-0">
        <div className="text-sm font-semibold text-white">{title}</div>
        <div dir="auto" className="text-sm text-slate-300">
          {children}
        </div>
      </div>
    </li>
  );
}

function Stat({ label, value, unit, sub, accent = false }: { label: string; value: string; unit: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-night-700 bg-night-950/50 px-5 py-4">
      <div className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</div>
      <div dir="ltr" className={`mt-1 text-start text-4xl font-semibold tabular-nums ${accent ? "text-water-300" : "text-white"}`}>
        {value}
        {unit && <span className="ms-1.5 text-base font-normal text-slate-400">{unit}</span>}
      </div>
      {sub && <div className="text-xs text-slate-400">{sub}</div>}
    </div>
  );
}
