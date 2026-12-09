"use client";

/**
 * Layout: header → site picker → tabs.
 *   Today   — verdict, what to do, 24 h timeline, AI copilot   (the answer)
 *   Charts  — KPIs, hourly schedule, yield / humidity / dust    (the details)
 *   Impact  — Protect · Threat · Evidence + monthly impact      (for judges & buyers)
 *   Compare — inland vs coastal
 *   Alerts  — WhatsApp / SMS / email sign-up
 */
import { useMemo, useState } from "react";
import { DEFAULT_SITE } from "@/lib/locations";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { DEFAULT_ASSUMPTIONS, DEFAULT_INPUTS, computeImpact, type ImpactAssumptions, type ImpactInputs } from "@/lib/impact";
import type { DictKey } from "@/lib/i18n";
import AlertSignup from "./AlertSignup";
import AskNafah from "./AskNafah";
import RegionMap from "./RegionMap";
import Simulator from "./Simulator";
import StageMode from "./StageMode";
import CompareView from "./CompareView";
import CopilotPanel from "./CopilotPanel";
import DayTimeline from "./DayTimeline";
import { DustChart, HumidityChart, YieldChart } from "./ForecastCharts";
import ImpactPanel from "./ImpactPanel";
import KpiCards from "./KpiCards";
import { useLang } from "./LangProvider";
import PrintReport from "./PrintReport";
import ProtectStrip from "./ProtectStrip";
import ScheduleStrip from "./ScheduleStrip";
import SiteSelector from "./SiteSelector";
import TodayCard from "./TodayCard";
import { Skeleton, useSiteName } from "./ui";
import { useForecast, type ForecastQuery } from "./useForecast";

type Tab = "today" | "map" | "whatif" | "charts" | "impact" | "compare" | "alerts";
const TABS: { id: Tab; key: DictKey }[] = [
  { id: "today", key: "tabToday" },
  { id: "map", key: "tabMap" },
  { id: "whatif", key: "tabWhatIf" },
  { id: "charts", key: "tabCharts" },
  { id: "impact", key: "tabImpact" },
  { id: "compare", key: "tabCompare" },
  { id: "alerts", key: "tabAlerts" },
];

export default function Dashboard() {
  const { t, lang, setLang } = useLang();
  const siteName = useSiteName();
  const [query, setQuery] = useState<ForecastQuery>({ site: DEFAULT_SITE.id });
  const [tab, setTab] = useState<Tab>("today");
  const [showWhy, setShowWhy] = useState(false);
  const [stage, setStage] = useState(false);
  const { data, error, loading } = useForecast(query);
  const [inputs, setInputs] = useState<ImpactInputs>(DEFAULT_INPUTS);
  const [assumptions, setAssumptions] = useState<ImpactAssumptions>(DEFAULT_ASSUMPTIONS);
  const impact = useMemo(
    () => (data ? computeImpact(data.analysis.next24h, inputs, assumptions, DEFAULT_AWG) : null),
    [data, inputs, assumptions],
  );

  const go = (next: Tab) => {
    setTab(next);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const usesSite = tab === "today" || tab === "charts" || tab === "impact";

  return (
    <>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 print:hidden">
        {/* Masthead */}
        <header className="rise flex flex-wrap items-end justify-between gap-6 border-b border-night-700 pb-6">
          <div className="flex items-end gap-4">
            <Logo />
            <div>
              <p className="label text-sand-300">{t("trackBadge")}</p>
              <h1 className="mt-1 text-5xl leading-none text-white sm:text-6xl">
                Nafah <span className="font-arabic text-4xl text-water-500 sm:text-5xl">نفح</span>
              </h1>
              <p className="mt-2 max-w-xl text-sm text-slate-400">{t("appTagline", { liters: DEFAULT_AWG.ratedLitersPerDay })}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-active" onClick={() => data && setStage(true)} disabled={!data}>
              ▶ {t("stageOpen")}
            </button>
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

        {/* Tabs */}
        <nav
          aria-label="Sections"
          className="sticky top-0 z-20 -mx-4 mt-5 overflow-x-auto bg-night-950/85 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0"
        >
          <div className="flex min-w-max gap-1">
            {TABS.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => go(x.id)}
                aria-current={tab === x.id ? "page" : undefined}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  tab === x.id ? "bg-white text-night-950" : "text-slate-400 hover:bg-night-800 hover:text-white"
                }`}
              >
                {t(x.key)}
              </button>
            ))}
          </div>
        </nav>

        {/* Site picker */}
        {usesSite && (
          <div className="mt-5">
            <SiteSelector value={query} onChange={setQuery} />
          </div>
        )}

        <div className="mt-5 space-y-5">
          {tab === "compare" && <CompareView />}
          {tab === "map" && (
            <RegionMap
              onOpen={(id) => {
                setQuery({ site: id });
                go("today");
              }}
            />
          )}
          {tab === "whatif" && <Simulator />}
          {tab === "alerts" && <AlertSignup defaultSite={"site" in query ? query.site : "liwa"} />}

          {usesSite &&
            (error ? (
              <div className="card border-red-500/40 text-sm text-red-300">{t("loadError", { error })}</div>
            ) : loading && !data ? (
              <div className="space-y-4">
                <Skeleton className="h-72" />
                <Skeleton className="h-28" />
              </div>
            ) : data ? (
              <div className={`space-y-5 transition-opacity ${loading ? "opacity-60" : ""}`}>
                {tab === "today" && (
                  <>
                    <TodayCard data={data} onAlerts={() => go("alerts")} onDetails={() => go("charts")} />
                    <DayTimeline data={data} />
                    <CopilotPanel query={query} />
                    <div className="rounded-2xl border border-night-700 bg-night-900/60">
                      <button
                        type="button"
                        onClick={() => setShowWhy((s) => !s)}
                        aria-expanded={showWhy}
                        className="flex w-full items-center justify-between px-5 py-3 text-sm text-slate-300"
                      >
                        <span>{t("whyToggle")}</span>
                        <span aria-hidden>{showWhy ? "▾" : "▸"}</span>
                      </button>
                      {showWhy && (
                        <div className="px-5 pb-5">
                          <ProtectStrip data={data} />
                        </div>
                      )}
                    </div>
                  </>
                )}

                {tab === "charts" && (
                  <>
                    <KpiCards data={data} />
                    <ScheduleStrip data={data} />
                    <YieldChart data={data} />
                    <div className="grid gap-4 lg:grid-cols-2">
                      <HumidityChart data={data} />
                      <DustChart data={data} />
                    </div>
                  </>
                )}

                {tab === "impact" && impact && (
                  <>
                    <ProtectStrip data={data} />
                    <ImpactPanel
                      data={data}
                      impact={impact}
                      inputs={inputs}
                      setInputs={setInputs}
                      assumptions={assumptions}
                      setAssumptions={setAssumptions}
                    />
                  </>
                )}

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
            ) : null)}
        </div>
      </main>
      {data && impact && <PrintReport data={data} impact={impact} inputs={inputs} assumptions={assumptions} />}
      {data && <AskNafah site={"site" in query ? query.site : "liwa"} siteLabel={siteName(data.site)} />}
      {stage && data && <StageMode data={data} onClose={() => setStage(false)} />}
    </>
  );
}

function Logo() {
  return (
    <svg width="56" height="56" viewBox="0 0 32 32" aria-hidden>
      <path d="M16 3c5 7 9 11.5 9 17a9 9 0 1 1-18 0c0-5.5 4-10 9-17Z" fill="#0E6B65" />
      <path d="M10 20c2.5-2 5-2 6 0s4 2 6 0" stroke="#F5EEE2" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
