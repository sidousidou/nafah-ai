/**
 * Chart colours — validated with the dataviz palette validator against the
 * dark surface #101a1e (all checks pass). Categorical order is fixed:
 * slot 1 = blue, slot 2 = orange. Status colours are reserved for thresholds.
 */
export const C = {
  series1: "#0E6B65", // primary series (water yield, site A)
  series2: "#C2571A", // second series (site B, dust)
  neutral: "#9A8F7E", // reference / potential output
  grid: "#E7DCCA",
  axis: "#7D8789",
  text: "#1E2A2D",
  window: "rgba(14, 107, 101, 0.08)", // shaded run windows
  warning: "#A8620A",
  critical: "#dc3c3d",
} as const;

export const axisProps = {
  stroke: C.axis,
  tick: { fill: C.axis, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: C.grid },
} as const;

export const tooltipStyle = {
  contentStyle: { background: "#FFFCF6", border: "1px solid #D6C6AC", borderRadius: 8, color: C.text },
  labelStyle: { color: C.text, fontWeight: 600 },
  itemStyle: { color: C.text },
  cursor: { stroke: C.axis, strokeDasharray: "3 3" },
} as const;
