"use client";

/**
 * Print-only Operations & Impact report (hidden on screen). "Print / save as
 * PDF" prints just this page — black on white, A4-friendly, in the active language.
 */
import type { ApiForecast } from "@/lib/api-types";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { mergeBlocks } from "@/lib/copilot/fallback";
import { IMPACT_ROWS, type ImpactAssumptions, type ImpactInputs, type ImpactResult } from "@/lib/impact";
import { modeKey, type DictKey } from "@/lib/i18n";
import { dayHourLabel, hourLabel, kwhL, num, windowLabel } from "@/lib/format";
import type { HourlyEstimate } from "@/lib/types";
import { useLang } from "./LangProvider";
import { useSiteName } from "./ui";

export default function PrintReport({
  data,
  impact,
  inputs,
  assumptions,
}: {
  data: ApiForecast;
  impact: ImpactResult;
  inputs: ImpactInputs;
  assumptions: ImpactAssumptions;
}) {
  const { t, lang } = useLang();
  const siteName = useSiteName();
  const n = data.analysis.next24h;
  const w = data.analysis.optimalWindow;
  const hours = data.analysis.hours.slice(0, 24).map((h) => ({ ...h, kwhPerLiter: h.kwhPerLiter ?? Infinity })) as HourlyEstimate[];
  const blocks = mergeBlocks(hours, DEFAULT_AWG);
  const source =
    data.source === "live" ? t("sourceLive") : data.sampleKind === "recorded" ? t("sourceRecorded", { date: data.fetchedAt.slice(0, 10) }) : t("sourceSample");

  return (
    <article className="hidden text-[11pt] leading-snug text-black print:block">
      <header className="mb-4 border-b-2 border-black pb-2">
        <h1 className="text-[18pt] font-bold">{t("reportTitle")}</h1>
        <p>
          {siteName(data.site)} · <span dir="ltr">{data.site.lat.toFixed(2)}°N, {data.site.lon.toFixed(2)}°E</span> · {t("trackBadge")}
        </p>
        <p className="text-[9pt]">{t("reportGenerated", { time: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", source })}</p>
      </header>

      <section className="mb-4 grid grid-cols-3 gap-3 text-[10pt]">
        <Box tag={t("protectTag")}>{t("protectBody")}</Box>
        <Box tag={t("threatTag")}>{t("threatBody")}</Box>
        <Box tag={t("evidenceTag")}>
          {t("evidenceBody", { site: siteName(data.site), liters: num(n.scheduledYieldL), saved: n.perLiterSavingPct })}.
        </Box>
      </section>

      <h2 className="mb-1 text-[13pt] font-bold">{t("reportKpis", { liters: DEFAULT_AWG.ratedLitersPerDay })}</h2>
      <table className="mb-4 w-full border-collapse text-[10pt]">
        <tbody>
          <Row k={t("kpiYield")} v={`${num(n.scheduledYieldL)} L · ${kwhL(n.avgKwhPerLiter)} kWh/L`} />
          <Row k={t("kpiEfficiency")} v={`${t("kpiScore", { score: n.efficiencyScore })} · ${t("kpiSaved", { saved: n.perLiterSavingPct })}`} />
          <Row k={t("kpiWindow")} v={w ? windowLabel(w.start, w.end, lang) : t("kpiWindowNone")} />
          <Row
            k={t("kpiFilter")}
            v={`${num(data.analysis.filterHealthPct)}% · ${
              !data.analysis.dust.required
                ? t("noDust")
                : data.analysis.dust.firstAlertTime
                  ? t("dustBanner", { time: data.analysis.dust.firstAlertTime.slice(11, 16), peak: num(data.analysis.dust.peakParticleLoad) })
                  : t("filterBanner", { health: num(data.analysis.filterHealthPct) })
            }`}
          />
        </tbody>
      </table>

      <h2 className="mb-1 text-[13pt] font-bold">{t("impactTitle")}</h2>
      <table className="mb-1 w-full border-collapse text-[10pt]">
        <thead>
          <tr className="border-b border-black">
            <th className="py-1 text-start">{t("colMetric")}</th>
            <th className="py-1 text-end">{t("colFarm")}</th>
            <th className="py-1 text-end">{t("colFleet", { units: inputs.units })}</th>
          </tr>
        </thead>
        <tbody>
          {IMPACT_ROWS.map((r) => {
            const unit = t(`unit_${r.unit}` as DictKey);
            return (
              <tr key={r.key} className="border-b border-gray-300">
                <td className="py-0.5">{t(`row_${r.key}` as DictKey)}</td>
                <td className="py-0.5 text-end tabular-nums">{num(impact.perFarm[r.key], r.dp)} {unit}</td>
                <td className="py-0.5 text-end tabular-nums">{num(impact.fleet[r.key], r.dp)} {unit}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {impact.energyCostPerLiterAed != null && impact.co2PerLiterKg != null && (
        <p className="mb-4 text-[9pt]">{t("impactHonest", { aed: impact.energyCostPerLiterAed.toFixed(2), co2: impact.co2PerLiterKg.toFixed(2) })}</p>
      )}

      <h2 className="mb-1 text-[13pt] font-bold">{t("reportSchedule")}</h2>
      <table className="mb-4 w-full border-collapse text-[10pt]" style={{ breakInside: "avoid" }}>
        <tbody>
          {blocks.map((b) => (
            <tr key={b.from} className="border-b border-gray-300">
              <td className="py-0.5 tabular-nums" dir="ltr">
                {dayHourLabel(b.from, lang)}–{hourLabel(b.to)}
              </td>
              <td className="py-0.5 font-semibold">{t(modeKey(b.mode))}</td>
              <td className="py-0.5">{lang === "ar" ? b.reason_ar : b.reason_en}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mb-1 text-[13pt] font-bold">{t("reportAssumptions")}</h2>
      <p className="text-[9pt]">
        {t("inUnits")}: {inputs.units} · {t("inNeed")}: {num(inputs.farmDailyNeedL)} · {t("inTariff")}: {inputs.tariffAedPerKwh} · {t("inRating")}:{" "}
        {num(inputs.unitRatingLpd)} · {t("asDays")}: {assumptions.daysPerMonth} · {t("asTruckCap")}: {num(assumptions.truckCapacityL)} · {t("asTruckKm")}:{" "}
        {assumptions.truckRoundTripKm} · {t("asTruckCo2")}: {assumptions.truckKgCo2PerKm} · {t("asGrid")}: {assumptions.gridKgCo2PerKwh}
      </p>
      <p className="mt-2 text-[9pt]">{t("asNote")}</p>
      <p className="mt-1 text-[9pt]">{t("footer", { kw: DEFAULT_AWG.ratedPowerKw })}</p>
    </article>
  );
}

function Box({ tag, children }: { tag: string; children: React.ReactNode }) {
  return (
    <div className="border border-black p-2">
      <div className="mb-0.5 text-[8pt] font-bold uppercase">{tag}</div>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <tr className="border-b border-gray-300">
      <td className="w-1/3 py-0.5 font-semibold">{k}</td>
      <td className="py-0.5">{v}</td>
    </tr>
  );
}
