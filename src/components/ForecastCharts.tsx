"use client";

/**
 * 48 h forecast charts as synced small multiples (one y-axis each — never a
 * dual axis): water yield, humidity, and dust. Hovering one shows the same
 * hour in all three. Shaded bands = recommended run windows.
 */
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ComposedChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ApiForecast } from "@/lib/api-types";
import { addHours } from "@/lib/engine/analyze";
import { DEFAULT_AWG } from "@/lib/config/awg";
import { C, axisProps, tooltipStyle } from "@/lib/chartTheme";
import { dayHourLabel, hourLabel, kwhL, num } from "@/lib/format";
import { modeKey } from "@/lib/i18n";
import type { OperatingMode } from "@/lib/types";
import { useLang } from "./LangProvider";
import { Card, Modelled } from "./ui";

const SYNC = "nafah-48h";

function useRows(data: ApiForecast) {
  const past = (data.earlier ?? []).map((h) => ({
    time: h.time,
    past: true,
    scheduled: null as number | null,
    potential: null as number | null,
    pastPotential: h.potentialYieldLph as number | null,
    rh: h.relativeHumidity,
    dewPoint: h.dewPointC,
    temp: h.temperatureC,
    kwhL: null as number | null,
    mode: null as OperatingMode | null,
    dust: h.dust,
    pm10: h.pm10,
    filter: null as number | null,
  }));
  const ahead = data.analysis.hours.map((h, i) => ({
    past: false,
    pastPotential: i === 0 && past.length ? (h.potentialYieldLph as number | null) : null,
    time: h.time,
    scheduled: h.scheduledYieldL,
    potential: h.potentialYieldLph,
    rh: h.relativeHumidity,
    dewPoint: h.dewPointC,
    temp: h.temperatureC,
    kwhL: h.kwhPerLiter,
    mode: h.mode,
    dust: h.dust,
    pm10: h.pm10,
    filter: h.filterHealthPct as number | null,
  }));
  return [...past, ...ahead];
}

/** Vertical "Now" marker at the first forecast hour (only when the elapsed part of today is shown). */
function NowLine({ data, label }: { data: ApiForecast; label: string }) {
  const now = data.analysis.hours[0]?.time;
  if (!now || !data.earlier?.length) return null;
  return (
    <ReferenceLine
      x={now}
      stroke={C.series2}
      strokeWidth={1.5}
      label={{ value: label, fill: C.series2, fontSize: 11, fontWeight: 600, position: "insideTopLeft" }}
    />
  );
}

function RunWindows({ data }: { data: ApiForecast }) {
  return (
    <>
      {data.analysis.windows.map((w) => (
        <ReferenceArea key={w.start} x1={w.start} x2={addHours(w.end, -1)} fill={C.window} strokeOpacity={0} ifOverflow="hidden" />
      ))}
    </>
  );
}

const xAxis = (
  <XAxis dataKey="time" {...axisProps} tickFormatter={hourLabel} interval={5} minTickGap={12} />
);

export function YieldChart({ data }: { data: ApiForecast }) {
  const rows = useRows(data);
  const { t, lang } = useLang();
  return (
    <Card
      title={t("chartYield")}
      right={
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <Legend swatch={C.series1} label={t("chartScheduled")} />
          <Legend swatch={C.neutral} dashed label={t("chartPotential")} />
          {data.earlier?.length ? <Legend swatch={C.series2} label={t("chartNow")} /> : null}
          <Legend swatch="rgba(14,107,101,0.25)" label={t("chartWindow")} />
          <Modelled />
        </div>
      }
    >
      <div dir="ltr" className="h-56">
        <ResponsiveContainer>
          <ComposedChart data={rows} syncId={SYNC} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <RunWindows data={data} />
            {xAxis}
            <YAxis {...axisProps} width={44} />
            <Tooltip
              {...tooltipStyle}
              labelFormatter={(l) => dayHourLabel(String(l), lang)}
              formatter={(v, name, item) => {
                const p = (item as { payload?: { mode?: string; kwhL?: number | null } }).payload;
                if (name === "pastPotential") return [`${num(Number(v), 1)} L/h`, t("chartEarlier")];
                if (name === "scheduled")
                  return [`${num(Number(v), 1)} L/h · ${p?.mode ? t(modeKey(p.mode as OperatingMode)) : ""} · ${kwhL(p?.kwhL)} kWh/L`, t("chartScheduled")];
                return [`${num(Number(v), 1)} L/h`, t("chartPotential")];
              }}
            />
            <Area type="monotone" dataKey="scheduled" stroke={C.series1} strokeWidth={2} fill={C.series1} fillOpacity={0.25} isAnimationActive={false} />
            <Line type="monotone" dataKey="potential" stroke={C.neutral} strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="pastPotential" stroke={C.neutral} strokeOpacity={0.55} strokeWidth={2} dot={false} isAnimationActive={false} />
            <NowLine data={data} label={t("chartNow")} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function HumidityChart({ data }: { data: ApiForecast }) {
  const rows = useRows(data);
  const { t, lang } = useLang();
  return (
    <Card title={t("chartHumidity")}>
      <div dir="ltr" className="h-44">
        <ResponsiveContainer>
          <AreaChart data={rows} syncId={SYNC} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={C.grid} vertical={false} />
            <RunWindows data={data} />
            {xAxis}
            <YAxis {...axisProps} width={44} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} />
            <ReferenceLine y={40} stroke={C.axis} strokeDasharray="2 4" label={{ value: t("sweetSpot"), fill: C.axis, fontSize: 10, position: "insideTopRight" }} />
            <Tooltip
              {...tooltipStyle}
              labelFormatter={(l) => dayHourLabel(String(l), lang)}
              formatter={(v, _n, item) => {
                const p = (item as { payload?: { dewPoint?: number; temp?: number } }).payload;
                return [`${num(Number(v))}% · Td ${num(p?.dewPoint, 1)} °C · T ${num(p?.temp, 1)} °C`, t("chartHumidityName")];
              }}
            />
            <Area type="monotone" dataKey="rh" stroke={C.series1} strokeWidth={2} fill={C.series1} fillOpacity={0.12} isAnimationActive={false} />
            <NowLine data={data} label={t("chartNow")} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function DustChart({ data }: { data: ApiForecast }) {
  const rows = useRows(data);
  const { t, lang } = useLang();
  const hasDust = rows.some((r) => r.dust != null || r.pm10 != null);
  return (
    <Card
      title={t("chartDust")}
      right={
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <Legend swatch={C.series2} label={t("dust")} />
          <Legend swatch={C.neutral} dashed label={t("pm10")} />
        </div>
      }
    >
      {hasDust ? (
        <div dir="ltr" className="h-44">
          <ResponsiveContainer>
            <ComposedChart data={rows} syncId={SYNC} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={C.grid} vertical={false} />
              {xAxis}
              <YAxis {...axisProps} width={44} />
              <ReferenceLine y={DEFAULT_AWG.dustAlertUgM3} stroke={C.warning} strokeDasharray="6 4" label={{ value: `⚠ dust ${DEFAULT_AWG.dustAlertUgM3}`, fill: C.warning, fontSize: 10, position: "insideTopLeft" }} />
              <ReferenceLine y={DEFAULT_AWG.pm10AlertUgM3} stroke={C.warning} strokeOpacity={0.6} strokeDasharray="2 4" label={{ value: `⚠ PM10 ${DEFAULT_AWG.pm10AlertUgM3}`, fill: C.warning, fontSize: 10, position: "insideBottomLeft" }} />
              <Tooltip
                {...tooltipStyle}
                labelFormatter={(l) => dayHourLabel(String(l), lang)}
                formatter={(v, name, item) => {
                  const p = (item as { payload?: { filter?: number | null } }).payload;
                  return name === "dust"
                    ? [`${num(Number(v))} µg/m³${p?.filter != null ? ` · ${t("filter")} ${num(p.filter)}%` : ""}`, t("dust")]
                    : [`${num(Number(v))} µg/m³`, t("pm10")];
                }}
              />
              <Area type="monotone" dataKey="dust" stroke={C.series2} strokeWidth={2} fill={C.series2} fillOpacity={0.18} isAnimationActive={false} connectNulls />
              <Line type="monotone" dataKey="pm10" stroke={C.neutral} strokeWidth={2} strokeDasharray="4 4" dot={false} isAnimationActive={false} connectNulls />
              <NowLine data={data} label={t("chartNow")} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="text-sm text-slate-400">{t("noAirData")}</p>
      )}
    </Card>
  );
}

export function Legend({ swatch, label, dashed = false }: { swatch: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="inline-block h-0.5 w-4"
        style={dashed ? { borderTop: `2px dashed ${swatch}` } : { background: swatch, height: 8, borderRadius: 2 }}
      />
      {label}
    </span>
  );
}
