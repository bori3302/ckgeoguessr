"use client";
/** Player challenge breakdown with expandable round scores (SPEC §9). */
import { Fragment, useState } from "react";
import Link from "next/link";
import { fmtPts } from "@/lib/scoring/engine";
import { Badge, RankCell } from "@/components/ui";
import { RoundScores } from "./round-scores";

export interface BreakdownRow {
  challengeId: number;
  index: number;
  dateLabel: string;
  title: string;
  mapName: string | null;
  isFinale: boolean;
  rank: number | null;
  tied: boolean;
  raw: number | null;
  roundsPlayed: number;
  roundsCount: number;
  placement: number;
  bonus5k: number;
  bonusSniper: number;
  bonusConsistency: number;
  league: number;
  dropped: boolean;
  dnf: boolean;
  dq: boolean;
  scores: (number | null)[] | null;
  sniperRound: number | null;
}

export function BreakdownTable({
  rows,
  maxPerRound,
  threshold,
  projected,
}: {
  rows: BreakdownRow[];
  maxPerRound: number;
  threshold: number;
  /** Season not complete: drops are projections. */
  projected: boolean;
}) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  const toggle = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const bonus = (x: number) => (x ? `+${fmtPts(x)}` : <span className="text-muted">–</span>);

  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
          <tr>
            <th scope="col" className="px-2 py-2 w-8">
              <span className="sr-only">Expand</span>
            </th>
            <th scope="col" className="px-2 py-2 sticky left-0 bg-surface-2">Challenge</th>
            <th scope="col" className="px-2 py-2">Date</th>
            <th scope="col" className="px-2 py-2 text-right">Rank</th>
            <th scope="col" className="px-2 py-2 text-right">Raw</th>
            <th scope="col" className="px-2 py-2 text-right">Place pts</th>
            <th scope="col" className="px-2 py-2 text-right">5K</th>
            <th scope="col" className="px-2 py-2 text-right">Sniper</th>
            <th scope="col" className="px-2 py-2 text-right">Cons.</th>
            <th scope="col" className="px-2 py-2 text-right">League pts</th>
            <th scope="col" className="px-2 py-2">Notes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isOpen = open.has(r.challengeId);
            const canExpand = !!r.scores && !r.dnf;
            return (
              <Fragment key={r.challengeId}>
                <tr className={`border-t border-line ${r.dropped ? "text-muted" : ""}`}>
                  <td className="px-2 py-2">
                    {canExpand && (
                      <button
                        type="button"
                        onClick={() => toggle(r.challengeId)}
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "Hide" : "Show"} round scores for challenge ${r.index}`}
                        className="h-6 w-6 rounded hover:bg-surface-2 text-muted"
                      >
                        <span aria-hidden="true" className={`inline-block transition-transform ${isOpen ? "rotate-90" : ""}`}>
                          ▸
                        </span>
                      </button>
                    )}
                  </td>
                  <td className="px-2 py-2 sticky left-0 bg-surface max-w-[220px]">
                    <Link href={`/challenges/${r.challengeId}`} className="hover:underline">
                      <span className="tabular text-muted mr-1">#{r.index}</span>
                      <span className="font-medium">{r.title}</span>
                    </Link>
                    {r.isFinale && (
                      <span className="ml-1">
                        <Badge tone="gold">Finale</Badge>
                      </span>
                    )}
                    {r.mapName && <div className="text-xs text-muted truncate">{r.mapName}</div>}
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{r.dateLabel}</td>
                  <td className="px-2 py-2 text-right">
                    <RankCell rank={r.rank} tied={r.tied} />
                  </td>
                  <td className="px-2 py-2 text-right tabular">
                    {r.raw === null ? "–" : r.raw.toLocaleString("en-US")}
                    {!r.dnf && r.roundsPlayed < r.roundsCount && (
                      <div className="text-[10px] text-muted">
                        {r.roundsPlayed}/{r.roundsCount} rounds
                      </div>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right tabular">{fmtPts(r.placement)}</td>
                  <td className="px-2 py-2 text-right tabular">{bonus(r.bonus5k)}</td>
                  <td className="px-2 py-2 text-right tabular">{bonus(r.bonusSniper)}</td>
                  <td className="px-2 py-2 text-right tabular">{bonus(r.bonusConsistency)}</td>
                  <td className={`px-2 py-2 text-right tabular font-semibold ${r.dropped ? "line-through" : ""}`}>
                    {fmtPts(r.league)}
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex flex-wrap gap-1">
                      {r.dropped && <Badge tone="warn">{projected ? "Projected drop" : "Dropped"}</Badge>}
                      {r.dq ? <Badge tone="danger">DQ</Badge> : r.dnf ? <Badge>DNF</Badge> : null}
                    </div>
                  </td>
                </tr>
                {isOpen && r.scores && (
                  <tr className="border-t border-line bg-bg/50">
                    <td colSpan={11} className="px-3 py-3">
                      <RoundScores
                        scores={r.scores}
                        maxPerRound={maxPerRound}
                        threshold={threshold}
                        sniperRound={r.sniperRound}
                        sniperWinner={r.bonusSniper > 0}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
