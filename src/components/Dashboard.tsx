"use client";

import { useMemo, useState } from "react";
import { DEFAULT_SITE } from "@/lib/locations";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { severityKey } from "@/lib/i18n";
import { num } from "@/lib/format";
import { DEFAULT_ASSUMPTIONS, DEFAULT_INPUTS, computeImpact, type ImpactAssumptions, type ImpactInputs } from "@/lib/impact";
import CompareView from "./CompareView";
import CopilotPanel from "./CopilotPanel";
import { DustChart, HumidityChart, YieldChart } from "./ForecastCharts";
import ImpactPanel from "./ImpactPanel";
import KpiCards from "./KpiCards";
import { useLang } from "./LangProvider";
import PrintReport from "./PrintReport";
import ProtectStrip from "./ProtectStrip";
import ScheduleStrip from "./ScheduleStrip";
import SiteSelector from "./SiteSelector";
import { Skeleton, SourceBadge, useSiteName } from "./ui";
import { useForecast, type ForecastQuery } from "./useForecast";

type Tab = "site" | "compare";

export default function Dashboard() {
  const { t, lang, setLang } = useLang();
  const siteName = useSiteName();
  const [query, setQuery] = useState<ForecastQuery>({ site: DEFAULT_SITE.id });
  const [tab, setTab] = useState<Tab>("site");
  const { data, error, loading } = useForecast(query);
  const dust = data?.analysis.dust;
  const [inputs, setInputs] = useState<ImpactInputs>(DEFAULT_INPUTS);
  const [assumptions, setAssumptions] = useState<ImpactAssumptions>(DEFAULT_ASSUMPTIONS);
  const impact = useMemo(
    () => (data ? computeImpact(data.analysis.next24h, inputs, assumptions, DEFAULT_AWG) : null),
    [data, inputs, assumptions],
  );

  return (
    <>
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:py-8 print:hidden">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Logo />
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Nafah AI <span className="font-arabic text-water-300">نفح</span>
            </h1>
          </div>
          <p className="mt-1 text-sm text-slate-400">{t("appTagline", { liters: DEFAULT_AWG.ratedLitersPerDay })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-sand-500/40 px-3 py-1 text-xs text-sand-300">{t("trackBadge")}</span>
          <nav className="flex rounded-lg border border-night-600 p-0.5" aria-label="View">
            {(["site", "compare"] as Tab[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setTab(v)}
                className={`rounded-md px-3 py-1 text-sm ${tab === v ? "bg-water-600/30 text-white" : "text-slate-400 hover:text-white"}`}
              >
                {v === "site" ? t("tabSite") : t("tabCompare")}
              </button>
            ))}
          </nav>
          <button
            type="button"
            className="btn"
            onClick={() => setLang(lang === "en" ? "ar" : "en")}
            lang={lang === "en" ? "ar" : "en"}
            aria-label={lang === "en" ? "Switch to Arabic" : "التبديل إلى الإنجليزية"}
          >
            {t("langToggle")}
          </button>
        </div>
      </header>

      <ProtectStrip data={tab === "site" ? data : null} />

      {tab === "compare" ? (
        <CompareView />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SiteSelector value={query} onChange={setQuery} />
            {data && <SourceBadge data={data} />}
          </div>

          {error ? (
            <div className="card border-red-500/40 text-sm text-red-300">{t("loadError", { error })}</div>
          ) : loading && !data ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-36" />
                ))}
              </div>
              <Skeleton className="h-72" />
            </div>
          ) : data ? (
            <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
              {dust?.required && (
                <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#fbb315]/40 bg-[#fbb315]/10 px-4 py-3 text-sm text-[#fde7a8]">
                  <span aria-hidden className="text-lg leading-none">
                    ⚠
                  </span>
                  <span>
                    <b className="uppercase tracking-wide">{t(severityKey(dust.severity))} · </b>
                    {dust.firstAlertTime
                      ? t("dustBanner", { time: dust.firstAlertTime.slice(11, 16), peak: num(dust.peakParticleLoad) })
                      : t("filterBanner", { health: num(data.analysis.filterHealthPct) })}
                  </span>
                </div>
              )}
              <KpiCards data={data} />
              <CopilotPanel query={query} />
              {impact && (
                <ImpactPanel
                  data={data}
                  impact={impact}
                  inputs={inputs}
                  setInputs={setInputs}
                  assumptions={assumptions}
                  setAssumptions={setAssumptions}
                />
              )}
              <ScheduleStrip data={data} />
              <YieldChart data={data} />
              <div className="grid gap-4 lg:grid-cols-2">
                <HumidityChart data={data} />
                <DustChart data={data} />
              </div>
              <p className="text-xs text-slate-500">
                {t("footer", { kw: DEFAULT_AWG.ratedPowerKw })} {siteName(data.site)} ·{" "}
                <span dir="ltr">
                  {data.site.lat.toFixed(2)}°N, {data.site.lon.toFixed(2)}°E
                </span>{" "}
                ·{" "}
                <a className="text-water-300 hover:text-white" href="/openapi.json" target="_blank" rel="noreferrer">
                  {t("apiLink")}: <span dir="ltr">GET /api/v1/forecast</span>
                </a>
              </p>
            </div>
          ) : null}
        </>
      )}
    </main>
    {tab === "site" && data && impact && <PrintReport data={data} impact={impact} inputs={inputs} assumptions={assumptions} />}
    </>
  );
}

function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <path d="M16 3c5 7 9 11.5 9 17a9 9 0 1 1-18 0c0-5.5 4-10 9-17Z" fill="#1fa79a" />
      <path d="M10 20c2.5-2 5-2 6 0s4 2 6 0" stroke="#e9d3a8" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
