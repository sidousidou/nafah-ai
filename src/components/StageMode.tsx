"use client";

/**
 * Stage mode — a full-screen, projector-scale walkthrough for the 3-minute
 * pitch, built from live data: Protect → Threat → Today → Region → Impact → Ask.
 * ← / → / Space to move, Esc to leave.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ApiForecast } from "@/lib/api-types";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { buildInsights } from "@/lib/insights";
import { computeImpact, DEFAULT_ASSUMPTIONS, DEFAULT_INPUTS } from "@/lib/impact";
import { hourLabel, kwhL, num } from "@/lib/format";
import type { DictKey } from "@/lib/i18n";
import { useLang } from "./LangProvider";
import { useAllSites } from "./RegionMap";
import { useSiteName } from "./ui";

export default function StageMode({ data, onClose }: { data: ApiForecast; onClose: () => void }) {
  const { t, lang, setLang } = useLang();
  const siteName = useSiteName();
  const [i, setI] = useState(0);
  const all = useAllSites();
  const ins = buildInsights(data);
  const impact = useMemo(() => computeImpact(data.analysis.next24h, DEFAULT_INPUTS, DEFAULT_ASSUMPTIONS, DEFAULT_AWG), [data]);
  const regional = all
    .filter((s) => s.data)
    .map((s) => ({ site: s.site, liters: buildInsights(s.data as ApiForecast).liters }))
    .sort((a, b) => b.liters - a.liters);

  const scenes: { key: DictKey; body: ReactNode }[] = [
    {
      key: "stProtectK",
      body: (
        <>
          <h2 className="text-[clamp(48px,7vw,112px)] leading-[0.95] text-white">{t("stProtectH")}</h2>
          <p className="mt-8 max-w-3xl text-[clamp(20px,2vw,30px)] text-slate-300">{t("protectBody")}</p>
        </>
      ),
    },
    {
      key: "stThreatK",
      body: (
        <>
          <h2 className="text-[clamp(48px,7vw,112px)] leading-[0.95] text-white">{t("stThreatH")}</h2>
          <p className="mt-8 max-w-3xl text-[clamp(20px,2vw,30px)] text-slate-300">{t("threatBody")}</p>
        </>
      ),
    },
    {
      key: "stTodayK",
      body: (
        <>
          <p className="text-[clamp(18px,1.6vw,24px)] text-slate-500">{t("todayFor", { site: siteName(data.site) })} · {data.source === "live" ? t("sourceLive") : t("sourceSample")}</p>
          <h2 className="mt-3 text-[clamp(44px,6vw,96px)] leading-[0.95] text-white">{t(`verdict_${ins.verdict}` as DictKey)}</h2>
          <div className="mt-10 grid max-w-5xl grid-cols-3 gap-6">
            <StageStat label={t("statWater")} value={num(ins.liters)} unit="L" />
            <StageStat label={t("statEnergy")} value={kwhL(ins.kwhPerLiter)} unit="kWh/L" />
            <StageStat label={t("statSavingSub")} value={`−${ins.savingPct}%`} unit="" accent />
          </div>
          {ins.runBlock && (
            <p className="mt-8 text-[clamp(20px,2vw,30px)] text-slate-300">
              ▶ {t("actRun")} {hourLabel(ins.runBlock.start)}–{hourLabel(ins.runBlock.end)} {ins.dust ? `· ⚠ ${t("actFilter")} ${hourLabel(ins.dust.from)}` : ""}
            </p>
          )}
        </>
      ),
    },
    {
      key: "stRegionK",
      body: (
        <>
          <h2 className="text-[clamp(44px,6vw,96px)] leading-[0.95] text-white">{t("stRegionH")}</h2>
          <div className="mt-10 max-w-4xl space-y-4">
            {regional.map((r) => {
              const max = Math.max(1, regional[0]?.liters ?? 1);
              return (
                <div key={r.site.id} className="flex items-center gap-6">
                  <span className="w-56 shrink-0 text-[clamp(18px,1.8vw,28px)] text-slate-200">{siteName(r.site)}</span>
                  <div className="h-10 flex-1 overflow-hidden rounded-full bg-night-800">
                    <div className="h-full rounded-full bg-water-500 transition-all duration-700" style={{ width: `${(r.liters / max) * 100}%` }} />
                  </div>
                  <span dir="ltr" className="display w-28 text-end text-[clamp(28px,3vw,44px)] tabular-nums text-white">
                    {num(r.liters)} <span className="font-sans text-base text-slate-500">L</span>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ),
    },
    {
      key: "stImpactK",
      body: (
        <>
          <h2 className="text-[clamp(44px,6vw,96px)] leading-[0.95] text-white">{t("stImpactH")}</h2>
          <div className="mt-10 grid max-w-5xl grid-cols-3 gap-6">
            <StageStat label={t("row_groundwaterOffsetL")} value={num(impact.fleet.groundwaterOffsetL)} unit="L" accent />
            <StageStat label={t("row_costSavedAed")} value={num(impact.fleet.costSavedAed)} unit={t("unit_AED")} />
            <StageStat label={t("row_schedulingCo2AvoidedKg")} value={num(impact.fleet.schedulingCo2AvoidedKg)} unit="kg" />
          </div>
          <p className="mt-8 text-[clamp(16px,1.4vw,22px)] text-slate-500">{t("stImpactNote")}</p>
        </>
      ),
    },
    {
      key: "stAskK",
      body: (
        <>
          <h2 className="text-[clamp(48px,7vw,112px)] leading-[0.95] text-white">{t("stAskH")}</h2>
          <p className="mt-8 max-w-3xl text-[clamp(20px,2vw,30px)] text-slate-300">{t("stAskBody")}</p>
          <p dir="ltr" className="display mt-10 text-start text-[clamp(28px,3vw,48px)] text-water-500">nafah-ai.vercel.app</p>
        </>
      ),
    },
  ];

  const go = useCallback((d: number) => setI((x) => Math.min(scenes.length - 1, Math.max(0, x + d))), [scenes.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") go(lang === "ar" ? -1 : 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(lang === "ar" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {}
    return () => {
      window.removeEventListener("keydown", onKey);
      try {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      } catch {}
    };
  }, [go, onClose, lang]);

  const s = scenes[i];
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-night-950 print:hidden">
      <div className="flex items-center justify-between px-10 py-6">
        <span className="display text-3xl text-white">
          Nafah <span className="font-arabic text-water-500">نفح</span>
        </span>
        <div className="flex items-center gap-3">
          <button type="button" className="btn" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
            {t("langToggle")}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t("stExit")} · Esc
          </button>
        </div>
      </div>

      <div key={i} className="rise flex flex-1 flex-col justify-center px-[8vw]">
        <p className="label text-[13px] text-sand-300">
          {String(i + 1).padStart(2, "0")} / {String(scenes.length).padStart(2, "0")} · {t(s.key)}
        </p>
        <div className="mt-5">{s.body}</div>
      </div>

      <div className="flex items-center gap-4 px-10 pb-8">
        <button type="button" className="btn" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous">
          ←
        </button>
        <div className="flex flex-1 gap-2">
          {scenes.map((_, k) => (
            <button key={k} type="button" aria-label={`Scene ${k + 1}`} onClick={() => setI(k)} className={`h-1.5 flex-1 rounded-full transition ${k <= i ? "bg-water-500" : "bg-night-700"}`} />
          ))}
        </div>
        <button type="button" className="btn" onClick={() => go(1)} disabled={i === scenes.length - 1} aria-label="Next">
          →
        </button>
      </div>
    </div>
  );
}

function StageStat({ label, value, unit, accent = false }: { label: string; value: string; unit: string; accent?: boolean }) {
  return (
    <div className="rounded-3xl border border-night-700 bg-night-900 p-6 shadow-soft">
      <p className="text-[clamp(13px,1.1vw,16px)] font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</p>
      <p dir="ltr" className={`display mt-2 text-start text-[clamp(48px,5.5vw,88px)] leading-none tabular-nums ${accent ? "text-water-500" : "text-white"}`}>
        {value}
        {unit && <span className="ms-2 font-sans text-[clamp(14px,1.2vw,20px)] text-slate-500">{unit}</span>}
      </p>
    </div>
  );
}
