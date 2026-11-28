import { RankCell } from "@/components/ui";
import type { SortDir, SortKey, StatColumn } from "./columns";
import { Movement, PlayerLink } from "./player-cell";
import type { LbRow } from "./types";

function SortHeader({
  label,
  title,
  sortKey,
  sort,
  dir,
  onSort,
  className = "",
  align = "right",
}: {
  label: string;
  title?: string;
  sortKey: SortKey;
  sort: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  className?: string;
  align?: "left" | "right";
}) {
  const active = sort === sortKey;
  return (
    <th
      scope="col"
      aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={`px-2 py-2 font-medium whitespace-nowrap ${align === "right" ? "text-right" : "text-left"} ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        title={title ? `${title} — sort` : "Sort"}
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-text focus-visible:outline-2 focus-visible:outline-accent ${
          align === "right" ? "flex-row-reverse" : ""
        } ${active ? "text-text" : "text-muted"}`}
      >
        <span>{label}</span>
        <span aria-hidden className={`text-[10px] ${active ? "text-accent" : "opacity-30"}`}>
          {active ? (dir === "asc" ? "▲" : "▼") : "↕"}
        </span>
      </button>
    </th>
  );
}

export function StandingsTable({
  rows,
  columns,
  sort,
  dir,
  onSort,
  dropCount,
  seasonNumber,
}: {
  rows: LbRow[];
  columns: StatColumn[];
  sort: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  dropCount: number;
  seasonNumber: number;
}) {
  const official = sort === "rank";
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          Season standings{dropCount > 0 ? `, lowest ${dropCount} challenges dropped` : ""}
        </caption>
        <thead className="text-xs">
          <tr className="[&>th]:border-b [&>th]:border-line [&>th]:bg-surface-2">
            <SortHeader
              label="Rank"
              title="Official rank"
              sortKey="rank"
              sort={sort}
              dir={dir}
              onSort={onSort}
              align="left"
              className="sticky left-0 z-20 w-16 min-w-16"
            />
            <SortHeader
              label="Player"
              sortKey="name"
              sort={sort}
              dir={dir}
              onSort={onSort}
              align="left"
              className="sticky left-16 z-20 min-w-36 max-w-48 border-r border-r-line"
            />
            {columns.map((c) => (
              <SortHeader key={c.key} label={c.label} title={c.description} sortKey={c.key} sort={sort} dir={dir} onSort={onSort} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.playerId} className="group [&>td]:border-b [&>td]:border-line last:[&>td]:border-b-0">
              <td
                className={`sticky left-0 z-10 w-16 min-w-16 bg-surface px-2 py-2 group-hover:bg-surface-2 ${
                  official ? "" : "opacity-80"
                }`}
              >
                <div className="flex items-baseline gap-1.5">
                  <RankCell rank={r.rank} tied={r.tied} />
                  <Movement rank={r.rank} prev={r.prevRank} />
                </div>
              </td>
              <th
                scope="row"
                className="sticky left-16 z-10 min-w-36 max-w-48 border-r border-r-line bg-surface px-2 py-2 text-left font-normal group-hover:bg-surface-2"
              >
                <PlayerLink row={r} seasonNumber={seasonNumber} />
              </th>
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`px-3 py-2 text-right tabular whitespace-nowrap group-hover:bg-surface-2 ${
                    sort === c.key ? "bg-accent/5" : ""
                  }`}
                >
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
