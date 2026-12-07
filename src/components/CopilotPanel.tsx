"use client";

import { useEffect, useState } from "react";
import type { CopilotResponse } from "@/lib/copilot/types";
import { modeKey, severityKey } from "@/lib/i18n";
import { dayHourLabel, hourLabel } from "@/lib/format";
import { C } from "@/lib/chartTheme";
import { useLang } from "./LangProvider";
import { queryString, type ForecastQuery } from "./useForecast";
import { Card, Modelled, Skeleton } from "./ui";

const MODE_COLOR = { full: C.series1, reduced: "rgba(51,140,237,0.45)", standby: "#2d454e" } as const;

export default function CopilotPanel({ query }: { query: ForecastQuery }) {
  const { t, lang } = useLang();
  const [res, setRes] = useState<CopilotResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qs = queryString(query);

  // A new site invalidates the old plan.
  useEffect(() => {
    setRes(null);
    setError(null);
  }, [qs]);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body?.error ?? `HTTP ${r.status}`);
      setRes(body as CopilotResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const ar = lang === "ar";
  const plan = res?.plan;

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkle /> {t("copilotTitle")}
        </span>
      }
      right={
        <button type="button" className="btn btn-active" onClick={run} disabled={loading}>
          {loading ? t("copilotThinking") : res ? t("copilotRerun") : t("copilotRun")}
        </button>
      }
      className="border-water-600/40"
    >
      {!res && !loading && !error && <p className="text-sm text-slate-400">{t("copilotIntro")}</p>}
      {loading && (
        <div className="space-y-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-24" />
        </div>
      )}
      {error && <p className="text-sm text-red-300">{t("copilotError", { error })}</p>}

      {plan && !loading && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full border px-2.5 py-0.5 ${
                res!.author === "claude" ? "border-water-500/50 text-water-300" : "border-amber-500/50 text-amber-300"
              }`}
            >
              {res!.author === "claude" ? t("copilotByClaude", { model: res!.model ?? "Claude" }) : t("copilotByRules", { why: res!.fallbackReason ?? "" })}
            </span>
            <Modelled />
          </div>

          <section>
            <h3 className="label mb-1.5">{t("copilotSummary")}</h3>
            <p className="text-base leading-relaxed text-white">{ar ? plan.summary_ar : plan.summary_en}</p>
          </section>

          <section>
            <h3 className="label mb-2">{t("copilotMaintenance")}</h3>
            <div
              className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
                plan.maintenance_alert.required ? "border-[#fbb315]/40 bg-[#fbb315]/10 text-[#fde7a8]" : "border-[#0aac23]/40 bg-[#0aac23]/10 text-[#b7f0c0]"
              }`}
            >
              <span aria-hidden className="text-lg leading-none">{plan.maintenance_alert.required ? "⚠" : "✓"}</span>
              <span>
                <b>
                  {plan.maintenance_alert.required ? t("maintenanceRequired") : t("maintenanceNone")}
                  {plan.maintenance_alert.required && ` · ${t(severityKey(plan.maintenance_alert.severity))}`}
                </b>
                <br />
                {ar ? plan.maintenance_alert.action_ar : plan.maintenance_alert.action_en}
              </span>
            </div>
          </section>

          <section>
            <h3 className="label mb-2">{t("copilotSchedule")}</h3>
            <ol className="space-y-1.5">
              {plan.operating_schedule.map((b) => (
                <li key={b.from} className="flex items-start gap-3 rounded-lg bg-night-800/60 px-3 py-2 text-sm">
                  <span className="mt-1 h-3 w-3 shrink-0 rounded-sm" style={{ background: MODE_COLOR[b.mode] }} />
                  <span dir="ltr" className="w-36 shrink-0 tabular-nums text-slate-300">
                    {dayHourLabel(b.from, lang)}–{hourLabel(b.to)}
                  </span>
                  <span className="w-28 shrink-0 font-medium text-white">{t(modeKey(b.mode))}</span>
                  <span className="text-slate-400">{ar ? b.reason_ar : b.reason_en}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Card>
  );
}

function Sparkle() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" fill="#7fe0d6" />
    </svg>
  );
}
