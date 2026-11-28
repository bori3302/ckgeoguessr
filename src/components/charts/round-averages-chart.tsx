"use client";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C, axisTick, tooltipStyle } from "./chart-theme";

export interface RoundAvgPoint {
  label: string; // "R1"
  avg: number | null;
  sniper: boolean;
}

/** Average score per round; the sniper (hardest) round is highlighted. */
export function RoundAveragesChart({ data, max }: { data: RoundAvgPoint[]; max: number }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Average score per round, sniper round highlighted">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%">
          <CartesianGrid stroke={C.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: C.line }} />
          <YAxis
            domain={[0, max]}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(v: number) => (v >= 1000 ? `${v / 1000}k` : String(v))}
          />
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: C.line, opacity: 0.35 }}
            formatter={(v, _n, p) => {
              const d = p?.payload as RoundAvgPoint | undefined;
              const txt = typeof v === "number" ? Math.round(v).toLocaleString("en-US") : "–";
              return [txt, d?.sniper ? "Average (sniper round)" : "Average"];
            }}
          />
          <Bar dataKey="avg" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((d) => (
              <Cell key={d.label} fill={d.sniper ? C.info : C.accent} fillOpacity={d.sniper ? 1 : 0.55} />
            ))}
            <LabelList
              dataKey="sniper"
              position="top"
              formatter={(v: unknown) => (v ? "Sniper" : "")}
              style={{ fill: C.text, fontSize: 11, fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
