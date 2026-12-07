"use client";

import { useState } from "react";
import { SITES } from "@/lib/locations";
import { useLang } from "./LangProvider";
import { useSiteName } from "./ui";
import type { ForecastQuery } from "./useForecast";

export default function SiteSelector({ value, onChange }: { value: ForecastQuery; onChange: (q: ForecastQuery) => void }) {
  const { t } = useLang();
  const siteName = useSiteName();
  const [showCustom, setShowCustom] = useState("lat" in value);
  const [lat, setLat] = useState("lat" in value ? String(value.lat) : "23.13");
  const [lon, setLon] = useState("lat" in value ? String(value.lon) : "53.78");
  const activeId = "site" in value ? value.site : "custom";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {SITES.map((s) => (
        <button
          key={s.id}
          type="button"
          className={`btn ${activeId === s.id ? "btn-active" : ""}`}
          onClick={() => {
            setShowCustom(false);
            onChange({ site: s.id });
          }}
        >
          {siteName(s)}
          <span className="ms-1.5 text-[10px] uppercase text-slate-500">{t(s.zone)}</span>
        </button>
      ))}
      <button type="button" className={`btn ${activeId === "custom" ? "btn-active" : ""}`} onClick={() => setShowCustom((v) => !v)}>
        {t("customPoint")}
      </button>
      {showCustom && (
        <form
          dir="ltr"
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const la = Number(lat);
            const lo = Number(lon);
            if (Number.isFinite(la) && Number.isFinite(lo)) onChange({ lat: la, lon: lo });
          }}
        >
          <input aria-label={t("latitude")} placeholder={t("latitude")} className="btn w-24 tabular-nums" value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" />
          <input aria-label={t("longitude")} placeholder={t("longitude")} className="btn w-24 tabular-nums" value={lon} onChange={(e) => setLon(e.target.value)} inputMode="decimal" />
          <button type="submit" className="btn btn-active">
            {t("go")}
          </button>
        </form>
      )}
    </div>
  );
}
