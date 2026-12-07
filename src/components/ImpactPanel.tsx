"use client";

import { useState } from "react";
import type { ApiForecast } from "@/lib/api-types";
import { DEFAULT_ASSUMPTIONS, DEFAULT_INPUTS, IMPACT_ROWS, type ImpactAssumptions, type ImpactInputs, type ImpactResult } from "@/lib/impact";
import type { DictKey } from "@/lib/i18n";
import { buildReportCsv } from "@/lib/report";
import { num } from "@/lib/format";
import { useLang } from "./LangProvider";
import { Card, Modelled, useSiteName } from "./ui";

/** Rows shown as headline evidence (highlighted); the rest are honest costs. */
const HEADLINE = new Set(["groundwaterOffsetL", "energySavedKwh", "costSavedAed", "truckTripsAvoided", "schedulingCo2AvoidedKg"]);

export default function ImpactPanel({
  data,
  impact,
  inputs,
  setInputs,
  assumptions,
  setAssumptions,
}: {
  data: ApiForecast;
  impact: ImpactResult;
  inputs: ImpactInputs;
  setInputs: (i: ImpactInputs) => void;
  assumptions: ImpactAssumptions;
  setAssumptions: (a: ImpactAssumptions) => void;
}) {
  const { t, lang } = useLang();
  const siteName = useSiteName();
  const [open, setOpen] = useState(false);
  const noWater = data.analysis.next24h.scheduledYieldL <= 0;

  function downloadCsv() {
    const csv = buildReportCsv(data, impact, inputs, assumptions, lang);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `nafah-report-${data.site.id}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          {t("impactTitle")} <Modelled />
        </span>
      }
      right={
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={downloadCsv}>
            ⤓ {t("exportCsv")}
          </button>
          <button type="button" className="btn" onClick={() => window.print()}>
            ⎙ {t("exportPdf")}
          </button>
        </div>
      }
      className="border-sand-500/30"
    >
      <p className="mb-4 text-sm text-slate-400">{t("impactIntro", { site: siteName(data.site), days: assumptions.daysPerMonth })}</p>

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5">
          <span className="label block">{t("inUnits")}</span>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={50}
              value={inputs.units}
              onChange={(e) => setInputs({ ...inputs, units: Number(e.target.value) })}
              className="w-full accent-[#1fa79a]"
            />
            <span className="w-8 text-end text-lg font-semibold tabular-nums text-white">{inputs.units}</span>
          </div>
        </label>
        <NumberField label={t("inNeed")} value={inputs.farmDailyNeedL} step={50} min={1} onChange={(v) => setInputs({ ...inputs, farmDailyNeedL: v })} />
        <NumberField label={t("inTariff")} value={inputs.tariffAedPerKwh} step={0.01} min={0} onChange={(v) => setInputs({ ...inputs, tariffAedPerKwh: v })} />
        <NumberField label={t("inRating")} value={inputs.unitRatingLpd} step={100} min={1} onChange={(v) => setInputs({ ...inputs, unitRatingLpd: v })} />
      </div>

      {noWater ? (
        <p className="rounded-xl bg-night-800 px-4 py-3 text-sm text-slate-300">{t("impactNoWater")}</p>
      ) : (
        <ImpactTable impact={impact} units={inputs.units} />
      )}

      {impact.energyCostPerLiterAed != null && impact.co2PerLiterKg != null && (
        <p className="mt-3 text-xs text-slate-400">
          ⓘ {t("impactHonest", { aed: impact.energyCostPerLiterAed.toFixed(2), co2: impact.co2PerLiterKg.toFixed(2) })}
        </p>
      )}

      <div className="mt-4 border-t border-night-700 pt-3">
        <button type="button" className="text-sm text-water-300 hover:text-white" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "▾" : "▸"} {t("assumptionsTitle")}
        </button>
        {open && (
          <div className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <NumberField label={t("asDays")} value={assumptions.daysPerMonth} step={1} min={1} onChange={(v) => setAssumptions({ ...assumptions, daysPerMonth: v })} />
              <NumberField label={t("asTruckCap")} value={assumptions.truckCapacityL} step={1000} min={1} onChange={(v) => setAssumptions({ ...assumptions, truckCapacityL: v })} />
              <NumberField label={t("asTruckKm")} value={assumptions.truckRoundTripKm} step={10} min={0} onChange={(v) => setAssumptions({ ...assumptions, truckRoundTripKm: v })} />
              <NumberField label={t("asTruckCo2")} value={assumptions.truckKgCo2PerKm} step={0.1} min={0} onChange={(v) => setAssumptions({ ...assumptions, truckKgCo2PerKm: v })} />
              <NumberField label={t("asGrid")} value={assumptions.gridKgCo2PerKwh} step={0.01} min={0} onChange={(v) => setAssumptions({ ...assumptions, gridKgCo2PerKwh: v })} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">{t("asNote")}</p>
              <button
                type="button"
                className="btn text-xs"
                onClick={() => {
                  setInputs(DEFAULT_INPUTS);
                  setAssumptions(DEFAULT_ASSUMPTIONS);
                }}
              >
                {t("reset")}
              </button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

export function ImpactTable({ impact, units, compact = false }: { impact: ImpactResult; units: number; compact?: boolean }) {
  const { t } = useLang();
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-slate-400">
          <th className="py-1.5 text-start font-medium">{t("colMetric")}</th>
          <th className="py-1.5 text-end font-medium">{t("colFarm")}</th>
          <th className="py-1.5 text-end font-medium">{t("colFleet", { units })}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-night-700">
        {IMPACT_ROWS.map((r) => {
          const head = HEADLINE.has(r.key);
          const unit = t(`unit_${r.unit}` as DictKey);
          return (
            <tr key={r.key} className={head && !compact ? "text-white" : "text-slate-400"}>
              <td className="py-1.5">
                {head && !compact && <span className="me-2 inline-block h-2 w-2 rounded-full bg-water-400" aria-hidden />}
                {t(`row_${r.key}` as DictKey)}
              </td>
              <td className="py-1.5 text-end tabular-nums">
                {num(impact.perFarm[r.key], r.dp)} <span className="text-xs text-slate-500">{unit}</span>
              </td>
              <td className={`py-1.5 text-end tabular-nums ${head && !compact ? "font-semibold" : ""}`}>
                {num(impact.fleet[r.key], r.dp)} <span className="text-xs text-slate-500">{unit}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function NumberField({ label, value, step, min, onChange }: { label: string; value: number; step: number; min: number; onChange: (v: number) => void }) {
  return (
    <label className="space-y-1.5">
      <span className="label block">{label}</span>
      <input
        type="number"
        dir="ltr"
        className="btn w-full tabular-nums"
        value={value}
        step={step}
        min={min}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
    </label>
  );
}
