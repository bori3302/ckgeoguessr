/**
 * Scoring engine (SPEC §4 and §6). Pure functions, no IO.
 *
 * Points can be fractional (tie splits, sniper splits). Every sum is passed
 * through `round6` so float noise never changes a comparison.
 */
import type { LeagueSettings } from "./settings";

export const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
const EPS = 1e-9;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ChallengeInput {
  id: number;
  index: number;
  isFinale: boolean;
  roundsCount: number;
  /** Deadline passed or finalized. Only closed challenges count toward standings. */
  closed: boolean;
}

export interface PlayerRoundsInput {
  playerId: number;
  /** One entry per round (index 0 = round 1). null = round not played. */
  scores: (number | null)[];
  dq?: boolean;
}

export interface ChallengeResult {
  challengeId: number;
  playerId: number;
  scores: (number | null)[];
  rawTotal: number;
  roundsPlayed: number;
  dnf: boolean;
  dq: boolean;
  /** Competition rank (1,1,3…). null for DNF / DQ. */
  rank: number | null;
  tied: boolean;
  placementPoints: number;
  fiveKCount: number;
  bonus5k: number;
  bonusSniper: number;
  bonusConsistency: number;
  bonusTotal: number;
  leaguePoints: number;
}

export interface ChallengeSummary {
  challengeId: number;
  /** Average score per round among non-DQ players who played that round. null = nobody played. */
  roundAverages: (number | null)[];
  /** 1-based sniper (hardest) round, or null if nobody played. */
  sniperRound: number | null;
  sniperWinnerIds: number[];
  sniperTopScore: number | null;
  participants: number;
  results: ChallengeResult[];
}

// ---------------------------------------------------------------------------
// Placement points
// ---------------------------------------------------------------------------

/** Points for finishing at 1-based `position` (before any tie split). */
export function placementPoints(s: LeagueSettings, position: number, isFinale: boolean): number {
  if (!Number.isFinite(position) || position < 1) return 0;
  const base =
    position <= s.placementTable.length ? s.placementTable[position - 1] : s.participationPoints;
  return round6(base * (isFinale ? s.finaleMultiplier : 1));
}

/**
 * Each tied player's points when they share `positions`.
 * Example: positions [1, 2] → (30 + 23) / 2 = 26.5.
 */
export function tieSplit(s: LeagueSettings, positions: number[], isFinale: boolean): number {
  if (positions.length === 0) return 0;
  const sum = positions.reduce((acc, p) => acc + placementPoints(s, p, isFinale), 0);
  return round6(sum / positions.length);
}

// ---------------------------------------------------------------------------
// Per-challenge computation
// ---------------------------------------------------------------------------

function normalizeScores(scores: (number | null)[], rounds: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i < rounds; i++) {
    const v = scores[i];
    out.push(v === null || v === undefined || Number.isNaN(v) ? null : v);
  }
  return out;
}

export function computeChallenge(
  s: LeagueSettings,
  challenge: ChallengeInput,
  players: PlayerRoundsInput[],
): ChallengeSummary {
  const rounds = challenge.roundsCount;

  const base = players.map((p) => {
    const scores = normalizeScores(p.scores, rounds);
    const played = scores.filter((v): v is number => v !== null);
    const rawTotal = played.reduce((a, b) => a + b, 0);
    const dq = !!p.dq;
    const dnf = played.length === 0;
    return { playerId: p.playerId, scores, rawTotal, roundsPlayed: played.length, dq, dnf };
  });

  const ranked = base.filter((p) => !p.dq && !p.dnf);

  // --- Placement with tie splits -------------------------------------------
  const sorted = [...ranked].sort((a, b) => b.rawTotal - a.rawTotal || a.playerId - b.playerId);
  const rankInfo = new Map<number, { rank: number; tied: boolean; points: number }>();
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].rawTotal === sorted[i].rawTotal) j++;
    const positions: number[] = [];
    for (let k = i; k <= j; k++) positions.push(k + 1);
    const pts = tieSplit(s, positions, challenge.isFinale);
    for (let k = i; k <= j; k++) {
      rankInfo.set(sorted[k].playerId, { rank: i + 1, tied: j > i, points: pts });
    }
    i = j + 1;
  }

  // --- Sniper round ----------------------------------------------------------
  const roundAverages: (number | null)[] = [];
  for (let r = 0; r < rounds; r++) {
    const vals = ranked.map((p) => p.scores[r]).filter((v): v is number => v !== null);
    roundAverages.push(vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null);
  }
  let sniperIdx: number | null = null;
  roundAverages.forEach((avg, r) => {
    if (avg === null) return;
    // Strictly lower wins, so the earlier round keeps priority on equal averages.
    if (sniperIdx === null || avg < (roundAverages[sniperIdx] as number) - EPS) sniperIdx = r;
  });
  let sniperWinnerIds: number[] = [];
  let sniperTopScore: number | null = null;
  if (sniperIdx !== null) {
    const idx: number = sniperIdx;
    for (const p of ranked) {
      const v = p.scores[idx];
      if (v === null) continue;
      if (sniperTopScore === null || v > sniperTopScore) {
        sniperTopScore = v;
        sniperWinnerIds = [p.playerId];
      } else if (v === sniperTopScore) {
        sniperWinnerIds.push(p.playerId);
      }
    }
  }
  const sniperShare =
    s.bonuses.sniper.enabled && sniperWinnerIds.length
      ? round6(s.bonuses.sniper.points / sniperWinnerIds.length)
      : 0;

  // --- Assemble --------------------------------------------------------------
  const results: ChallengeResult[] = base.map((p) => {
    const counted = !p.dq && !p.dnf;
    const info = rankInfo.get(p.playerId);
    const fiveKCount = p.scores.filter((v) => v !== null && v >= s.maxPointsPerRound).length;
    const bonus5k =
      counted && s.bonuses.fiveK.enabled
        ? round6(Math.min(fiveKCount * s.bonuses.fiveK.pointsEach, s.bonuses.fiveK.maxPerChallenge))
        : 0;
    const bonusSniper = counted && sniperWinnerIds.includes(p.playerId) ? sniperShare : 0;
    const consistent =
      p.roundsPlayed === rounds && p.scores.every((v) => v !== null && v >= s.consistencyThreshold);
    const bonusConsistency =
      counted && consistent && s.bonuses.consistency.enabled ? s.bonuses.consistency.points : 0;
    const placement = counted && info ? info.points : 0;
    const bonusTotal = round6(bonus5k + bonusSniper + bonusConsistency);
    return {
      challengeId: challenge.id,
      playerId: p.playerId,
      scores: p.scores,
      rawTotal: p.rawTotal,
      roundsPlayed: p.roundsPlayed,
      dnf: p.dnf,
      dq: p.dq,
      rank: counted && info ? info.rank : null,
      tied: counted && info ? info.tied : false,
      placementPoints: placement,
      fiveKCount,
      bonus5k,
      bonusSniper,
      bonusConsistency,
      bonusTotal,
      leaguePoints: round6(placement + bonusTotal),
    };
  });

  results.sort(
    (a, b) =>
      (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
      b.rawTotal - a.rawTotal ||
      a.playerId - b.playerId,
  );

  return {
    challengeId: challenge.id,
    roundAverages,
    sniperRound: sniperIdx === null ? null : (sniperIdx as number) + 1,
    sniperWinnerIds,
    sniperTopScore,
    participants: ranked.length,
    results,
  };
}

// ---------------------------------------------------------------------------
// Season standings
// ---------------------------------------------------------------------------

export interface PlayerChallengeLine {
  challengeId: number;
  index: number;
  isFinale: boolean;
  result: ChallengeResult | null; // null = never played (DNF)
  leaguePoints: number;
  rawTotal: number;
  dropped: boolean;
}

export interface Standing {
  playerId: number;
  rank: number;
  tied: boolean;
  totalPoints: number;
  totalBeforeDrops: number;
  droppedPoints: number;
  droppedChallengeIds: number[];
  rawCounted: number;
  rawAll: number;
  wins: number;
  podiums: number;
  top10s: number;
  played: number;
  dnfs: number;
  closedChallenges: number;
  avgPlacement: number | null;
  bestFinish: number | null;
  bestFinishChallengeId: number | null;
  avgRaw: number | null;
  bestRaw: number | null;
  avgRound: number | null;
  fiveKRounds: number;
  bonus5k: number;
  bonusSniper: number;
  bonusConsistency: number;
  bonusTotal: number;
  finaleRank: number | null;
  finalePoints: number | null;
  lines: PlayerChallengeLine[];
}

/**
 * How many challenges get dropped given how many have closed.
 * Drops only kick in once more challenges have closed than would be dropped,
 * so early-season standings are not all zero (SPEC §4.7).
 */
export function effectiveDropCount(s: LeagueSettings, closedCount: number): number {
  return closedCount > s.dropLowest ? s.dropLowest : 0;
}

export function computeStandings(
  s: LeagueSettings,
  challenges: ChallengeInput[],
  summaries: ChallengeSummary[],
  rosterPlayerIds: number[],
  /** Players removed from the standings entirely (e.g. season-level DQ). */
  excludePlayerIds: Iterable<number> = [],
): Standing[] {
  const closed = [...challenges].filter((c) => c.closed).sort((a, b) => a.index - b.index);
  const summaryById = new Map(summaries.map((x) => [x.challengeId, x]));
  const dropCount = effectiveDropCount(s, closed.length);

  // Players: roster plus anyone who has a result in a closed challenge.
  const ids = new Set(rosterPlayerIds);
  for (const c of closed) {
    for (const r of summaryById.get(c.id)?.results ?? []) if (!r.dnf) ids.add(r.playerId);
  }
  for (const id of excludePlayerIds) ids.delete(id);

  const standings: Standing[] = [...ids].map((playerId) => {
    const lines: PlayerChallengeLine[] = closed.map((c) => {
      const res = summaryById.get(c.id)?.results.find((r) => r.playerId === playerId) ?? null;
      return {
        challengeId: c.id,
        index: c.index,
        isFinale: c.isFinale,
        result: res,
        leaguePoints: res?.leaguePoints ?? 0,
        rawTotal: res && !res.dq ? res.rawTotal : 0,
        dropped: false,
      };
    });

    // Drops: lowest league points, then lower raw, then earlier challenge.
    const candidates = lines
      .filter((l) => s.finaleDroppable || !l.isFinale)
      .sort(
        (a, b) =>
          a.leaguePoints - b.leaguePoints || a.rawTotal - b.rawTotal || a.index - b.index,
      );
    for (const l of candidates.slice(0, Math.min(dropCount, candidates.length))) l.dropped = true;

    const counted = lines.filter((l) => !l.dropped);
    const playedRes = lines
      .map((l) => l.result)
      .filter((r): r is ChallengeResult => !!r && !r.dnf && !r.dq);
    const ranks = playedRes.map((r) => r.rank as number);
    const allRoundScores = playedRes.flatMap((r) =>
      r.scores.filter((v): v is number => v !== null),
    );
    let bestFinish: number | null = null;
    let bestFinishChallengeId: number | null = null;
    for (const r of playedRes) {
      if (bestFinish === null || (r.rank as number) < bestFinish) {
        bestFinish = r.rank;
        bestFinishChallengeId = r.challengeId;
      }
    }
    const finaleLine = lines.find((l) => l.isFinale);
    const sum = (xs: number[]) => round6(xs.reduce((a, b) => a + b, 0));
    const totalBeforeDrops = sum(lines.map((l) => l.leaguePoints));
    const totalPoints = sum(counted.map((l) => l.leaguePoints));

    return {
      playerId,
      rank: 0,
      tied: false,
      totalPoints,
      totalBeforeDrops,
      droppedPoints: round6(totalBeforeDrops - totalPoints),
      droppedChallengeIds: lines.filter((l) => l.dropped).map((l) => l.challengeId),
      rawCounted: counted.reduce((a, l) => a + l.rawTotal, 0),
      rawAll: lines.reduce((a, l) => a + l.rawTotal, 0),
      wins: ranks.filter((r) => r === 1).length,
      podiums: ranks.filter((r) => r <= 3).length,
      top10s: ranks.filter((r) => r <= 10).length,
      played: playedRes.length,
      dnfs: closed.length - playedRes.length,
      closedChallenges: closed.length,
      avgPlacement: ranks.length ? round6(ranks.reduce((a, b) => a + b, 0) / ranks.length) : null,
      bestFinish,
      bestFinishChallengeId,
      avgRaw: playedRes.length
        ? round6(playedRes.reduce((a, r) => a + r.rawTotal, 0) / playedRes.length)
        : null,
      bestRaw: playedRes.length ? Math.max(...playedRes.map((r) => r.rawTotal)) : null,
      avgRound: allRoundScores.length
        ? round6(allRoundScores.reduce((a, b) => a + b, 0) / allRoundScores.length)
        : null,
      fiveKRounds: playedRes.reduce((a, r) => a + r.fiveKCount, 0),
      bonus5k: sum(playedRes.map((r) => r.bonus5k)),
      bonusSniper: sum(playedRes.map((r) => r.bonusSniper)),
      bonusConsistency: sum(playedRes.map((r) => r.bonusConsistency)),
      bonusTotal: sum(playedRes.map((r) => r.bonusTotal)),
      finaleRank: finaleLine?.result?.rank ?? null,
      finalePoints: finaleLine ? finaleLine.leaguePoints : null,
      lines,
    };
  });

  const cmp = (a: Standing, b: Standing): number => {
    for (const key of s.tiebreakers) {
      const d = b[key] - a[key];
      if (Math.abs(d) > EPS) return d;
    }
    return 0;
  };
  standings.sort((a, b) => cmp(a, b) || a.playerId - b.playerId);
  for (let k = 0; k < standings.length; k++) {
    if (k > 0 && cmp(standings[k - 1], standings[k]) === 0) {
      standings[k].rank = standings[k - 1].rank;
      standings[k].tied = true;
      standings[k - 1].tied = true;
    } else {
      standings[k].rank = k + 1;
    }
  }
  return standings;
}

/** Format fractional points: 26.5, 18.33, 30. */
export function fmtPts(x: number | null | undefined): string {
  if (x === null || x === undefined) return "–";
  const r = Math.round(x * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, "");
}
