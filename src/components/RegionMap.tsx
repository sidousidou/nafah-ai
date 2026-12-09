"use client";

/**
 * Al Dhafra at a glance: the four sites plotted at their true lat/lon on a
 * schematic graticule (no basemap is drawn, so nothing is invented), each
 * sized by today's modelled water and coloured by verdict. Click to open.
 */
import { SITES, type Site } from "@/lib/locations";
import type { ApiForecast } from "@/lib/api-types";
import { buildInsights, type Verdict } from "@/lib/insights";
import { kwhL, num } from "@/lib/format";
import type { DictKey } from "@/lib/i18n";
import { useForecast } from "./useForecast";
import { useLang } from "./LangProvider";
import { Modelled, Skeleton, useSiteName } from "./ui";

const BOUNDS = { lonMin: 51.3, lonMax: 54.3, latMin: 22.7, latMax: 24.5 };
const W = 720;
const H = Math.round(W * ((BOUNDS.latMax - BOUNDS.latMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * 1.09); // ~cos(23.6°) aspect
const x = (lon: number) => ((lon - BOUNDS.lonMin) / (BOUNDS.lonMax - BOUNDS.lonMin)) * W;
const y = (lat: number) => ((BOUNDS.latMax - lat) / (BOUNDS.latMax - BOUNDS.latMin)) * H;

const TONE: Record<Verdict, string> = { great: "#0E6B65", good: "#12807A", limited: "#B9894B", none: "#9A8F7E" };

export function useAllSites() {
  // Fixed number of hooks (4 sites) — safe for React's rules of hooks.
  const a = useForecast({ site: SITES[0].id });
  const b = useForecast({ site: SITES[1].id });
  const c = useForecast({ site: SITES[2].id });
  const d = useForecast({ site: SITES[3].id });
  return [a, b, c, d].map((f, i) => ({ site: SITES[i], ...f }));
}

export default function RegionMap({ onOpen }: { onOpen: (siteId: string) => void }) {
  const { t } = useLang();
  const siteName = useSiteName();
  const all = useAllSites();
  const ready = all.filter((s) => s.data).map((s) => ({ site: s.site, data: s.data as ApiForecast, ins: buildInsights(s.data as ApiForecast) }));
  const maxL = Math.max(1, ...ready.map((r) => r.ins.liters));
  const ranked = [...ready].sort((p, q) => q.ins.liters - p.ins.liters);

  return (
    <section className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <div className="card overflow-hidden p-0">
        <div className="flex items-end justify-between gap-4 px-6 pt-6">
          <div>
            <p className="label">{t("mapKicker")}</p>
            <h2 className="mt-1 text-4xl leading-none text-white">{t("mapTitle")}</h2>
          </div>
          <Modelled />
        </div>
        <div dir="ltr" className="relative px-2 pb-2">
          <svg viewBox={`-30 -10 ${W + 60} ${H + 40}`} className="h-auto w-full" role="img" aria-label={t("mapTitle")}>
            <defs>
              <radialGradient id="halo">
                <stop offset="0%" stopColor="#0E6B65" stopOpacity=".28" />
                <stop offset="100%" stopColor="#0E6B65" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* graticule */}
            {[51.5, 52, 52.5, 53, 53.5, 54].map((lon) => (
              <g key={lon}>
                <line x1={x(lon)} x2={x(lon)} y1={0} y2={H} stroke="#E7DCCA" strokeDasharray="2 6" />
                <text x={x(lon)} y={H + 18} textAnchor="middle" fontSize="11" fill="#9A8F7E">
                  {lon.toFixed(1)}°E
                </text>
              </g>
            ))}
            {[23, 23.5, 24].map((lat) => (
              <g key={lat}>
                <line x1={0} x2={W} y1={y(lat)} y2={y(lat)} stroke="#E7DCCA" strokeDasharray="2 6" />
                <text x={-8} y={y(lat) + 4} textAnchor="end" fontSize="11" fill="#9A8F7E">
                  {lat.toFixed(1)}°N
                </text>
              </g>
            ))}
            {/* north arrow */}
            <g transform={`translate(${W - 24},22)`}>
              <path d="M0 -14 L6 6 L0 2 L-6 6 Z" fill="#1E2A2D" />
              <text y="22" textAnchor="middle" fontSize="11" fill="#5E6A6D">N</text>
            </g>
            {SITES.map((s) => {
              const r = ready.find((q) => q.site.id === s.id);
              const rad = r ? 14 + (r.ins.liters / maxL) * 26 : 12;
              const tone = r ? TONE[r.ins.verdict] : "#D6C6AC";
              const below = s.id === "madinat-zayed";
              return (
                <g key={s.id} transform={`translate(${x(s.lon)},${y(s.lat)})`} className="cursor-pointer" onClick={() => onOpen(s.id)}>
                  <circle r={rad * 2.2} fill="url(#halo)" opacity={r ? 1 : 0} />
                  <circle r={rad} fill={tone} fillOpacity=".16" stroke={tone} strokeWidth="1.5">
                    {r && r.ins.verdict !== "none" && <animate attributeName="r" values={`${rad};${rad * 1.12};${rad}`} dur="3.2s" repeatCount="indefinite" />}
                  </circle>
                  <circle r="4" fill={tone} />
                  {r?.ins.dust && <circle r={rad + 6} fill="none" stroke="#C97A1E" strokeWidth="1.5" strokeDasharray="3 4" />}
                  <text y={below ? rad + 18 : -rad - 10} textAnchor="middle" fontSize="14" fill="#1E2A2D" fontWeight="600">
                    {siteName(s)}
                  </text>
                  <text y={below ? rad + 34 : rad + 18} textAnchor="middle" fontSize="12" fill="#5E6A6D">
                    {r ? `${num(r.ins.liters)} L · ${kwhL(r.ins.kwhPerLiter)} kWh/L` : "…"}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="px-4 pb-3 text-[11px] text-slate-500">{t("mapNote")}</p>
        </div>
      </div>

      <div className="card p-6">
        <p className="label">{t("mapRanking")}</p>
        {ready.length < SITES.length && <Skeleton className="mt-4 h-40" />}
        <ol className="mt-4 space-y-3">
          {ranked.map((r, i) => (
            <li key={r.site.id}>
              <button
                type="button"
                onClick={() => onOpen(r.site.id)}
                className="group flex w-full items-center gap-4 rounded-2xl border border-night-700 bg-night-950/40 px-4 py-3 text-start transition hover:border-water-500"
              >
                <span className="display w-6 text-2xl text-slate-500">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-white">{siteName(r.site as Site)}</span>
                  <span className="block text-xs text-slate-500">
                    {t(r.site.zone)} · {t(`verdict_${r.ins.verdict}` as DictKey)}
                  </span>
                </span>
                <span dir="ltr" className="display text-3xl tabular-nums text-water-500">
                  {num(r.ins.liters)}
                  <span className="ms-1 font-sans text-xs text-slate-500">L</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {ranked.length >= 2 && ranked[ranked.length - 1].ins.liters > 0 && (
          <p className="mt-5 text-sm text-slate-300">
            {t("mapInsight", {
              best: siteName(ranked[0].site),
              worst: siteName(ranked[ranked.length - 1].site),
              x: (ranked[0].ins.liters / ranked[ranked.length - 1].ins.liters).toFixed(1),
            })}
          </p>
        )}
      </div>
    </section>
  );
}
