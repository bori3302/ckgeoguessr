import type { ReactNode } from "react";
import { fmtPts } from "@/lib/scoring/engine";
import type { LbRow } from "./types";

export type SortKey =
  | "rank"
  | "name"
  | "totalPoints"
  | "rawCounted"
  | "wins"
  | "played"
  | "totalBeforeDrops"
  | "droppedPoints"
  | "podiums"
  | "top10s"
  | "avgPlacement"
  | "bestFinish"
  | "avgRaw"
  | "bestRaw"
  | "avgRound"
  | "fiveKRounds"
  | "bonus5k"
  | "bonusSniper"
  | "bonusConsistency"
  | "bonusTotal"
  | "dnfs"
  | "finaleRank";

export type SortDir = "asc" | "desc";

export interface StatColumn {
  key: SortKey;
  label: string;
  description: string;
  detailed: boolean;
  /** Lower values are better (default sort ascending). */
  lowerBetter?: boolean;
  /** Only meaningful when the season has a finale. */
  finaleOnly?: boolean;
  value: (r: LbRow) => number | null;
  render: (r: LbRow) => ReactNode;
}

const int = (x: number | null) => (x === null ? "–" : Math.round(x).toLocaleString("en-US"));
const ord = (n: number, tied = false) => `${tied ? "T-" : ""}${n}`;

export const STAT_COLUMNS: StatColumn[] = [
  {
    key: "totalPoints",
    label: "League Pts",
    description: "Total league points after drops",
    detailed: false,
    value: (r) => r.totalPoints,
    render: (r) => <span className="font-semibold">{fmtPts(r.totalPoints)}</span>,
  },
  {
    key: "rawCounted",
    label: "Raw (counted)",
    description: "Raw GeoGuessr points across counted (non-dropped) challenges — tiebreaker 1",
    detailed: false,
    value: (r) => r.rawCounted,
    render: (r) => int(r.rawCounted),
  },
  {
    key: "wins",
    label: "Wins",
    description: "1st-place finishes (shared 1st counts) — tiebreaker 2",
    detailed: false,
    value: (r) => r.wins,
    render: (r) => r.wins,
  },
  {
    key: "played",
    label: "Played",
    description: "Challenges played / challenges closed",
    detailed: false,
    value: (r) => r.played,
    render: (r) => (
      <span>
        {r.played}
        <span className="text-muted">/{r.closed}</span>
      </span>
    ),
  },
  {
    key: "totalBeforeDrops",
    label: "Before drops",
    description: "Total league points including dropped challenges",
    detailed: true,
    value: (r) => r.totalBeforeDrops,
    render: (r) => fmtPts(r.totalBeforeDrops),
  },
  {
    key: "droppedPoints",
    label: "Dropped",
    description: "League points dropped (hover a value to see which challenges)",
    detailed: true,
    lowerBetter: true,
    value: (r) => r.droppedPoints,
    render: (r) =>
      r.droppedLabel ? (
        <span title={`Dropped: ${r.droppedLabel}`} className="cursor-help underline decoration-dotted decoration-muted underline-offset-2">
          {fmtPts(r.droppedPoints)}
        </span>
      ) : (
        <span className="text-muted">–</span>
      ),
  },
  {
    key: "podiums",
    label: "Podiums",
    description: "Top-3 finishes",
    detailed: true,
    value: (r) => r.podiums,
    render: (r) => r.podiums,
  },
  {
    key: "top10s",
    label: "Top 10s",
    description: "Top-10 finishes",
    detailed: true,
    value: (r) => r.top10s,
    render: (r) => r.top10s,
  },
  {
    key: "avgPlacement",
    label: "Avg place",
    description: "Mean rank over played challenges",
    detailed: true,
    lowerBetter: true,
    value: (r) => r.avgPlacement,
    render: (r) => (r.avgPlacement === null ? "–" : r.avgPlacement.toFixed(2)),
  },
  {
    key: "bestFinish",
    label: "Best finish",
    description: "Best single-challenge rank",
    detailed: true,
    lowerBetter: true,
    value: (r) => r.bestFinish,
    render: (r) =>
      r.bestFinish === null ? (
        "–"
      ) : (
        <span title={r.bestFinishLabel ?? undefined}>{ord(r.bestFinish)}</span>
      ),
  },
  {
    key: "avgRaw",
    label: "Avg raw",
    description: "Mean challenge raw total over played challenges",
    detailed: true,
    value: (r) => r.avgRaw,
    render: (r) => int(r.avgRaw),
  },
  {
    key: "bestRaw",
    label: "Best raw",
    description: "Highest single-challenge raw total",
    detailed: true,
    value: (r) => r.bestRaw,
    render: (r) => int(r.bestRaw),
  },
  {
    key: "avgRound",
    label: "Avg round",
    description: "Mean score over all played rounds",
    detailed: true,
    value: (r) => r.avgRound,
    render: (r) => int(r.avgRound),
  },
  {
    key: "fiveKRounds",
    label: "5K rounds",
    description: "Total perfect (5,000) rounds, uncapped",
    detailed: true,
    value: (r) => r.fiveKRounds,
    render: (r) => r.fiveKRounds,
  },
  {
    key: "bonus5k",
    label: "5K pts",
    description: "5K bonus points actually awarded (max +2 per challenge)",
    detailed: true,
    value: (r) => r.bonus5k,
    render: (r) => fmtPts(r.bonus5k),
  },
  {
    key: "bonusSniper",
    label: "Sniper pts",
    description: "Sniper bonus: top score on the round with the lowest average (split on ties)",
    detailed: true,
    value: (r) => r.bonusSniper,
    render: (r) => fmtPts(r.bonusSniper),
  },
  {
    key: "bonusConsistency",
    label: "Consistency",
    description: "Consistency bonuses: every round played and at or above the threshold",
    detailed: true,
    value: (r) => r.bonusConsistency,
    render: (r) => fmtPts(r.bonusConsistency),
  },
  {
    key: "bonusTotal",
    label: "Bonus pts",
    description: "Total bonus points (5K + sniper + consistency)",
    detailed: true,
    value: (r) => r.bonusTotal,
    render: (r) => fmtPts(r.bonusTotal),
  },
  {
    key: "dnfs",
    label: "DNFs",
    description: "Closed challenges not played (or disqualified)",
    detailed: true,
    lowerBetter: true,
    value: (r) => r.dnfs,
    render: (r) => r.dnfs,
  },
  {
    key: "finaleRank",
    label: "Finale",
    description: "Finale rank and league points",
    detailed: true,
    lowerBetter: true,
    finaleOnly: true,
    value: (r) => r.finaleRank,
    render: (r) =>
      r.finalePoints === null ? (
        <span className="text-muted">–</span>
      ) : r.finaleRank === null ? (
        <span className="text-muted">DNF</span>
      ) : (
        <span>
          {ord(r.finaleRank)} <span className="text-muted">· {fmtPts(r.finalePoints)}</span>
        </span>
      ),
  },
];

export const ALL_SORT_KEYS: SortKey[] = ["rank", "name", ...STAT_COLUMNS.map((c) => c.key)];

export const SORT_LABELS: Record<SortKey, string> = {
  rank: "Official rank",
  name: "Player",
  ...(Object.fromEntries(STAT_COLUMNS.map((c) => [c.key, c.label])) as Record<Exclude<SortKey, "rank" | "name">, string>),
};

export function defaultDir(key: SortKey): SortDir {
  if (key === "rank" || key === "name") return "asc";
  return STAT_COLUMNS.find((c) => c.key === key)?.lowerBetter ? "asc" : "desc";
}

export interface Preset {
  id: string;
  label: string;
  sort: SortKey;
  dir: SortDir;
}

export const PRESETS: Preset[] = [
  { id: "official", label: "Official", sort: "rank", dir: "asc" },
  { id: "raw", label: "Raw points", sort: "rawCounted", dir: "desc" },
  { id: "wins", label: "Wins", sort: "wins", dir: "desc" },
  { id: "avg", label: "Avg placement", sort: "avgPlacement", dir: "asc" },
  { id: "bonus", label: "Bonus points", sort: "bonusTotal", dir: "desc" },
  { id: "5k", label: "5Ks", sort: "fiveKRounds", dir: "desc" },
  { id: "consistent", label: "Most consistent", sort: "bonusConsistency", dir: "desc" },
];

/** Sort rows; nulls always last; ties fall back to official rank. */
export function sortRows(rows: LbRow[], key: SortKey, dir: SortDir): LbRow[] {
  const col = STAT_COLUMNS.find((c) => c.key === key);
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    let d = 0;
    if (key === "name") d = a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) * sign;
    else if (key === "rank") d = (a.rank - b.rank) * sign;
    else if (col) {
      const va = col.value(a);
      const vb = col.value(b);
      if (va === null && vb === null) d = 0;
      else if (va === null) return 1;
      else if (vb === null) return -1;
      else d = (va - vb) * sign;
    }
    if (Math.abs(d) > 1e-9) return d;
    return a.rank - b.rank || a.name.localeCompare(b.name);
  });
}
