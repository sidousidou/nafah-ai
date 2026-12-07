/**
 * Chart colours — validated with the dataviz palette validator against the
 * dark surface #101a1e (all checks pass). Categorical order is fixed:
 * slot 1 = blue, slot 2 = orange. Status colours are reserved for thresholds.
 */
export const C = {
  series1: "#338ced", // primary series (water yield, site A)
  series2: "#e76624", // second series (site B, dust)
  neutral: "#8a9aa1", // reference / potential output
  grid: "#20333a",
  axis: "#7b8c93",
  text: "#e6edef",
  window: "rgba(127, 224, 214, 0.08)", // shaded run windows
  warning: "#fbb315",
  critical: "#dc3c3d",
} as const;

export const axisProps = {
  stroke: C.axis,
  tick: { fill: C.axis, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: C.grid },
} as const;

export const tooltipStyle = {
  contentStyle: { background: "#101a1e", border: "1px solid #2d454e", borderRadius: 8, color: C.text },
  labelStyle: { color: C.text, fontWeight: 600 },
  itemStyle: { color: C.text },
  cursor: { stroke: C.axis, strokeDasharray: "3 3" },
} as const;
