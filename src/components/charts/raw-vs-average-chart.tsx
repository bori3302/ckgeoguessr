"use client";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C, axisTick, tooltipStyle } from "./chart-theme";

export interface RawPoint {
  label: string;
  title: string;
  raw: number | null; // null = DNF
  avg: number | null;
}

const fmt = (v: unknown) => (typeof v === "number" ? Math.round(v).toLocaleString("en-US") : "–");

/** Player raw total per challenge (bars) against the league average (line). */
export function RawVsAverageChart({ data, max }: { data: RawPoint[]; max: number }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Raw score per challenge compared with the league average">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="20%">
          <CartesianGrid stroke={C.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: C.line }} />
          <YAxis
            domain={[0, max]}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={44}
            tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
          />
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: C.line, opacity: 0.35 }}
            labelFormatter={(_, p) => {
              const d = p?.[0]?.payload as RawPoint | undefined;
              return d ? `${d.label} · ${d.title}` : "";
            }}
            formatter={(v, name) => [fmt(v), name]}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: C.muted }} />
          <Bar dataKey="raw" name="Player" fill={C.accent} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Line
            type="monotone"
            dataKey="avg"
            name="League avg"
            stroke={C.muted}
            strokeWidth={2}
            strokeDasharray="5 3"
            dot={{ r: 3, fill: C.muted, stroke: C.surface, strokeWidth: 1 }}
            connectNulls
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
