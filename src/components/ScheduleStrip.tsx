"use client";

import { useState } from "react";
import type { ApiForecast, ApiHour } from "@/lib/api-types";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { C } from "@/lib/chartTheme";
import { modeKey, reasonKey } from "@/lib/i18n";
import { dayHourLabel, dayName, kwhL, num } from "@/lib/format";
import { useLang } from "./LangProvider";
import { Card, Modelled } from "./ui";

const MODE_BG: Record<ApiHour["mode"], string> = {
  full: C.series1,
  reduced: "rgba(51,140,237,0.45)",
  standby: "#20333a",
};

/** 48 hourly cells coloured by recommended mode; hover/tap for the reason. Time runs left→right in both languages. */
export default function ScheduleStrip({ data }: { data: ApiForecast }) {
  const { t, lang } = useLang();
  const hours = data.analysis.hours;
  const [active, setActive] = useState<ApiHour | null>(null);
  const days = [hours.slice(0, 24), hours.slice(24, 48)].filter((d) => d.length);

  return (
    <Card
      title={t("scheduleTitle")}
      right={
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
          {(Object.keys(MODE_BG) as ApiHour["mode"][]).map((m) => (
            <span key={m} className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm" style={{ background: MODE_BG[m] }} />
              {t(modeKey(m))}
            </span>
          ))}
          <Modelled />
        </div>
      }
    >
      <div dir="ltr" className="space-y-2">
        {days.map((day) => (
          <div key={day[0].time} className="flex items-center gap-3">
            <span className="w-20 shrink-0 truncate text-xs text-slate-400">
              {dayName(day[0].time, lang)} {day[0].time.slice(8, 10)}
            </span>
            <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-[2px]">
              {day.map((h) => (
                <button
                  key={h.time}
                  type="button"
                  aria-label={`${dayHourLabel(h.time, lang)}: ${t(modeKey(h.mode))}`}
                  onMouseEnter={() => setActive(h)}
                  onFocus={() => setActive(h)}
                  onClick={() => setActive(h)}
                  className={`h-7 rounded-[3px] outline-none ring-white/70 transition focus-visible:ring-2 ${active?.time === h.time ? "ring-2" : ""}`}
                  style={{ background: MODE_BG[h.mode] }}
                >
                  {h.dustAlert && (
                    <span className="text-[10px] text-[#fbb315]" aria-hidden>
                      ⚠
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="ms-[92px] flex justify-between text-[10px] text-slate-500">
          <span>{days[0]?.[0]?.time.slice(11, 16)}</span>
          <span>+6h</span>
          <span>+12h</span>
          <span>+18h</span>
          <span>+24h</span>
        </div>
      </div>
      <p className="mt-3 min-h-[2.5rem] text-sm text-slate-300">
        {active ? (
          <>
            <b className="text-white">{dayHourLabel(active.time, lang)}</b> — {t(modeKey(active.mode))}:{" "}
            {t(reasonKey(active.reasonCode), {
              kwhl: kwhL(active.kwhPerLiter),
              coil: DEFAULT_AWG.minDewPointC,
              cap: DEFAULT_AWG.maxKwhPerL,
            })}
            .{" "}
            {t("scheduleDetail", {
              rh: num(active.relativeHumidity),
              td: num(active.dewPointC, 1),
              lph: num(active.potentialYieldLph, 1),
              kwhl: kwhL(active.kwhPerLiter),
            })}
            {active.dustAlert && <span className="text-[#fbb315]"> ⚠ {t("dustAboveThreshold")}</span>}
          </>
        ) : (
          <span className="text-slate-500">{t("scheduleHint")}</span>
        )}
      </p>
    </Card>
  );
}
