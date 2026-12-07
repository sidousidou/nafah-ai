"use client";

import type { ReactNode } from "react";
import type { ApiForecast } from "@/lib/api-types";
import { num } from "@/lib/format";
import { useLang } from "./LangProvider";
import { useSiteName } from "./ui";

/** Track 1 judging frame, answered on every screen: Protect · Threat · Evidence. */
export default function ProtectStrip({ data }: { data: ApiForecast | null }) {
  const { t } = useLang();
  const siteName = useSiteName();
  const n = data?.analysis.next24h;
  const saved = n ? n.perLiterSavingPct : null;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Item tag={t("protectTag")} tone="text-water-300">
        {t("protectBody")}
      </Item>
      <Item tag={t("threatTag")} tone="text-sand-300">
        {t("threatBody")}
      </Item>
      <Item tag={t("evidenceTag")} tone="text-white">
        {data && n && saved != null
          ? t("evidenceBody", { site: siteName(data.site), liters: num(n.scheduledYieldL), saved }) +
            (data.analysis.dust.required ? t("evidenceDust") : "") +
            "."
          : t("loadingToday")}
      </Item>
    </div>
  );
}

function Item({ tag, tone, children }: { tag: string; tone: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-night-700 bg-night-900/60 px-4 py-3 text-sm text-slate-300">
      <div className={`mb-1 text-[11px] font-semibold uppercase tracking-wider ${tone}`}>{tag}</div>
      {children}
    </div>
  );
}
