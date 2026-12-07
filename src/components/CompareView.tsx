"use client";

/**
 * Inland vs. coastal comparison — why hyper-local forecasting matters.
 * Two sites, same unit, same 48 h: potential output (L/h) side by side.
 */
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ApiForecast } from "@/lib/api-types";
import { SITES } from "@/lib/locations";
import { C, axisProps, tooltipStyle } from "@/lib/chartTheme";
import { dayHourLabel, hourLabel, kwhL, num, windowLabel } from "@/lib/format";
import { useForecast } from "./useForecast";
import { Card, Modelled, Skeleton, SourceBadge, useSiteName } from "./ui";
import { useLang } from "./LangProvider";
import type { DictKey } from "@/lib/i18n";
import { Legend } from "./ForecastCharts";

export default function CompareView() {
  const [a, setA] = useState("liwa");
  const [b, setB] = useState("ruwais");
  const fa = useForecast({ site: a });
  const fb = useForecast({ site: b });
  const ready = fa.data && fb.data;
  const { t } = useLang();
  const siteName = useSiteName();

  return (
    <div className="space-y-4">
      <Card
        title={t("compareTitle")}
        right={
          <div className="flex items-center gap-2 text-sm">
            <SitePick value={a} onChange={setA} swatch={C.series1} />
            <span className="text-slate-500">{t("vs")}</span>
            <SitePick value={b} onChange={setB} swatch={C.series2} />
          </div>
        }
      >
        {fa.error || fb.error ? (
          <p className="text-sm text-red-300">{t("loadError", { error: String(fa.error ?? fb.error) })}</p>
        ) : !ready ? (
          <Skeleton className="h-72" />
        ) : (
          <>
            <Insight A={fa.data!} B={fb.data!} />
            <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.6fr]">
              <MetricsTable A={fa.data!} B={fb.data!} />
              <OverlayChart A={fa.data!} B={fb.data!} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <SourceBadge data={fa.data!} prefix={siteName(fa.data!.site)} />
              <SourceBadge data={fb.data!} prefix={siteName(fb.data!.site)} />
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

function SitePick({ value, onChange, swatch }: { value: string; onChange: (v: string) => void; swatch: string }) {
  const { t } = useLang();
  const siteName = useSiteName();
  return (
    <label className="inline-flex items-center gap-2">
      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: swatch }} />
      <select className="btn" value={value} onChange={(e) => onChange(e.target.value)}>
        {SITES.map((s) => (
          <option key={s.id} value={s.id}>
            {siteName(s)} ({t(s.zone)})
          </option>
        ))}
      </select>
    </label>
  );
}

function Insight({ A, B }: { A: ApiForecast; B: ApiForecast }) {
  const { t } = useLang();
  const siteName = useSiteName();
  const ya = A.analysis.next24h.scheduledYieldL;
  const yb = B.analysis.next24h.scheduledYieldL;
  const ka = A.analysis.next24h.avgKwhPerLiter;
  const kb = B.analysis.next24h.avgKwhPerLiter;
  if (ya === 0 && yb === 0) {
    return <p className="text-sm text-slate-300">{t("compareNone")}</p>;
  }
  const [hi, lo, yHi, yLo] = ya >= yb ? [A, B, ya, yb] : [B, A, yb, ya];
  const more = yLo > 0 ? Math.round(((yHi - yLo) / yLo) * 100) : null;
  return (
    <p className="text-sm text-slate-300">
      {t("compareInsight", {
        hi: num(yHi),
        hiSite: siteName(hi.site),
        lo: num(yLo),
        loSite: siteName(lo.site),
        more: more != null ? t("compareMore", { pct: more }) : "",
      })}{" "}
      <span dir="ltr" className="whitespace-nowrap text-slate-400">({kwhL(ka)} / {kwhL(kb)} kWh/L)</span> <Modelled />
    </p>
  );
}

function MetricsTable({ A, B }: { A: ApiForecast; B: ApiForecast }) {
  const { t, lang } = useLang();
  const siteName = useSiteName();
  const rows: [DictKey, (d: ApiForecast) => string][] = [
    ["rowYield", (d) => `${num(d.analysis.next24h.scheduledYieldL)} L`],
    ["rowEnergy", (d) => `${num(d.analysis.next24h.scheduledEnergyKwh)} kWh`],
    ["rowKwhl", (d) => kwhL(d.analysis.next24h.avgKwhPerLiter)],
    ["rowScore", (d) => `${d.analysis.next24h.efficiencyScore}/100`],
    ["rowWindow", (d) => (d.analysis.optimalWindow ? windowLabel(d.analysis.optimalWindow.start, d.analysis.optimalWindow.end, lang) : "—")],
    ["rowRunHours", (d) => String(d.analysis.hours.slice(0, 24).filter((h) => h.mode !== "standby").length)],
    ["rowPeakDust", (d) => (d.analysis.dust.peakParticleLoad != null ? `${num(d.analysis.dust.peakParticleLoad)} µg/m³` : "—")],
    ["rowFilter", (d) => `${num(d.analysis.filterHealthPct)}%`],
  ];
  return (
    <table className="w-full text-start text-sm">
      <thead>
        <tr className="text-start text-xs text-slate-400">
          <th className="py-1.5 text-start font-medium">{t("compareHeader")}</th>
          <th className="py-1.5 font-medium">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: C.series1 }} />
            {siteName(A.site)}
          </th>
          <th className="py-1.5 font-medium">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: C.series2 }} />
            {siteName(B.site)}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-night-700">
        {rows.map(([label, f]) => (
          <tr key={label}>
            <td className="py-1.5 text-slate-400">{t(label)}</td>
            <td dir="auto" className="py-1.5 tabular-nums text-white">{f(A)}</td>
            <td dir="auto" className="py-1.5 tabular-nums text-white">{f(B)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OverlayChart({ A, B }: { A: ApiForecast; B: ApiForecast }) {
  const { t, lang } = useLang();
  const siteName = useSiteName();
  const byTime = new Map(B.analysis.hours.map((h) => [h.time, h]));
  const rows = A.analysis.hours.map((h) => ({
    time: h.time,
    a: h.potentialYieldLph,
    b: byTime.get(h.time)?.potentialYieldLph ?? null,
  }));
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>{t("overlayTitle")}</span>
        <span className="flex gap-3">
          <Legend swatch={C.series1} label={siteName(A.site)} />
          <Legend swatch={C.series2} label={siteName(B.site)} />
        </span>
      </div>
      <div dir="ltr" className="h-60">
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <XAxis dataKey="time" {...axisProps} tickFormatter={hourLabel} interval={5} />
            <YAxis {...axisProps} width={44} />
            <Tooltip
              {...tooltipStyle}
              labelFormatter={(l) => dayHourLabel(String(l), lang)}
              formatter={(v, name) => [`${num(Number(v), 1)} L/h`, name === "a" ? siteName(A.site) : siteName(B.site)]}
            />
            <Line type="monotone" dataKey="a" stroke={C.series1} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
            <Line type="monotone" dataKey="b" stroke={C.series2} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
