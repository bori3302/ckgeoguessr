/** Career tab of the player page (SPEC §9). Server component. */
import Link from "next/link";
import type { Player } from "@prisma/client";
import type { getPlayerCareer } from "@/lib/league";
import { fmtPts } from "@/lib/scoring/engine";
import { Badge, EmptyState, RankCell, Stat } from "@/components/ui";
import { SeasonStatusBadge, isSeasonComplete } from "./player-bits";
import { seasonChampionId } from "./compute";

type CareerRows = Awaited<ReturnType<typeof getPlayerCareer>>;

const n = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined ? "–" : x.toLocaleString("en-US", { maximumFractionDigits: digits });

export function PlayerCareerView({ player, rows }: { player: Player; rows: CareerRows }) {
  if (rows.length === 0) return <EmptyState>{player.displayName} hasn&apos;t played a season yet.</EmptyState>;

  let titles = 0;
  let wins = 0;
  let podiums = 0;
  let fiveKs = 0;
  let roundSum = 0;
  let roundCount = 0;
  let bestSeason: { rank: number; season: number } | null = null;
  let bestRaw: { raw: number; season: number; challengeId: number; index: number } | null = null;

  const view = rows.map(({ season, standing, seasonPlayers, data }) => {
    const complete = isSeasonComplete(season.status);
    const hasResults = !!standing && standing.closedChallenges > 0;
    const champion = complete && seasonChampionId(data) === player.id;
    if (champion) titles++;
    if (standing) {
      wins += standing.wins;
      podiums += standing.podiums;
      fiveKs += standing.fiveKRounds;
      for (const l of standing.lines) {
        const r = l.result;
        if (!r || r.dnf || r.dq) continue;
        for (const v of r.scores) {
          if (v === null) continue;
          roundSum += v;
          roundCount++;
        }
        if (!bestRaw || r.rawTotal > bestRaw.raw) {
          bestRaw = { raw: r.rawTotal, season: season.number, challengeId: r.challengeId, index: l.index };
        }
      }
      if (hasResults && standing.played > 0 && (!bestSeason || standing.rank < bestSeason.rank)) {
        bestSeason = { rank: standing.rank, season: season.number };
      }
    }
    return { season, standing, seasonPlayers, complete, champion, hasResults, total: data.challenges.length };
  });

  const best = bestSeason as { rank: number; season: number } | null;
  const raw = bestRaw as { raw: number; season: number; challengeId: number; index: number } | null;

  return (
    <div className="space-y-6">
      <section aria-label="Career stats" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        <Stat label="Seasons played" value={rows.length} />
        <Stat label="Titles" value={titles} />
        <Stat
          label="Best season finish"
          value={best ? <RankCell rank={best.rank} /> : "–"}
          hint={best ? `Season ${best.season}` : undefined}
        />
        <Stat label="Challenge wins" value={wins} />
        <Stat label="Podiums" value={podiums} />
        <Stat label="All-time avg round" value={roundCount ? n(roundSum / roundCount) : "–"} />
        <Stat label="Total 5Ks" value={fiveKs} />
        <Stat
          label="Career best raw"
          value={raw ? n(raw.raw) : "–"}
          hint={
            raw ? (
              <Link href={`/challenges/${raw.challengeId}`} className="hover:underline">
                Season {raw.season} · #{raw.index}
              </Link>
            ) : undefined
          }
        />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Seasons</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 sticky left-0 bg-surface-2">Season</th>
                <th scope="col" className="px-3 py-2">Status</th>
                <th scope="col" className="px-3 py-2 text-right">Rank</th>
                <th scope="col" className="px-3 py-2 text-right">Points</th>
                <th scope="col" className="px-3 py-2 text-right">Wins</th>
                <th scope="col" className="px-3 py-2 text-right">Podiums</th>
                <th scope="col" className="px-3 py-2 text-right">Played</th>
                <th scope="col" className="px-3 py-2 text-right">Avg round</th>
                <th scope="col" className="px-3 py-2 text-right">5Ks</th>
              </tr>
            </thead>
            <tbody>
              {[...view].reverse().map((v) => (
                <tr key={v.season.id} className="border-t border-line">
                  <td className="px-3 py-2 sticky left-0 bg-surface">
                    <Link href={`/players/${player.slug}?season=${v.season.number}`} className="font-medium hover:underline">
                      {v.season.name}
                    </Link>
                    {v.champion && (
                      <span className="ml-2">
                        <Badge tone="gold">Champion</Badge>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <SeasonStatusBadge status={v.season.status} />
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {v.standing && v.hasResults ? (
                      <>
                        <RankCell rank={v.standing.rank} tied={v.standing.tied} />
                        <span className="text-muted"> / {v.seasonPlayers}</span>
                      </>
                    ) : (
                      <span className="text-muted">–</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular font-semibold">{fmtPts(v.standing?.totalPoints ?? 0)}</td>
                  <td className="px-3 py-2 text-right tabular">{v.standing?.wins ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular">{v.standing?.podiums ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular">
                    {v.standing?.played ?? 0}/{v.total}
                  </td>
                  <td className="px-3 py-2 text-right tabular">{n(v.standing?.avgRound)}</td>
                  <td className="px-3 py-2 text-right tabular">{v.standing?.fiveKRounds ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
