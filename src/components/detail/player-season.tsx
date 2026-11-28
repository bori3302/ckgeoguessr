/** Season tab of the player page (SPEC §9). Server component. */
import Link from "next/link";
import type { Player } from "@prisma/client";
import type { SeasonData } from "@/lib/league";
import { effectiveDropCount, fmtPts } from "@/lib/scoring/engine";
import { fmtDate } from "@/lib/time";
import { Badge, Card, EmptyState, RankCell, Stat } from "@/components/ui";
import { BreakdownTable, type BreakdownRow } from "./breakdown-table";
import { leagueAverageRaw, rankProgression } from "./compute";
import { isSeasonComplete } from "./player-bits";
import { RankProgressionChart } from "@/components/charts/rank-progression-chart";
import { RawVsAverageChart } from "@/components/charts/raw-vs-average-chart";

const n = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined
    ? "–"
    : x.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export function PlayerSeasonView({ player, data }: { player: Player; data: SeasonData }) {
  const { season, settings, challenges, standings } = data;
  const st = standings.find((s) => s.playerId === player.id);
  if (!st) {
    return (
      <EmptyState>
        {player.displayName} is not part of {season.name}.{" "}
        <Link href={`/players/${player.slug}?tab=career`} className="text-accent underline">
          View career
        </Link>
      </EmptyState>
    );
  }

  const byId = new Map(challenges.map((c) => [c.id, c]));
  const closed = challenges.filter((c) => c.closed);
  const complete = isSeasonComplete(season.status);
  const dropCount = effectiveDropCount(settings, closed.length);
  const fieldSize = standings.length;

  const rows: BreakdownRow[] = st.lines.map((l) => {
    const c = byId.get(l.challengeId)!;
    const r = l.result;
    const sum = data.summaries.get(c.id);
    const dq = !!r?.dq;
    const dnf = !r || r.dnf || dq;
    return {
      challengeId: c.id,
      index: c.index,
      dateLabel: fmtDate(c.date),
      title: c.title,
      mapName: c.mapName,
      isFinale: c.isFinale,
      rank: r?.rank ?? null,
      tied: r?.tied ?? false,
      raw: dnf ? null : r!.rawTotal,
      roundsPlayed: r?.roundsPlayed ?? 0,
      roundsCount: c.roundsCount,
      placement: r?.placementPoints ?? 0,
      bonus5k: r?.bonus5k ?? 0,
      bonusSniper: r?.bonusSniper ?? 0,
      bonusConsistency: r?.bonusConsistency ?? 0,
      league: l.leaguePoints,
      dropped: l.dropped,
      dnf,
      dq,
      scores: r && !r.dnf ? r.scores : null,
      sniperRound: sum?.sniperRound ?? null,
    };
  });

  const progression = rankProgression(data, player.id);
  const rawData = st.lines.map((l) => {
    const c = byId.get(l.challengeId)!;
    const r = l.result;
    return {
      label: `#${c.index}`,
      title: c.title,
      raw: r && !r.dnf && !r.dq ? r.rawTotal : null,
      avg: leagueAverageRaw(data, c.id),
    };
  });

  const bestFinishChallenge = st.bestFinishChallengeId ? byId.get(st.bestFinishChallengeId) : undefined;
  const droppedLabels = st.droppedChallengeIds
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((c) => `#${c!.index}`)
    .join(", ");
  const finale = challenges.find((c) => c.isFinale);
  const finaleClosed = finale?.closed;

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted">{season.name}</div>
            <div className="text-3xl font-bold">
              <RankCell rank={closed.length ? st.rank : null} tied={st.tied} />
              <span className="text-base font-normal text-muted"> / {fieldSize}</span>
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-muted">League points</div>
            <div className="text-3xl font-bold tabular">{fmtPts(st.totalPoints)}</div>
          </div>
          <div className="text-sm">
            <div className="text-xs uppercase tracking-wide text-muted">Record</div>
            <div className="tabular">
              <strong>{st.wins}</strong> W · <strong>{st.podiums}</strong> podiums ·{" "}
              <strong>{st.played}</strong>/{challenges.length} played
            </div>
          </div>
          <Link href={`/leaderboard?season=${season.number}`} className="ml-auto text-sm text-accent hover:underline">
            Full leaderboard →
          </Link>
        </div>
        {!complete && dropCount > 0 && (
          <p className="mt-3 text-xs text-muted">
            Drops are projected: the lowest {dropCount} challenge totals are dropped and recalculated as the season goes on.
          </p>
        )}
      </Card>

      {closed.length === 0 ? (
        <EmptyState>No challenges have closed yet in {season.name}. Check back after the first deadline.</EmptyState>
      ) : (
        <>
          {/* Stat cards (SPEC §7.2) */}
          <section aria-label="Season stats" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <Stat label="Points before drops" value={fmtPts(st.totalBeforeDrops)} />
            <Stat
              label={complete ? "Dropped" : "Projected drops"}
              value={fmtPts(st.droppedPoints)}
              hint={droppedLabels || "None yet"}
            />
            <Stat label="Raw (counted)" value={n(st.rawCounted)} hint={`${n(st.rawAll)} all challenges`} />
            <Stat label="Podiums" value={st.podiums} />
            <Stat label="Top 10s" value={st.top10s} />
            <Stat label="Avg placement" value={n(st.avgPlacement, 2)} />
            <Stat
              label="Best finish"
              value={st.bestFinish === null ? "–" : <RankCell rank={st.bestFinish} />}
              hint={bestFinishChallenge ? `#${bestFinishChallenge.index} ${bestFinishChallenge.title}` : undefined}
            />
            <Stat label="Avg raw score" value={n(st.avgRaw)} />
            <Stat label="Best raw score" value={n(st.bestRaw)} />
            <Stat label="Avg round score" value={n(st.avgRound)} />
            <Stat label="5K rounds" value={st.fiveKRounds} />
            <Stat label="5K bonus pts" value={fmtPts(st.bonus5k)} />
            <Stat label="Sniper pts" value={fmtPts(st.bonusSniper)} />
            <Stat label="Consistency bonuses" value={fmtPts(st.bonusConsistency)} />
            <Stat label="Total bonus pts" value={fmtPts(st.bonusTotal)} />
            <Stat label="DNFs" value={st.dnfs} />
            <Stat
              label="Finale"
              value={
                !finale ? (
                  "–"
                ) : !finaleClosed ? (
                  <span className="text-base text-muted">Not played yet</span>
                ) : st.finaleRank === null ? (
                  "DNF"
                ) : (
                  <RankCell rank={st.finaleRank} />
                )
              }
              hint={finaleClosed && st.finalePoints !== null ? `${fmtPts(st.finalePoints)} pts` : undefined}
            />
          </section>

          {/* Breakdown */}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Challenge breakdown</h2>
            <p className="text-sm text-muted">
              Open a row to see round scores. Challenges that are still open are hidden until their deadline.
            </p>
            <BreakdownTable
              rows={rows}
              maxPerRound={settings.maxPointsPerRound}
              threshold={settings.consistencyThreshold}
              projected={!complete}
            />
            {rows.some((r) => r.dropped) && (
              <p className="text-xs text-muted">
                <Badge tone="warn">{complete ? "Dropped" : "Projected drop"}</Badge> challenges don&apos;t count toward
                the total.
              </p>
            )}
          </section>

          {/* Charts */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Rank progression">
              {progression.length ? (
                <RankProgressionChart data={progression} fieldSize={Math.max(...progression.map((p) => p.field))} />
              ) : (
                <p className="text-sm text-muted">Not enough data yet.</p>
              )}
            </Card>
            <Card title="Raw score vs league average">
              <RawVsAverageChart
                data={rawData}
                max={settings.roundsPerChallenge * settings.maxPointsPerRound}
              />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
