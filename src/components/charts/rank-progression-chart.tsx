"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C, axisTick, tooltipStyle } from "./chart-theme";

export interface RankPoint {
  label: string; // "#3"
  title: string;
  rank: number;
  points: number;
}

/** Season rank after each closed challenge. Rank 1 at the top. */
export function RankProgressionChart({ data, fieldSize }: { data: RankPoint[]; fieldSize: number }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Rank progression after each closed challenge">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={C.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: C.line }} />
          <YAxis
            reversed
            allowDecimals={false}
            domain={[1, Math.max(fieldSize, 2)]}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={40}
          />
          <Tooltip
            {...tooltipStyle}
            cursor={{ stroke: C.line }}
            labelFormatter={(_, p) => {
              const d = p?.[0]?.payload as RankPoint | undefined;
              return d ? `${d.label} · ${d.title}` : "";
            }}
            formatter={(v, _n, p) => {
              const d = p?.payload as RankPoint | undefined;
              return [`${v} (${d?.points ?? 0} pts)`, "Rank"];
            }}
          />
          <Line
            type="monotone"
            dataKey="rank"
            stroke={C.accent}
            strokeWidth={2}
            dot={{ r: 4, fill: C.accent, stroke: C.surface, strokeWidth: 2 }}
            activeDot={{ r: 6, stroke: C.surface, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
