"use client";

/**
 * What-if simulator: the real Nafah engine, run in the browser on slider
 * values. Shows judges *why* the schedule changes — dew point, condensable
 * water, litres per hour, kWh per litre and the resulting mode.
 */
import { useMemo, useState } from "react";
import { DEFAULT_AWG as cfg } from "@/lib/config/awg";
import {
  absoluteHumidity,
  chooseMode,
  dewPoint,
  filterHealthLoss,
  kwhPerLiter,
  potentialYieldLph,
  powerDrawKw,
  ratedLitersPerHour,
  saturatedAbsoluteHumidity,
} from "@/lib/engine";
import { modeKey, type DictKey } from "@/lib/i18n";
import { kwhL, num } from "@/lib/format";
import { useLang } from "./LangProvider";
import { Modelled } from "./ui";

type Preset = { key: DictKey; t: number; rh: number; dust: number };
const PRESETS: Preset[] = [
  { key: "simPresetLiwaNight", t: 17, rh: 76, dust: 40 },
  { key: "simPresetLiwaNoon", t: 27, rh: 30, dust: 60 },
  { key: "simPresetCoastNight", t: 24, rh: 82, dust: 50 },
  { key: "simPresetSummer", t: 38, rh: 55, dust: 70 },
  { key: "simPresetStorm", t: 30, rh: 35, dust: 420 },
];

export default function Simulator() {
  const { t } = useLang();
  const [temp, setTemp] = useState(17);
  const [rh, setRh] = useState(76);
  const [dust, setDust] = useState(40);

  const r = useMemo(() => {
    const td = dewPoint(temp, rh);
    const ah = absoluteHumidity(temp, rh);
    const coil = saturatedAbsoluteHumidity(cfg.coilTempC);
    const lph = potentialYieldLph(temp, rh, td, cfg);
    const kw = powerDrawKw(temp, cfg);
    const k = kwhPerLiter(lph, kw);
    // Absolute thresholds here (no "rest of the day" to compare against).
    const { mode, code } = chooseMode(td, k, cfg.fullModeMaxKwhPerL / cfg.relativeFullFactor, cfg);
    const dustAlert = dust > cfg.dustAlertUgM3 || dust > cfg.pm10AlertUgM3;
    const filterPerDay = filterHealthLoss(dust, 1, cfg) * 24;
    return { td, ah, coil, lph, k, mode, code, dustAlert, filterPerDay, ratio: Math.min(1.3, lph / ratedLitersPerHour(cfg)) };
  }, [temp, rh, dust]);

  const fill = Math.max(0.02, r.ratio / 1.3); // droplet fill 0..1
  const modeTone =
    r.mode === "full" ? "bg-water-500 text-night-950" : r.mode === "reduced" ? "bg-water-500/20 text-water-600" : "bg-night-800 text-slate-300";

  return (
    <section className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <div className="card p-6 sm:p-8">
        <p className="label">{t("simKicker")}</p>
        <h2 className="mt-2 text-4xl leading-none text-white sm:text-5xl">{t("simTitle")}</h2>
        <p className="mt-3 text-slate-400">{t("simIntro")}</p>

        <div className="mt-6 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`btn ${temp === p.t && rh === p.rh && dust === p.dust ? "btn-active" : ""}`}
              onClick={() => {
                setTemp(p.t);
                setRh(p.rh);
                setDust(p.dust);
              }}
            >
              {t(p.key)}
            </button>
          ))}
        </div>

        <div className="mt-8 space-y-7">
          <Slider label={t("simTemp")} value={temp} min={5} max={48} step={1} unit="°C" onChange={setTemp} />
          <Slider label={t("simRh")} value={rh} min={5} max={98} step={1} unit="%" onChange={setRh} />
          <Slider label={t("simDust")} value={dust} min={0} max={600} step={10} unit="µg/m³" onChange={setDust} warn={dust > cfg.dustAlertUgM3} />
        </div>
      </div>

      <div className="card relative overflow-hidden p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="label">{t("simResult")}</p>
            <div className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold ${modeTone}`}>
              {t(modeKey(r.mode))}
            </div>
            <p className="mt-3 max-w-sm text-sm text-slate-400">
              {t(`reason-${r.code}` as DictKey, { kwhl: kwhL(r.k), coil: cfg.minDewPointC, cap: cfg.maxKwhPerL })}
            </p>
          </div>
          <Droplet fill={fill} />
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Big label={t("simLph")} value={num(r.lph, 1)} unit="L/h" />
          <Big label={t("statEnergy")} value={kwhL(r.k)} unit="kWh/L" />
          <Big label={t("simPerDay")} value={num(r.lph * 24)} unit="L" />
          <Big label={t("simFilter")} value={`−${num(r.filterPerDay, 1)}`} unit="% / 24h" warn={r.dustAlert} />
        </div>

        {/* The physics in one line */}
        <div className="mt-6 rounded-2xl border border-night-700 bg-night-950/60 p-4">
          <p className="label">{t("simWhy")}</p>
          <div dir="ltr" className="mt-3 flex items-end gap-1">
            <Bar label={t("simAir")} v={r.ah} max={30} tone="bg-water-500" />
            <Bar label={t("simCoil")} v={r.coil} max={30} tone="bg-sand-400" />
            <div className="ms-3 flex-1 text-sm text-slate-300">
              {t("simWhyBody", { ah: num(r.ah, 1), td: num(r.td, 1), coil: cfg.coilTempC, water: num(Math.max(0, r.ah - r.coil), 1) })}
            </div>
          </div>
        </div>
        {r.dustAlert && <p className="mt-4 text-sm font-medium text-amber-300">⚠ {t("dustAboveThreshold")}</p>}
        <div className="mt-4">
          <Modelled />
        </div>
      </div>
    </section>
  );
}

function Slider({ label, value, min, max, step, unit, onChange, warn = false }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void; warn?: boolean }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium text-slate-200">{label}</span>
        <span dir="ltr" className={`display text-3xl tabular-nums ${warn ? "text-amber-300" : "text-white"}`}>
          {value}
          <span className="ms-1 font-sans text-sm text-slate-500">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        dir="ltr"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full accent-[#0E6B65]"
        style={{ background: `linear-gradient(90deg, ${warn ? "#C97A1E" : "#0E6B65"} ${pct}%, #E7DCCA ${pct}%)` }}
      />
    </label>
  );
}

function Big({ label, value, unit, warn = false }: { label: string; value: string; unit: string; warn?: boolean }) {
  return (
    <div className="rounded-2xl border border-night-700 bg-night-950/50 p-4">
      <p className="label">{label}</p>
      <p dir="ltr" className={`display mt-1 text-start text-4xl tabular-nums ${warn ? "text-amber-300" : "text-white"}`}>
        {value}
        <span className="ms-1 font-sans text-sm text-slate-500">{unit}</span>
      </p>
    </div>
  );
}

function Bar({ label, v, max, tone }: { label: string; v: number; max: number; tone: string }) {
  return (
    <div className="flex w-12 flex-col items-center gap-1">
      <div className="flex h-24 w-6 items-end overflow-hidden rounded-full bg-night-800">
        <div className={`w-full rounded-full ${tone} transition-all duration-500`} style={{ height: `${Math.min(100, (v / max) * 100)}%` }} />
      </div>
      <span className="text-[10px] text-slate-500">{label}</span>
    </div>
  );
}

/** A droplet that fills with the modelled output (relative to the rated unit). */
function Droplet({ fill }: { fill: number }) {
  const y = 6 + (1 - fill) * 52;
  return (
    <svg width="76" height="96" viewBox="0 0 64 80" aria-hidden className="shrink-0">
      <defs>
        <clipPath id="drop">
          <path d="M32 4C44 20 56 32 56 48a24 24 0 1 1-48 0C8 32 20 20 32 4Z" />
        </clipPath>
      </defs>
      <path d="M32 4C44 20 56 32 56 48a24 24 0 1 1-48 0C8 32 20 20 32 4Z" fill="#F1E8DA" stroke="#D6C6AC" />
      <g clipPath="url(#drop)">
        <rect x="0" y={y} width="64" height="80" fill="#0E6B65" style={{ transition: "y .6s cubic-bezier(.2,.7,.2,1)" }} />
        <path d={`M0 ${y} q8 -4 16 0 t16 0 t16 0 t16 0 v6 h-64z`} fill="#12807A" style={{ transition: "d .6s" }} />
      </g>
    </svg>
  );
}
