"use client";

import type { ReactNode } from "react";
import type { ApiForecast } from "@/lib/api-types";
import { useLang } from "./LangProvider";

export function Modelled() {
  const { t } = useLang();
  return (
    <span className="modelled" title={t("modelledTitle")}>
      {t("modelled")}
    </span>
  );
}

/** Live / cached-sample badge. Samples are always amber and say so in words. */
export function SourceBadge({ data, prefix }: { data: Pick<ApiForecast, "source" | "sampleKind" | "fetchedAt">; prefix?: string }) {
  const { t } = useLang();
  const live = data.source === "live";
  const label = live
    ? t("sourceLive")
    : data.sampleKind === "recorded"
      ? t("sourceRecorded", { date: data.fetchedAt.slice(0, 10) })
      : t("sourceSample");
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
        live ? "border-water-500/40 bg-water-500/10 text-water-300" : "border-amber-500/50 bg-amber-500/10 text-amber-300"
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-water-400" : "bg-amber-400"}`} />
      {prefix ? `${prefix}: ` : ""}
      {label}
    </span>
  );
}

export function Card({ title, right, children, className = "" }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h3 className="text-[15px] font-semibold tracking-tight text-slate-200">{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-night-800 ${className}`} />;
}

/** Site name in the active language. */
export function useSiteName() {
  const { lang } = useLang();
  return (s: { nameEn: string; nameAr: string }) => (lang === "ar" ? s.nameAr : s.nameEn);
}
