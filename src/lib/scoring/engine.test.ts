/**
 * Scoring engine tests (SPEC §4, §6). Every expected value below is computed by
 * hand from the rules in SPEC.md, never by calling the engine.
 */
import { describe, expect, it } from "vitest";
import {
  computeChallenge,
  computeStandings,
  effectiveDropCount,
  fmtPts,
  placementPoints,
  round6,
  tieSplit,
  type ChallengeInput,
  type ChallengeResult,
  type ChallengeSummary,
  type PlayerRoundsInput,
  type Standing,
} from "./engine";
import { DEFAULT_SETTINGS, type LeagueSettings } from "./settings";

const S = DEFAULT_SETTINGS;
const fill = (v: number | null, n = 10): (number | null)[] => Array.from({ length: n }, () => v);
const ch = (id: number, index: number, opts: Partial<ChallengeInput> = {}): ChallengeInput => ({
  id,
  index,
  isFinale: false,
  roundsCount: 10,
  closed: true,
  ...opts,
});
const res = (sum: ChallengeSummary, playerId: number): ChallengeResult => {
  const r = sum.results.find((x) => x.playerId === playerId);
  if (!r) throw new Error(`no result for ${playerId}`);
  return r;
};
const st = (rows: Standing[], playerId: number): Standing => {
  const r = rows.find((x) => x.playerId === playerId);
  if (!r) throw new Error(`no standing for ${playerId}`);
  return r;
};
/** n players with strictly decreasing single-round totals (player i+1 scores 4000 - i*10 on one round). */
const ladder = (n: number): PlayerRoundsInput[] =>
  Array.from({ length: n }, (_, i) => ({ playerId: i + 1, scores: [4000 - i * 10] }));

// ---------------------------------------------------------------------------
describe("placementPoints", () => {
  it("looks up positions 1..20 (11–15 → 2, 16+ → 1)", () => {
    const expected = [30, 23, 18, 14, 11, 9, 7, 5, 4, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1];
    expected.forEach((pts, i) => expect(placementPoints(S, i + 1, false)).toBe(pts));
    expect(placementPoints(S, 100, false)).toBe(1);
  });

  it("doubles every position in the finale", () => {
    const expected = [60, 46, 36, 28, 22, 18, 14, 10, 8, 6, 4, 4, 4, 4, 4, 2, 2];
    expected.forEach((pts, i) => expect(placementPoints(S, i + 1, true)).toBe(pts));
  });

  it("returns 0 for invalid positions", () => {
    expect(placementPoints(S, 0, false)).toBe(0);
    expect(placementPoints(S, -1, true)).toBe(0);
    expect(placementPoints(S, NaN, false)).toBe(0);
  });
});

describe("tieSplit (calculator)", () => {
  it("2-way tie at 1st = (30+23)/2 = 26.5", () => {
    expect(tieSplit(S, [1, 2], false)).toBe(26.5);
  });
  it("3-way tie at 2nd = (23+18+14)/3 = 18.333333", () => {
    expect(tieSplit(S, [2, 3, 4], false)).toBeCloseTo(55 / 3, 6);
    expect(tieSplit(S, [2, 3, 4], false)).toBe(18.333333);
  });
  it("finale tie at 1st = (60+46)/2 = 53", () => {
    expect(tieSplit(S, [1, 2], true)).toBe(53);
  });
  it("15/16 boundary = (2+1)/2 = 1.5", () => {
    expect(tieSplit(S, [15, 16], false)).toBe(1.5);
    expect(tieSplit(S, [15, 16], true)).toBe(3);
  });
  it("single position and empty list", () => {
    expect(tieSplit(S, [4], false)).toBe(14);
    expect(tieSplit(S, [], false)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe("computeChallenge — placement", () => {
  it("ranks 20 distinct players by total with the table points", () => {
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1 }), ladder(20));
    const expected = [30, 23, 18, 14, 11, 9, 7, 5, 4, 3, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1];
    for (let i = 0; i < 20; i++) {
      const r = res(sum, i + 1);
      expect(r.rank).toBe(i + 1);
      expect(r.tied).toBe(false);
      expect(r.placementPoints).toBe(expected[i]);
    }
    expect(sum.participants).toBe(20);
  });

  it("2-way tie at 1st → 26.5 each, next is 3rd with 18", () => {
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1 }), [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [3000] },
      { playerId: 3, scores: [2000] },
    ]);
    expect(res(sum, 1)).toMatchObject({ rank: 1, tied: true, placementPoints: 26.5 });
    expect(res(sum, 2)).toMatchObject({ rank: 1, tied: true, placementPoints: 26.5 });
    expect(res(sum, 3)).toMatchObject({ rank: 3, tied: false, placementPoints: 18 });
  });

  it("3-way tie at 2nd → 18.333333 each, next player is 5th with 11", () => {
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1 }), [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [2000] },
      { playerId: 3, scores: [2000] },
      { playerId: 4, scores: [2000] },
      { playerId: 5, scores: [1000] },
    ]);
    expect(res(sum, 1)).toMatchObject({ rank: 1, placementPoints: 30 });
    for (const id of [2, 3, 4]) {
      expect(res(sum, id)).toMatchObject({ rank: 2, tied: true, placementPoints: 18.333333 });
    }
    expect(res(sum, 5)).toMatchObject({ rank: 5, tied: false, placementPoints: 11 });
  });

  it("tie split in the finale: 2-way at 2nd = (46+36)/2 = 41", () => {
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1, isFinale: true }), [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [2000] },
      { playerId: 3, scores: [2000] },
    ]);
    expect(res(sum, 1).placementPoints).toBe(60);
    expect(res(sum, 2).placementPoints).toBe(41);
    expect(res(sum, 3).placementPoints).toBe(41);
  });

  it("tie at positions 15 and 16 → 1.5 each, 17th → 1", () => {
    const players = ladder(17);
    players[15] = { playerId: 16, scores: players[14].scores }; // 16 ties 15
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1 }), players);
    expect(res(sum, 14).placementPoints).toBe(2);
    expect(res(sum, 15)).toMatchObject({ rank: 15, tied: true, placementPoints: 1.5 });
    expect(res(sum, 16)).toMatchObject({ rank: 15, tied: true, placementPoints: 1.5 });
    expect(res(sum, 17)).toMatchObject({ rank: 17, placementPoints: 1 });
  });

  it("partial play is ranked on its total (missing rounds = 0)", () => {
    // P1 plays 5 rounds of 5000 = 25000; P2 plays 10 rounds of 2000 = 20000.
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: [5000, 5000, 5000, 5000, 5000, null, null, null, null, null] },
      { playerId: 2, scores: fill(2000) },
    ]);
    expect(res(sum, 1)).toMatchObject({ rawTotal: 25000, roundsPlayed: 5, rank: 1, dnf: false });
    expect(res(sum, 2)).toMatchObject({ rawTotal: 20000, roundsPlayed: 10, rank: 2 });
  });

  it("short score arrays are padded with unplayed rounds", () => {
    const sum = computeChallenge(S, ch(1, 1), [{ playerId: 1, scores: [4000, 4000] }]);
    const r = res(sum, 1);
    expect(r.scores).toHaveLength(10);
    expect(r.roundsPlayed).toBe(2);
    expect(r.rawTotal).toBe(8000);
  });

  it("DNF (all null) → not ranked, 0 points, no bonuses", () => {
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: fill(null) },
      { playerId: 2, scores: fill(1000) },
    ]);
    expect(res(sum, 1)).toMatchObject({
      dnf: true,
      rank: null,
      placementPoints: 0,
      bonus5k: 0,
      bonusSniper: 0,
      bonusConsistency: 0,
      bonusTotal: 0,
      leaguePoints: 0,
    });
    // P2 is alone → 1st, and the sole sniper winner.
    expect(res(sum, 2)).toMatchObject({ rank: 1, placementPoints: 30, bonusSniper: 1 });
    expect(sum.participants).toBe(1);
  });

  it("DQ → excluded from ranking and from round averages", () => {
    // Without X: r1 avg (1000+2000)/2 = 1500, r2 avg 3000 → sniper round 1, top = P2 (2000).
    // If X were included: r1 = 8000/3 ≈ 2667, r2 = 6000/3 = 2000 → would be round 2.
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 2 }), [
      { playerId: 1, scores: [1000, 3000] },
      { playerId: 2, scores: [2000, 3000] },
      { playerId: 9, scores: [5000, 0], dq: true },
    ]);
    expect(res(sum, 9)).toMatchObject({ dq: true, rank: null, leaguePoints: 0, bonus5k: 0 });
    expect(sum.roundAverages).toEqual([1500, 3000]);
    expect(sum.sniperRound).toBe(1);
    expect(sum.sniperWinnerIds).toEqual([2]);
    // P2 5000 > P1 4000; X (5000) does not take 1st.
    expect(res(sum, 2)).toMatchObject({ rank: 1, placementPoints: 30 });
    expect(res(sum, 1)).toMatchObject({ rank: 2, placementPoints: 23 });
    expect(sum.participants).toBe(2);
  });
});

// ---------------------------------------------------------------------------
describe("computeChallenge — bonuses", () => {
  it("5K: three 5000s → capped at +2", () => {
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: [5000, 5000, 5000, 0, 0, 0, 0, 0, 0, 0] },
    ]);
    expect(res(sum, 1).fiveKCount).toBe(3);
    expect(res(sum, 1).bonus5k).toBe(2);
  });

  it("5K: one 5000 → +1; 4999 does not count", () => {
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: [5000, 4999, 0, 0, 0, 0, 0, 0, 0, 0] },
    ]);
    expect(res(sum, 1)).toMatchObject({ fiveKCount: 1, bonus5k: 1 });
  });

  it("5K counts for partial players", () => {
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: [5000, null, 5000, null, null, null, null, null, null, null] },
    ]);
    expect(res(sum, 1)).toMatchObject({ roundsPlayed: 2, fiveKCount: 2, bonus5k: 2 });
  });

  it("sniper: lowest-average round chosen, highest score on it wins", () => {
    // r1 avg (4000+3000)/2 = 3500, r2 avg (1000+2000)/2 = 1500, r3 avg 2500 → round 2, P2 (2000).
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 3 }), [
      { playerId: 1, scores: [4000, 1000, 3000] },
      { playerId: 2, scores: [3000, 2000, 2000] },
    ]);
    expect(sum.roundAverages).toEqual([3500, 1500, 2500]);
    expect(sum.sniperRound).toBe(2);
    expect(sum.sniperWinnerIds).toEqual([2]);
    expect(sum.sniperTopScore).toBe(2000);
    expect(res(sum, 2).bonusSniper).toBe(1);
    expect(res(sum, 1).bonusSniper).toBe(0);
  });

  it("sniper: equal averages → earlier round", () => {
    // r1 avg 2500, r2 avg 2500 → round 1; top on r1 is P2 (3000).
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 2 }), [
      { playerId: 1, scores: [2000, 3000] },
      { playerId: 2, scores: [3000, 2000] },
    ]);
    expect(sum.sniperRound).toBe(1);
    expect(sum.sniperWinnerIds).toEqual([2]);
  });

  it("sniper: average only over players who played that round", () => {
    // r1 avg (1000+3000+2000)/3 = 2000; r2 avg over players who played (2500+2500)/2 = 2500
    // → round 1, P2 wins with 3000. (Counting P1's missing r2 as 0 would give 1667 → round 2.)
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 2 }), [
      { playerId: 1, scores: [1000, null] },
      { playerId: 2, scores: [3000, 2500] },
      { playerId: 3, scores: [2000, 2500] },
    ]);
    expect(sum.roundAverages).toEqual([2000, 2500]);
    expect(sum.sniperRound).toBe(1);
    expect(sum.sniperWinnerIds).toEqual([2]);
  });

  it("sniper: a partial player can win the sniper round", () => {
    // r1 avg 3000 (all three), r2 avg (1000+1500)/2 = 1250 → round 2; P3 never played r2.
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 2 }), [
      { playerId: 1, scores: [3000, 1000] },
      { playerId: 2, scores: [3000, 1500] },
      { playerId: 3, scores: [3000, null] },
    ]);
    expect(sum.sniperRound).toBe(2);
    expect(sum.sniperWinnerIds).toEqual([2]);
  });

  it("sniper: 2-way tie on top score → 0.5 each", () => {
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1 }), [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [3000] },
      { playerId: 3, scores: [1000] },
    ]);
    expect([...sum.sniperWinnerIds].sort()).toEqual([1, 2]);
    expect(res(sum, 1).bonusSniper).toBe(0.5);
    expect(res(sum, 2).bonusSniper).toBe(0.5);
    expect(res(sum, 3).bonusSniper).toBe(0);
  });

  it("sniper: 3-way tie on top score → 0.333333 each", () => {
    const sum = computeChallenge(S, ch(1, 1, { roundsCount: 1 }), [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [3000] },
      { playerId: 3, scores: [3000] },
    ]);
    for (const id of [1, 2, 3]) expect(res(sum, id).bonusSniper).toBe(0.333333);
  });

  it("sniper: only DNF players → no sniper round, nobody gets it", () => {
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: fill(null) },
      { playerId: 2, scores: fill(null) },
    ]);
    expect(sum.sniperRound).toBeNull();
    expect(sum.sniperWinnerIds).toEqual([]);
    expect(sum.sniperTopScore).toBeNull();
    expect(sum.roundAverages).toEqual(fill(null));
    expect(sum.participants).toBe(0);
    for (const r of sum.results) expect(r.leaguePoints).toBe(0);
  });

  it("consistency: all rounds ≥ 3500 → +1; exactly 3500 passes", () => {
    const sum = computeChallenge(S, ch(1, 1), [{ playerId: 1, scores: fill(3500) }]);
    expect(res(sum, 1).bonusConsistency).toBe(1);
  });

  it("consistency fails on a single 3499", () => {
    const scores = fill(4000);
    scores[7] = 3499;
    const sum = computeChallenge(S, ch(1, 1), [{ playerId: 1, scores }]);
    expect(res(sum, 1).bonusConsistency).toBe(0);
  });

  it("consistency fails on a missed round", () => {
    const scores = fill(5000);
    scores[9] = null;
    const sum = computeChallenge(S, ch(1, 1), [{ playerId: 1, scores }]);
    expect(res(sum, 1).bonusConsistency).toBe(0);
  });

  it("leaguePoints = placement + 5K + sniper + consistency", () => {
    // P1: 30 (1st) + 2 (two 5Ks) + 1 (sniper r3, 4000 vs 3600) + 1 (consistency) = 34.
    // P2: 23 (2nd) + 0 + 0 + 1 (consistency, all ≥ 3500) = 24.
    // Averages: r1 = r2 = 4800, r3 (4000+3600)/2 = 3800, r4.. = 4000 → round 3.
    const p1 = [5000, 5000, 4000, ...fill(4000, 7)];
    const p2 = [4600, 4600, 3600, ...fill(4000, 7)];
    const sum = computeChallenge(S, ch(1, 1), [
      { playerId: 1, scores: p1 },
      { playerId: 2, scores: p2 },
    ]);
    expect(sum.sniperRound).toBe(3);
    expect(res(sum, 1)).toMatchObject({
      placementPoints: 30,
      bonus5k: 2,
      bonusSniper: 1,
      bonusConsistency: 1,
      bonusTotal: 4,
      leaguePoints: 34,
    });
    expect(res(sum, 2)).toMatchObject({ placementPoints: 23, bonusTotal: 1, leaguePoints: 24 });
  });

  it("finale doubles placement only, not bonuses", () => {
    // Same data as above but finale: P1 = 60 + 4 = 64, P2 = 46 + 1 = 47.
    const p1 = [5000, 5000, 4000, ...fill(4000, 7)];
    const p2 = [4600, 4600, 3600, ...fill(4000, 7)];
    const sum = computeChallenge(S, ch(1, 1, { isFinale: true }), [
      { playerId: 1, scores: p1 },
      { playerId: 2, scores: p2 },
    ]);
    expect(res(sum, 1)).toMatchObject({ placementPoints: 60, bonusTotal: 4, leaguePoints: 64 });
    expect(res(sum, 2)).toMatchObject({ placementPoints: 46, bonusTotal: 1, leaguePoints: 47 });
  });

  it("disabled bonuses award nothing", () => {
    const off: LeagueSettings = {
      ...S,
      bonuses: {
        fiveK: { ...S.bonuses.fiveK, enabled: false },
        sniper: { ...S.bonuses.sniper, enabled: false },
        consistency: { ...S.bonuses.consistency, enabled: false },
      },
    };
    const sum = computeChallenge(off, ch(1, 1), [{ playerId: 1, scores: fill(5000) }]);
    expect(res(sum, 1)).toMatchObject({ placementPoints: 30, bonusTotal: 0, leaguePoints: 30 });
  });
});

// ---------------------------------------------------------------------------
// Hand-built summaries for standings tests: each row = [playerId, leaguePoints, rawTotal, rank].
type Row = [number, number, number, number | null];
function mkSummary(challengeId: number, rows: Row[]): ChallengeSummary {
  return {
    challengeId,
    roundAverages: [],
    sniperRound: null,
    sniperWinnerIds: [],
    sniperTopScore: null,
    participants: rows.filter((r) => r[3] !== null).length,
    results: rows.map(([playerId, pts, raw, rank]) => ({
      challengeId,
      playerId,
      scores: [],
      rawTotal: raw,
      roundsPlayed: rank === null ? 0 : 10,
      dnf: rank === null,
      dq: false,
      rank,
      tied: false,
      placementPoints: pts,
      fiveKCount: 0,
      bonus5k: 0,
      bonusSniper: 0,
      bonusConsistency: 0,
      bonusTotal: 0,
      leaguePoints: pts,
    })),
  };
}

describe("effectiveDropCount", () => {
  it("drops nothing until more than dropLowest challenges have closed", () => {
    expect(effectiveDropCount(S, 0)).toBe(0);
    expect(effectiveDropCount(S, 1)).toBe(0);
    expect(effectiveDropCount(S, 2)).toBe(0);
    expect(effectiveDropCount(S, 3)).toBe(2);
    expect(effectiveDropCount(S, 14)).toBe(2);
  });
});

describe("computeStandings — drops", () => {
  it("with 2 closed challenges nothing is dropped, even DNFs", () => {
    const chs = [ch(1, 1), ch(2, 2)];
    const sums = [mkSummary(1, [[1, 30, 40000, 1]]), mkSummary(2, [[1, 0, 0, null]])];
    const rows = computeStandings(S, chs, sums, [1]);
    expect(st(rows, 1)).toMatchObject({ totalPoints: 30, droppedChallengeIds: [], droppedPoints: 0 });
  });

  it("from the 3rd closed challenge, the 2 lowest are dropped (2 DNFs first)", () => {
    // P1: C1 DNF (no row at all), C2 30, C3 DNF, C4 18 → drop C1, C3 → 48.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3), ch(4, 4)];
    const sums = [
      mkSummary(1, [[2, 30, 40000, 1]]),
      mkSummary(2, [[1, 30, 40000, 1]]),
      mkSummary(3, [[1, 0, 0, null]]),
      mkSummary(4, [[1, 18, 30000, 3]]),
    ];
    const rows = computeStandings(S, chs, sums, [1, 2]);
    const p1 = st(rows, 1);
    expect(p1.droppedChallengeIds.sort()).toEqual([1, 3]);
    expect(p1.totalPoints).toBe(48);
    expect(p1.totalBeforeDrops).toBe(48);
    expect(p1.droppedPoints).toBe(0);
    expect(p1.dnfs).toBe(2);
    expect(p1.played).toBe(2);
    expect(p1.lines.map((l) => l.dropped)).toEqual([true, false, true, false]);
  });

  it("drop tie-break: equal points → lower raw dropped first", () => {
    // C1 11 pts raw 30000, C2 11 pts raw 20000, C3 11 pts raw 25000, C4 30.
    // Drop C2 (20000) then C3 (25000) → counted C1 + C4 = 41, rawCounted 30000 + 40000.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3), ch(4, 4)];
    const sums = [
      mkSummary(1, [[1, 11, 30000, 5]]),
      mkSummary(2, [[1, 11, 20000, 5]]),
      mkSummary(3, [[1, 11, 25000, 5]]),
      mkSummary(4, [[1, 30, 40000, 1]]),
    ];
    const p1 = st(computeStandings(S, chs, sums, [1]), 1);
    expect(p1.droppedChallengeIds.sort()).toEqual([2, 3]);
    expect(p1.totalPoints).toBe(41);
    expect(p1.rawCounted).toBe(70000);
    expect(p1.rawAll).toBe(115000);
  });

  it("drop tie-break: equal points and raw → earlier challenge dropped first", () => {
    // C1, C2, C3 all 11 pts / 20000 raw; C4 30. Drop C1 and C2.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3), ch(4, 4)];
    const sums = [1, 2, 3].map((id) => mkSummary(id, [[1, 11, 20000, 5]]));
    sums.push(mkSummary(4, [[1, 30, 40000, 1]]));
    const p1 = st(computeStandings(S, chs, sums, [1]), 1);
    expect(p1.droppedChallengeIds.sort()).toEqual([1, 2]);
    expect(p1.totalPoints).toBe(41);
  });

  it("earlier is by challenge index, not id or input order", () => {
    // ids are reversed relative to index; the challenge with index 1 (id 30) must go first.
    const chs = [ch(10, 3), ch(20, 2), ch(30, 1), ch(40, 4)];
    const sums = [10, 20, 30].map((id) => mkSummary(id, [[1, 11, 20000, 5]]));
    sums.push(mkSummary(40, [[1, 30, 40000, 1]]));
    const p1 = st(computeStandings(S, chs, sums, [1]), 1);
    expect(p1.droppedChallengeIds.sort()).toEqual([20, 30]);
  });

  it("finaleDroppable=false never drops the finale", () => {
    // C1 30, C2 23, C3 18, finale C4 DNF (0). Droppable: drop C4 (0), C3 (18) → 53.
    // Not droppable: drop C3 (18), C2 (23) → 30 + 0 = 30.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3), ch(4, 4, { isFinale: true })];
    const sums = [
      mkSummary(1, [[1, 30, 40000, 1]]),
      mkSummary(2, [[1, 23, 35000, 2]]),
      mkSummary(3, [[1, 18, 30000, 3]]),
      mkSummary(4, [[2, 60, 40000, 1]]),
    ];
    const a = st(computeStandings(S, chs, sums, [1, 2]), 1);
    expect(a.droppedChallengeIds.sort()).toEqual([3, 4]);
    expect(a.totalPoints).toBe(53);
    const b = st(computeStandings({ ...S, finaleDroppable: false }, chs, sums, [1, 2]), 1);
    expect(b.droppedChallengeIds.sort()).toEqual([2, 3]);
    expect(b.totalPoints).toBe(30);
    expect(b.finaleRank).toBeNull();
    expect(b.finalePoints).toBe(0);
  });

  it("open (not closed) challenges are ignored, including for the drop count", () => {
    // 2 closed + 1 open: still only 2 closed → no drops, open points ignored.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3, { closed: false })];
    const sums = [
      mkSummary(1, [[1, 30, 40000, 1]]),
      mkSummary(2, [[1, 0, 0, null]]),
      mkSummary(3, [[1, 30, 50000, 1]]),
    ];
    const p1 = st(computeStandings(S, chs, sums, [1]), 1);
    expect(p1.totalPoints).toBe(30);
    expect(p1.droppedChallengeIds).toEqual([]);
    expect(p1.lines).toHaveLength(2);
    expect(p1.wins).toBe(1);
    expect(p1.closedChallenges).toBe(2);
  });
});

describe("computeStandings — ranking", () => {
  it("roster players who never played appear with 0", () => {
    const chs = [ch(1, 1)];
    const rows = computeStandings(S, chs, [mkSummary(1, [[1, 30, 40000, 1]])], [1, 7]);
    expect(st(rows, 7)).toMatchObject({
      rank: 2,
      totalPoints: 0,
      rawCounted: 0,
      wins: 0,
      played: 0,
      dnfs: 1,
    });
    expect(st(rows, 7).lines[0].result).toBeNull();
  });

  it("TB1: equal totals → higher raw across COUNTED challenges wins (dropped raw ignored)", () => {
    // 3 closed → 2 dropped, 1 counted.
    // P1: counted 20 pts raw 30000; dropped 5/1000, 5/1000. rawAll 32000.
    // P2: counted 20 pts raw 20000; dropped 5/40000, 5/40000. rawAll 100000.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3)];
    const sums = [
      mkSummary(1, [
        [1, 20, 30000, 2],
        [2, 20, 20000, 2],
      ]),
      mkSummary(2, [
        [1, 5, 1000, 6],
        [2, 5, 40000, 6],
      ]),
      mkSummary(3, [
        [1, 5, 1000, 6],
        [2, 5, 40000, 6],
      ]),
    ];
    const rows = computeStandings(S, chs, sums, [1, 2]);
    expect(rows.map((r) => r.playerId)).toEqual([1, 2]);
    expect(st(rows, 1)).toMatchObject({ rank: 1, tied: false, totalPoints: 20, rawCounted: 30000 });
    expect(st(rows, 2)).toMatchObject({ rank: 2, tied: false, totalPoints: 20, rawCounted: 20000 });
    expect(st(rows, 2).rawAll).toBe(100000);
  });

  it("TB2: equal totals and counted raw → more wins (across all challenges)", () => {
    // dropLowest 0. Both players: 25 + 20 = 45 points, 35000 + 30000 = 65000 raw.
    // P2 has the only rank-1 finish → P2 ahead despite the higher id.
    const s0 = { ...S, dropLowest: 0 };
    const chs = [ch(1, 1), ch(2, 2)];
    const sums = [
      mkSummary(1, [
        [1, 25, 35000, 1],
        [2, 25, 35000, 2],
      ]),
      mkSummary(2, [
        [1, 20, 30000, 3],
        [2, 20, 30000, 3],
      ]),
    ];
    sums[0].results[0].rank = 2;
    sums[0].results[1].rank = 1;
    const rows = computeStandings(s0, chs, sums, [1, 2]);
    expect(rows.map((r) => r.playerId)).toEqual([2, 1]);
    expect(st(rows, 2)).toMatchObject({ rank: 1, wins: 1, tied: false });
    expect(st(rows, 1)).toMatchObject({ rank: 2, wins: 0, tied: false });
  });

  it("wins count across all challenges, including dropped ones", () => {
    // P1: C1 win but low points (dropped), C2/C3 lower. wins = 1 even though dropped.
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3)];
    const sums = [
      mkSummary(1, [[1, 1, 100, 1]]),
      mkSummary(2, [[1, 30, 40000, 2]]),
      mkSummary(3, [[1, 2, 200, 2]]),
    ];
    const p1 = st(computeStandings(S, chs, sums, [1]), 1);
    expect(p1.droppedChallengeIds.sort()).toEqual([1, 3]);
    expect(p1.wins).toBe(1);
  });

  it("full tie → shared rank, next rank skips (1, T-2, T-2, 4)", () => {
    const s0 = { ...S, dropLowest: 0 };
    const sums = [
      mkSummary(1, [
        [1, 30, 45000, 1],
        [2, 20, 30000, 2],
        [3, 20, 30000, 2],
        [4, 10, 10000, 4],
      ]),
    ];
    const rows = computeStandings(s0, [ch(1, 1)], sums, [1, 2, 3, 4]);
    expect(st(rows, 1)).toMatchObject({ rank: 1, tied: false });
    expect(st(rows, 2)).toMatchObject({ rank: 2, tied: true });
    expect(st(rows, 3)).toMatchObject({ rank: 2, tied: true });
    expect(st(rows, 4)).toMatchObject({ rank: 4, tied: false });
  });

  it("shared 1st in a challenge counts as a win for both (real engine output)", () => {
    const c = ch(1, 1, { roundsCount: 1 });
    const sum = computeChallenge(S, c, [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [3000] },
      { playerId: 3, scores: [1000] },
    ]);
    const rows = computeStandings(S, [c], [sum], [1, 2, 3]);
    expect(st(rows, 1).wins).toBe(1);
    expect(st(rows, 2).wins).toBe(1);
    expect(st(rows, 3).wins).toBe(0);
    // 26.5 + 0.5 sniper each, fully tied → shared rank 1. P3: 18 → rank 3.
    expect(st(rows, 1)).toMatchObject({ rank: 1, tied: true, totalPoints: 27 });
    expect(st(rows, 2)).toMatchObject({ rank: 1, tied: true, totalPoints: 27 });
    expect(st(rows, 3)).toMatchObject({ rank: 3, totalPoints: 18 });
  });

  it("fractional points sum without float noise", () => {
    // 3 × 18.333333 + 0.333333 × 3 with no drops.
    const s0 = { ...S, dropLowest: 0 };
    const chs = [ch(1, 1), ch(2, 2), ch(3, 3)];
    const sums = [1, 2, 3].map((id) => mkSummary(id, [[1, 18.333333 + 0.333333, 30000, 2]]));
    const p1 = st(computeStandings(s0, chs, sums, [1]), 1);
    expect(p1.totalPoints).toBe(round6(3 * 18.666666));
  });
});

// ---------------------------------------------------------------------------
describe("settings changes", () => {
  it("recompute with new settings; DEFAULT_SETTINGS untouched", () => {
    const snapshot = JSON.stringify(DEFAULT_SETTINGS);
    const custom: LeagueSettings = {
      ...S,
      finaleMultiplier: 3,
      placementTable: [10, 5],
      participationPoints: 0.5,
      dropLowest: 1,
      consistencyThreshold: 1000,
    };
    const c = ch(1, 1, { roundsCount: 1, isFinale: true });
    const players = [
      { playerId: 1, scores: [3000] },
      { playerId: 2, scores: [2000] },
      { playerId: 3, scores: [1000] },
    ];
    const a = computeChallenge(S, c, players);
    const b = computeChallenge(custom, c, players);
    // Default finale: 60 / 46 / 36. Custom ×3: 30 / 15 / 1.5.
    expect(a.results.map((r) => r.placementPoints)).toEqual([60, 46, 36]);
    expect(b.results.map((r) => r.placementPoints)).toEqual([30, 15, 1.5]);
    // Consistency (1 round): threshold 1000 → all pass; default 3500 → none pass.
    expect(a.results.map((r) => r.bonusConsistency)).toEqual([0, 0, 0]);
    expect(b.results.map((r) => r.bonusConsistency)).toEqual([1, 1, 1]);
    expect(effectiveDropCount(custom, 2)).toBe(1);
    expect(JSON.stringify(DEFAULT_SETTINGS)).toBe(snapshot);
    // Recomputing with defaults again gives the original answer (no shared state).
    expect(computeChallenge(S, c, players).results.map((r) => r.leaguePoints)).toEqual(
      a.results.map((r) => r.leaguePoints),
    );
  });
});

// ---------------------------------------------------------------------------
describe("fmtPts", () => {
  it("formats with up to 2 decimals, trimming zeros", () => {
    expect(fmtPts(26.5)).toBe("26.5");
    expect(fmtPts(18.333333)).toBe("18.33");
    expect(fmtPts(18.333)).toBe("18.33");
    expect(fmtPts(30)).toBe("30");
    expect(fmtPts(0.5)).toBe("0.5");
    expect(fmtPts(0.333333)).toBe("0.33");
    expect(fmtPts(0)).toBe("0");
    expect(fmtPts(1.05)).toBe("1.05");
    expect(fmtPts(41.999999)).toBe("42");
    expect(fmtPts(null)).toBe("–");
    expect(fmtPts(undefined)).toBe("–");
  });
});

// ---------------------------------------------------------------------------
/**
 * End-to-end season: 6 players (A=1 … F=6), 4 closed challenges, C4 is the finale,
 * plus one open challenge (C5) that must be ignored.
 *
 * C1 (id 11):
 *   A 4000×10 = 40000 (consistent)      B 4000×10 = 40000 (consistent)
 *   C 5000,5000,5000 + 2000×7 = 29000 (three 5Ks → +2)
 *   D 4500×5 then 5 unplayed = 22500 (partial)
 *   E no row at all (DNF)               F 3000×10 = 30000
 *   Ranking: A,B T1 → (30+23)/2 = 26.5; F 3rd 18; C 4th 14; D 5th 11.
 *   Round avgs (played only): r1-3 (4000+4000+5000+4500+3000)/5 = 4100;
 *     r4-5 (4000+4000+2000+4500+3000)/5 = 3500; r6-10 (4000+4000+2000+3000)/4 = 3250.
 *   Sniper round 6 (earliest of the equal r6–r10); top 4000 by A and B → 0.5 each.
 *   Points: A 26.5+0.5+1 = 28, B 28, C 14+2 = 16, D 11, E 0, F 18.
 *
 * C2 (id 12):
 *   A 3000×10 = 30000   B 2500×10 = 25000   C 4000×10 = 40000 (consistent)
 *   D 3500×10 = 35000 (consistent, exactly 3500)   E 2100×10 = 21000   F all null (DNF)
 *   Ranking: C 30, D 23, A 18, B 14, E 11.
 *   All round averages equal (15100/5 = 3020) → round 1; top C (4000) → +1.
 *   Points: C 30+1+1 = 32, D 23+1 = 24, A 18, B 14, E 11, F 0.
 *
 * C3 (id 13):
 *   A 5000,5000 + 4375×8 = 45000 (two 5Ks, consistent)
 *   B, C, D 3000×10 = 30000   E 2000×10 = 20000   F 1000×10 = 10000
 *   Ranking: A 30; B,C,D T2 → (23+18+14)/3 = 18.333333; E 5th 11; F 6th 9.
 *   Avgs: r1-2 (10000+9000+2000+1000)/6 = 2833.3; r3-10 (4375+9000+3000)/6 = 2729.2 → round 3,
 *     top A 4375 → +1.
 *   Points: A 30+2+1+1 = 34, B/C/D 18.333333, E 11, F 9.
 *
 * C4 (id 14, FINALE):
 *   A 3800×10 = 38000 (consistent)
 *   B 3499 + 4000×9 = 39499 (3499 → no consistency)
 *   C 5000,5000 + 3500×8 = 38000 (two 5Ks, consistent)
 *   D 4000×9 + unplayed r10 = 36000 (partial)   E 1000×10 = 10000   F all null
 *   Ranking: B 60; A,C T2 → (46+36)/2 = 41; D 4th 28; E 5th 22.
 *   Avgs: r1 (3499+3800+5000+4000+1000)/5 = 3459.8; r2 (4000+3800+5000+4000+1000)/5 = 3560;
 *     r3-9 (4000+3800+3500+4000+1000)/5 = 3260; r10 (4000+3800+3500+1000)/4 = 3075 → round 10,
 *     top B 4000 → +1.
 *   Points (bonuses not doubled): B 60+1 = 61, A 41+1 = 42, C 41+2+1 = 44, D 28, E 22, F 0.
 *
 * Drops (2 lowest; ties → lower raw, then earlier):
 *   A: 28/40000, 18/30000, 34/45000, 42/38000 → drop C2, C1 → 76, raw 83000, wins 2 (C1 shared, C3)
 *   B: 28/40000, 14/25000, 18.333333/30000, 61/39499 → drop C2, C3 → 89, raw 79499, wins 2 (C1, C4)
 *   C: 16/29000, 32/40000, 18.333333/30000, 44/38000 → drop C1, C3 → 76, raw 78000, wins 1
 *   D: 11/22500, 24/35000, 18.333333/30000, 28/36000 → drop C1, C3 → 52, raw 71000, wins 0
 *   E: 0/0 (DNF), 11/21000, 11/20000, 22/10000 → drop C1, then C3 (11, lower raw) → 33, raw 31000
 *   F: 18/30000, 0 (DNF), 9/10000, 0 (DNF) → drop C2, C4 (both 0/0 → earlier first; 2 picks) → 27,
 *      raw 40000
 * Standings: B 89 (1); A 76 vs C 76 → TB1 raw 83000 > 78000 → A 2, C 3; D 52 (4); E 33 (5); F 27 (6).
 *
 * With finaleDroppable=false, F cannot drop C4: drops C2 (0) and C3 (9) → 18 + 0 = 18.
 * Ranking then still F last (6). B can't drop C4 either but never did.
 */
describe("end-to-end season scenario", () => {
  const A = 1,
    B = 2,
    C = 3,
    D = 4,
    E = 5,
    F = 6;
  const roster = [A, B, C, D, E, F];
  const challenges = [
    ch(11, 1),
    ch(12, 2),
    ch(13, 3),
    ch(14, 4, { isFinale: true }),
    ch(15, 5, { closed: false }),
  ];

  const c1 = computeChallenge(S, challenges[0], [
    { playerId: A, scores: fill(4000) },
    { playerId: B, scores: fill(4000) },
    { playerId: C, scores: [5000, 5000, 5000, ...fill(2000, 7)] },
    { playerId: D, scores: [...fill(4500, 5), ...fill(null, 5)] },
    { playerId: F, scores: fill(3000) },
  ]);
  const c2 = computeChallenge(S, challenges[1], [
    { playerId: A, scores: fill(3000) },
    { playerId: B, scores: fill(2500) },
    { playerId: C, scores: fill(4000) },
    { playerId: D, scores: fill(3500) },
    { playerId: E, scores: fill(2100) },
    { playerId: F, scores: fill(null) },
  ]);
  const c3 = computeChallenge(S, challenges[2], [
    { playerId: A, scores: [5000, 5000, ...fill(4375, 8)] },
    { playerId: B, scores: fill(3000) },
    { playerId: C, scores: fill(3000) },
    { playerId: D, scores: fill(3000) },
    { playerId: E, scores: fill(2000) },
    { playerId: F, scores: fill(1000) },
  ]);
  const c4 = computeChallenge(S, challenges[3], [
    { playerId: A, scores: fill(3800) },
    { playerId: B, scores: [3499, ...fill(4000, 9)] },
    { playerId: C, scores: [5000, 5000, ...fill(3500, 8)] },
    { playerId: D, scores: [...fill(4000, 9), null] },
    { playerId: E, scores: fill(1000) },
    { playerId: F, scores: fill(null) },
  ]);
  // Open challenge: F posts a huge score; must not count.
  const c5 = computeChallenge(S, challenges[4], [{ playerId: F, scores: fill(5000) }]);
  const sums = [c1, c2, c3, c4, c5];

  const pts = (sum: ChallengeSummary) =>
    Object.fromEntries(sum.results.map((r) => [r.playerId, r.leaguePoints]));

  it("C1: tie at 1st, partial player, three 5Ks, sniper tie, consistency", () => {
    expect(c1.roundAverages).toEqual([4100, 4100, 4100, 3500, 3500, 3250, 3250, 3250, 3250, 3250]);
    expect(c1.sniperRound).toBe(6);
    expect([...c1.sniperWinnerIds].sort()).toEqual([A, B]);
    expect(res(c1, A)).toMatchObject({ rank: 1, tied: true, placementPoints: 26.5, bonusSniper: 0.5, bonusConsistency: 1 });
    expect(res(c1, C)).toMatchObject({ rank: 4, fiveKCount: 3, bonus5k: 2 });
    expect(res(c1, D)).toMatchObject({ rank: 5, rawTotal: 22500, roundsPlayed: 5, bonusConsistency: 0 });
    expect(pts(c1)).toEqual({ [A]: 28, [B]: 28, [C]: 16, [D]: 11, [F]: 18 });
    expect(c1.participants).toBe(5);
  });

  it("C2: exact-3500 consistency, equal averages → round 1", () => {
    expect(c2.sniperRound).toBe(1);
    expect(c2.sniperWinnerIds).toEqual([C]);
    expect(res(c2, D).bonusConsistency).toBe(1);
    expect(res(c2, F)).toMatchObject({ dnf: true, rank: null });
    expect(pts(c2)).toEqual({ [A]: 18, [B]: 14, [C]: 32, [D]: 24, [E]: 11, [F]: 0 });
  });

  it("C3: 3-way tie for 2nd, next is 5th", () => {
    expect(c3.sniperRound).toBe(3);
    expect(c3.sniperWinnerIds).toEqual([A]);
    for (const id of [B, C, D]) expect(res(c3, id)).toMatchObject({ rank: 2, placementPoints: 18.333333 });
    expect(res(c3, E).rank).toBe(5);
    expect(res(c3, F).rank).toBe(6);
    expect(pts(c3)).toEqual({ [A]: 34, [B]: 18.333333, [C]: 18.333333, [D]: 18.333333, [E]: 11, [F]: 9 });
  });

  it("C4 finale: tie split doubled, bonuses not doubled, 3499 fails consistency", () => {
    expect(c4.sniperRound).toBe(10);
    expect(c4.sniperWinnerIds).toEqual([B]);
    expect(res(c4, B)).toMatchObject({ rank: 1, placementPoints: 60, bonusConsistency: 0 });
    expect(res(c4, A)).toMatchObject({ rank: 2, tied: true, placementPoints: 41 });
    expect(res(c4, C)).toMatchObject({ rank: 2, tied: true, placementPoints: 41, bonus5k: 2, bonusConsistency: 1 });
    expect(res(c4, D)).toMatchObject({ rank: 4, placementPoints: 28, bonusConsistency: 0 });
    expect(pts(c4)).toEqual({ [A]: 42, [B]: 61, [C]: 44, [D]: 28, [E]: 22, [F]: 0 });
  });

  it("final standings with drops and tiebreakers", () => {
    const rows = computeStandings(S, challenges, sums, roster);
    expect(rows.map((r) => r.playerId)).toEqual([B, A, C, D, E, F]);

    const expect_ = (
      id: number,
      rank: number,
      total: number,
      raw: number,
      wins: number,
      dropped: number[],
    ) => {
      const r = st(rows, id);
      expect(r.rank).toBe(rank);
      expect(r.tied).toBe(false);
      expect(r.totalPoints).toBeCloseTo(total, 6);
      expect(r.rawCounted).toBe(raw);
      expect(r.wins).toBe(wins);
      expect([...r.droppedChallengeIds].sort()).toEqual(dropped);
      expect(r.closedChallenges).toBe(4);
    };
    expect_(B, 1, 89, 79499, 2, [12, 13]);
    expect_(A, 2, 76, 83000, 2, [11, 12]);
    expect_(C, 3, 76, 78000, 1, [11, 13]);
    expect_(D, 4, 52, 71000, 0, [11, 13]);
    expect_(E, 5, 33, 31000, 0, [11, 13]);
    expect_(F, 6, 27, 40000, 0, [12, 14]);

    // Extra stat checks (hand-computed).
    expect(st(rows, B).totalBeforeDrops).toBeCloseTo(28 + 14 + 18.333333 + 61, 6);
    expect(st(rows, B).droppedPoints).toBeCloseTo(14 + 18.333333, 6);
    expect(st(rows, E)).toMatchObject({ played: 3, dnfs: 1, finaleRank: 5, finalePoints: 22 });
    expect(st(rows, F)).toMatchObject({ played: 2, dnfs: 2, finaleRank: null, finalePoints: 0 });
    expect(st(rows, A)).toMatchObject({ podiums: 4, bestFinish: 1, fiveKRounds: 2, bonusConsistency: 3 });
    expect(st(rows, A).bonusSniper).toBeCloseTo(1.5, 6);
    expect(st(rows, C)).toMatchObject({ fiveKRounds: 5, bonus5k: 4, bonusSniper: 1, bonusConsistency: 2 });
    // F: open C5 is ignored entirely.
    expect(st(rows, F).lines.map((l) => l.challengeId)).toEqual([11, 12, 13, 14]);
  });

  it("finaleDroppable=false keeps the finale counted", () => {
    const rows = computeStandings({ ...S, finaleDroppable: false }, challenges, sums, roster);
    expect(rows.map((r) => r.playerId)).toEqual([B, A, C, D, E, F]);
    const f = st(rows, F);
    expect([...f.droppedChallengeIds].sort()).toEqual([12, 13]);
    expect(f.totalPoints).toBe(18);
    expect(f.rawCounted).toBe(30000);
    // Nobody else had the finale among their two lowest, so their totals are unchanged.
    expect(st(rows, B).totalPoints).toBe(89);
    expect(st(rows, E).totalPoints).toBe(33);
  });
});
