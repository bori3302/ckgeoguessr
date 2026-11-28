import { Suspense } from "react";
import type { Metadata } from "next";
import { getPublicSeasons, loadSeasonData, resolvePublicSeason } from "@/lib/league";
import { effectiveDropCount } from "@/lib/scoring/engine";
import { EmptyState, PageHeader } from "@/components/ui";
import { SeasonSelect } from "@/components/season-select";
import { LeaderboardClient } from "@/components/leaderboard/leaderboard-client";
import type { LbCell, LbChallenge, LbData, LbRow } from "@/components/leaderboard/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leaderboard" };

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const season = await resolvePublicSeason(sp.season);
  if (!season) {
    return (
      <>
        <PageHeader title="Leaderboard" />
        <EmptyState>No season has been set up yet.</EmptyState>
      </>
    );
  }
  const [data, seasons] = await Promise.all([loadSeasonData(season.id), getPublicSeasons()]);
  if (!data) {
    return (
      <>
        <PageHeader title="Leaderboard" />
        <EmptyState>Season not found.</EmptyState>
      </>
    );
  }

  const closed = data.challenges.filter((c) => c.closed);
  const challengeById = new Map(data.challenges.map((c) => [c.id, c]));
  const challenges: LbChallenge[] = closed.map((c) => ({
    id: c.id,
    index: c.index,
    title: c.title,
    date: c.date,
    isFinale: c.isFinale,
    participants: data.summaries.get(c.id)?.participants ?? 0,
  }));

  const rows: LbRow[] = data.standings.map((st) => {
    const p = data.players.get(st.playerId);
    const lineById = new Map(st.lines.map((l) => [l.challengeId, l]));
    const cells: LbCell[] = closed.map((c) => {
      const l = lineById.get(c.id);
      const r = l?.result ?? null;
      const dq = !!r?.dq;
      const dnf = !r || r.dnf || dq;
      return {
        lp: l?.leaguePoints ?? 0,
        rank: dnf ? null : r!.rank,
        tied: !dnf && !!r?.tied,
        raw: dnf ? null : r!.rawTotal,
        roundsPlayed: r?.roundsPlayed ?? 0,
        b5k: r?.bonus5k ?? 0,
        bSniper: r?.bonusSniper ?? 0,
        bCons: r?.bonusConsistency ?? 0,
        dropped: !!l?.dropped,
        dnf,
        dq,
      };
    });
    const label = (id: number | null) => {
      const c = id === null ? undefined : challengeById.get(id);
      return c ? `#${c.index} ${c.title}` : null;
    };
    return {
      playerId: st.playerId,
      name: p?.displayName ?? `Player ${st.playerId}`,
      slug: p?.slug ?? String(st.playerId),
      avatarUrl: p?.avatarUrl ?? null,
      rank: st.rank,
      tied: st.tied,
      prevRank: data.previousRanks.get(st.playerId) ?? null,
      totalPoints: st.totalPoints,
      totalBeforeDrops: st.totalBeforeDrops,
      droppedPoints: st.droppedPoints,
      droppedLabel: st.droppedChallengeIds.map(label).filter(Boolean).join(", "),
      rawCounted: st.rawCounted,
      wins: st.wins,
      podiums: st.podiums,
      top10s: st.top10s,
      played: st.played,
      closed: st.closedChallenges,
      dnfs: st.dnfs,
      avgPlacement: st.avgPlacement,
      bestFinish: st.bestFinish,
      bestFinishLabel: label(st.bestFinishChallengeId),
      avgRaw: st.avgRaw,
      bestRaw: st.bestRaw,
      avgRound: st.avgRound,
      fiveKRounds: st.fiveKRounds,
      bonus5k: st.bonus5k,
      bonusSniper: st.bonusSniper,
      bonusConsistency: st.bonusConsistency,
      bonusTotal: st.bonusTotal,
      finaleRank: st.finaleRank,
      finalePoints: st.finalePoints,
      cells,
    };
  });

  const total = data.challenges.length;
  const dropCount = effectiveDropCount(data.settings, closed.length);
  const dropsFinal = total > 0 && closed.length === total;
  const lbData: LbData = {
    seasonNumber: season.number,
    challenges,
    rows,
    dropCount,
    dropsFinal,
    hasFinale: data.challenges.some((c) => c.isFinale),
  };

  const subtitle = (
    <>
      {season.name} · {closed.length} of {total} challenges closed
      {dropCount > 0
        ? ` · lowest ${dropCount} dropped${dropsFinal ? "" : " (projected)"}`
        : data.settings.dropLowest > 0 && closed.length > 0
          ? ` · drops start after ${data.settings.dropLowest + 1} closed challenges`
          : ""}
    </>
  );

  return (
    <>
      <PageHeader
        title="Leaderboard"
        subtitle={subtitle}
        actions={
          <Suspense fallback={null}>
            <SeasonSelect
              seasons={seasons.map((s) => ({ number: s.number, name: s.name }))}
              current={season.number}
            />
          </Suspense>
        }
      />
      {closed.length === 0 || rows.length === 0 ? (
        <EmptyState>Standings appear after the first challenge closes at 11:59 PM ET.</EmptyState>
      ) : (
        <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-surface-2" aria-hidden />}>
          <LeaderboardClient data={lbData} />
        </Suspense>
      )}
    </>
  );
}
