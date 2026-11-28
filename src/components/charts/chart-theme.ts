/** Shared Recharts styling. CSS variables resolve in SVG attributes, so charts follow light/dark themes. */
export const C = {
  accent: "var(--accent)",
  muted: "var(--muted)",
  line: "var(--line)",
  text: "var(--text)",
  surface: "var(--surface)",
  info: "var(--info)",
  gold: "var(--gold)",
};

export const axisTick = { fill: C.muted, fontSize: 12 };

export const tooltipStyle = {
  contentStyle: {
    background: C.surface,
    border: `1px solid ${C.line}`,
    borderRadius: 8,
    color: C.text,
    fontSize: 13,
  },
  labelStyle: { color: C.text, fontWeight: 600 },
  itemStyle: { color: C.text },
};
