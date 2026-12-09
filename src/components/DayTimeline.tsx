"use client";

/** A readable 24 h bar: merged Run / Half / Pause blocks with times, dust marked. */
import type { ApiForecast } from "@/lib/api-types";
import { mergeBlocks } from "@/lib/insights";
import { hourLabel, num } from "@/lib/format";
import { useLang } from "./LangProvider";
import { Card } from "./ui";

const STYLE = {
  full: "bg-water-500 text-night-950",
  reduced: "bg-water-600/45 text-white",
  standby: "bg-night-700 text-slate-300",
} as const;

export default function DayTimeline({ data }: { data: ApiForecast }) {
  const { t } = useLang();
  const day = data.analysis.hours.slice(0, 24);
  const blocks = mergeBlocks(day);
  const label = { full: t("bFull"), reduced: t("bHalf"), standby: t("bPause") };
  const dustHours = day.filter((h) => h.dustAlert);

  return (
    <Card
      title={t("timelineTitle")}
      right={
        <div className="flex gap-3 text-xs text-slate-400">
          {(["full", "reduced", "standby"] as const).map((m) => (
            <span key={m} className="inline-flex items-center gap-1.5">
              <span className={`h-3 w-3 rounded-sm ${STYLE[m].split(" ")[0]}`} />
              {label[m]}
            </span>
          ))}
          {dustHours.length > 0 && <span className="text-[#A8620A]">⚠ {t("dust")}</span>}
        </div>
      }
    >
      <div dir="ltr">
        <div className="flex h-14 gap-1 overflow-hidden rounded-xl">
          {blocks.map((b) => (
            <div
              key={b.start}
              className={`flex min-w-0 flex-col justify-center rounded-lg px-2 ${STYLE[b.mode]}`}
              style={{ flexGrow: b.hours, flexBasis: 0 }}
              title={`${label[b.mode]} ${hourLabel(b.start)}–${hourLabel(b.end)}${b.liters ? ` · ${num(b.liters)} L` : ""}`}
            >
              {b.hours >= 3 && (
                <>
                  <span className="truncate text-xs font-semibold">{label[b.mode]}</span>
                  <span className="truncate text-[11px] opacity-80">
                    {hourLabel(b.start)}–{hourLabel(b.end)}
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
        {/* dust markers */}
        <div className="relative mt-1 h-3">
          {dustHours.map((h) => {
            const i = day.indexOf(h);
            return (
              <span
                key={h.time}
                className="absolute h-1.5 rounded-full bg-[#A8620A]"
                style={{ left: `${(i / day.length) * 100}%`, width: `${100 / day.length}%` }}
              />
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-slate-500">
          {[0, 6, 12, 18].map((i) => (
            <span key={i}>{day[i] ? hourLabel(day[i].time) : ""}</span>
          ))}
          <span>{blocks.length ? hourLabel(blocks[blocks.length - 1].end) : ""}</span>
        </div>
      </div>
    </Card>
  );
}
