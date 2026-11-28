import Link from "next/link";
import type { CSSProperties } from "react";
import { fmtPts } from "@/lib/scoring/engine";
import { fmtDate } from "@/lib/time";
import { RankCell } from "@/components/ui";
import { PlayerLink } from "./player-cell";
import type { LbCell, LbChallenge, LbRow } from "./types";

/** Heat colour by placement, theme-aware via CSS variables. */
function heat(cell: LbCell, participants: number): CSSProperties | undefined {
  if (cell.dnf || cell.rank === null || cell.dropped) return undefined;
  if (cell.rank === 1) return { backgroundColor: "color-mix(in srgb, var(--gold) 42%, transparent)" };
  if (cell.rank <= 3) return { backgroundColor: "color-mix(in srgb, var(--gold) 22%, transparent)" };
  const t = participants > 1 ? 1 - (cell.rank - 1) / (participants - 1) : 1;
  const pct = Math.round(5 + Math.max(0, Math.min(1, t)) * 32);
  return { backgroundColor: `color-mix(in srgb, var(--accent) ${pct}%, transparent)` };
}

function cellTitle(row: LbRow, c: LbChallenge, cell: LbCell): string {
  const head = `${row.name} — #${c.index} ${c.title}${c.isFinale ? " (finale)" : ""}`;
  if (cell.dq) return `${head}\nDisqualified (counts as DNF)${cell.dropped ? "\nDropped" : ""}`;
  if (cell.dnf) return `${head}\nDNF — 0 pts${cell.dropped ? "\nDropped" : ""}`;
  const bonuses = [
    cell.b5k ? `5K +${fmtPts(cell.b5k)}` : null,
    cell.bSniper ? `Sniper +${fmtPts(cell.bSniper)}` : null,
    cell.bCons ? `Consistency +${fmtPts(cell.bCons)}` : null,
  ].filter(Boolean);
  return [
    head,
    `Rank ${cell.tied ? "T-" : ""}${cell.rank} of ${c.participants}`,
    `Raw ${(cell.raw ?? 0).toLocaleString("en-US")}${cell.roundsPlayed < 10 ? ` (${cell.roundsPlayed} rounds played)` : ""}`,
    `Bonuses: ${bonuses.length ? bonuses.join(", ") : "none"}`,
    `League points ${fmtPts(cell.lp)}`,
    cell.dropped ? "Dropped (not counted)" : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function MatrixTable({
  rows,
  challenges,
  seasonNumber,
}: {
  rows: LbRow[];
  challenges: LbChallenge[];
  seasonNumber: number;
}) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="min-w-max border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            League points per player per closed challenge. Dropped results are struck through; dashes mark DNFs.
          </caption>
          <thead className="text-xs">
            <tr className="[&>th]:border-b [&>th]:border-line [&>th]:bg-surface-2">
              <th scope="col" className="sticky left-0 z-20 min-w-44 max-w-52 border-r border-r-line px-2 py-2 text-left font-medium text-muted">
                Player
              </th>
              {challenges.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className="min-w-12 px-1 py-2 text-center font-medium"
                  style={c.isFinale ? { backgroundColor: "color-mix(in srgb, var(--gold) 25%, var(--surface-2))" } : undefined}
                >
                  <Link
                    href={`/challenges/${c.id}`}
                    title={`#${c.index} ${c.title} · ${fmtDate(c.date)}${c.isFinale ? " · Finale (×2 placement)" : ""}`}
                    className="block rounded px-1 hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    {c.isFinale ? (
                      <span className="text-gold">
                        <span aria-hidden>★</span>
                        <span className="sr-only">Finale </span>#{c.index}
                      </span>
                    ) : (
                      <>#{c.index}</>
                    )}
                  </Link>
                </th>
              ))}
              <th scope="col" className="border-l border-l-line px-3 py-2 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.playerId} className="group [&>*]:border-b [&>*]:border-line last:[&>*]:border-b-0">
                <th
                  scope="row"
                  className="sticky left-0 z-10 min-w-44 max-w-52 border-r border-r-line bg-surface px-2 py-1.5 text-left font-normal group-hover:bg-surface-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-8 shrink-0 text-xs">
                      <RankCell rank={r.rank} tied={r.tied} />
                    </span>
                    <PlayerLink row={r} seasonNumber={seasonNumber} />
                  </div>
                </th>
                {r.cells.map((cell, i) => {
                  const c = challenges[i];
                  if (!c) return null;
                  const title = cellTitle(r, c, cell);
                  return (
                    <td
                      key={c.id}
                      title={title}
                      aria-label={title.replace(/\n/g, ". ")}
                      className={`px-1 py-1.5 text-center tabular whitespace-nowrap ${
                        c.isFinale ? "border-x border-x-gold/40" : ""
                      } ${cell.dropped ? "text-muted line-through opacity-60" : ""}`}
                      style={heat(cell, c.participants)}
                    >
                      {cell.dnf ? (
                        <span className={cell.dq ? "text-danger" : "text-muted"}>{cell.dq ? "DQ" : "–"}</span>
                      ) : (
                        fmtPts(cell.lp)
                      )}
                    </td>
                  );
                })}
                <td className="border-l border-l-line px-3 py-1.5 text-right font-semibold tabular group-hover:bg-surface-2">
                  {fmtPts(r.totalPoints)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm" style={{ backgroundColor: "color-mix(in srgb, var(--gold) 42%, transparent)" }} />
          1st
        </li>
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm" style={{ backgroundColor: "color-mix(in srgb, var(--gold) 22%, transparent)" }} />
          Podium
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className="inline-block h-3 w-5 rounded-sm"
            style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--accent) 37%, transparent), color-mix(in srgb, var(--accent) 5%, transparent))" }}
          />
          Higher → lower placement
        </li>
        <li>
          <span className="line-through opacity-60">12</span> dropped
        </li>
        <li>– DNF</li>
        <li>
          <span className="text-gold">★</span> finale (×2 placement)
        </li>
        <li>Hover or long-press a cell for rank, raw score and bonuses.</li>
      </ul>
    </div>
  );
}
