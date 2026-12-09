"use client";

import type { ReactNode } from "react";
import type { ApiForecast } from "@/lib/api-types";
import type { DictKey } from "@/lib/i18n";
import { kwhL, num, windowLabel } from "@/lib/format";
import { useLang } from "./LangProvider";
import { Modelled } from "./ui";

function filterStatus(health: number): { icon: string; key: DictKey; cls: string } {
  if (health >= 70) return { icon: "✓", key: "filterGood", cls: "text-[#0aac23] border-[#0aac23]/40 bg-[#0aac23]/10" };
  if (health >= 40) return { icon: "!", key: "filterSoon", cls: "text-[#A8620A] border-[#A8620A]/40 bg-[#A8620A]/10" };
  return { icon: "✕", key: "filterNow", cls: "text-[#A12626] border-[#dc3c3d]/50 bg-[#dc3c3d]/10" };
}

export default function KpiCards({ data }: { data: ApiForecast }) {
  const { t, lang } = useLang();
  const a = data.analysis;
  const n = a.next24h;
  const saved = n.perLiterSavingPct;
  const fs = filterStatus(a.filterHealthPct);
  const w = a.optimalWindow;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label={t("kpiYield")} value={`${num(n.scheduledYieldL)} L`}>
        {t("kpiYieldSub", { kwh: num(n.scheduledEnergyKwh), possible: num(n.continuousYieldL) })}
      </Kpi>

      <Kpi label={t("kpiWindow")} value={w ? windowLabel(w.start, w.end, lang) : t("kpiWindowNone")} small>
        {w ? t("kpiWindowSub", { hours: w.hours, liters: num(w.yieldL), kwhl: kwhL(w.avgKwhPerLiter) }) : t("kpiWindowNoneSub")}
      </Kpi>

      <Kpi label={t("kpiEfficiency")} value={`${kwhL(n.avgKwhPerLiter)} kWh/L`}>
        <span className="me-2 inline-flex items-center gap-1 rounded-full bg-night-700 px-2 py-0.5 text-xs text-slate-200">
          {t("kpiScore", { score: n.efficiencyScore })}
        </span>
        {saved > 0 ? t("kpiSaved", { saved }) : t("kpiSame")}
      </Kpi>

      <Kpi label={t("kpiFilter")} value={`${num(a.filterHealthPct)}%`}>
        <span className={`me-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${fs.cls}`}>
          <span aria-hidden>{fs.icon}</span> {t(fs.key)}
        </span>
        {a.dust.firstAlertTime ? (
          <span className="text-[#A8620A]">⚠ {t("dustFrom", { time: a.dust.firstAlertTime.slice(11, 16) })}</span>
        ) : (
          t("noDust")
        )}
      </Kpi>
    </div>
  );
}

function Kpi({ label, value, children, small = false }: { label: string; value: string; children: ReactNode; small?: boolean }) {
  return (
    <div className="card flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        <Modelled />
      </div>
      <div dir="auto" className={`${small ? "text-xl" : "text-3xl"} font-semibold tabular-nums text-white`}>
        {value}
      </div>
      <div className="text-sm text-slate-400">{children}</div>
    </div>
  );
}
