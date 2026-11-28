/** Derived data for detail pages. Pure functions over SeasonData (no IO). */
import type { Player } from "@prisma/client";
import { computeStandings, type ChallengeInput, type ChallengeResult } from "@/lib/scoring/engine";
import type { SeasonData } from "@/lib/league";

const toInput = (c: SeasonData["challenges"][number], closed: boolean): ChallengeInput => ({
  id: c.id,
  index: c.index,
  isFinale: c.isFinale,
  roundsCount: c.roundsCount,
  closed,
});

/** The player's rank and points after each closed challenge (challenges closed progressively). */
export function rankProgression(data: SeasonData, playerId: number) {
  const closed = data.challenges.filter((c) => c.closed);
  const summaries = [...data.summaries.values()];
  const out: { label: string; title: string; rank: number; points: number; field: number }[] = [];
  for (let k = 1; k <= closed.length; k++) {
    const upTo = new Set(closed.slice(0, k).map((c) => c.id));
    const st = computeStandings(
      data.settings,
      data.challenges.map((c) => toInput(c, upTo.has(c.id))),
      summaries,
      data.rosterIds,
    );
    const me = st.find((s) => s.playerId === playerId);
    if (!me) continue;
    out.push({
      label: `#${closed[k - 1].index}`,
      title: closed[k - 1].title,
      rank: me.rank,
      points: me.totalPoints,
      field: st.length,
    });
  }
  return out;
}

/** Ranked (non-DNF, non-DQ) results for a challenge. */
export const rankedResults = (data: SeasonData, challengeId: number): ChallengeResult[] =>
  (data.summaries.get(challengeId)?.results ?? []).filter((r) => !r.dnf && !r.dq);

export function leagueAverageRaw(data: SeasonData, challengeId: number): number | null {
  const rs = rankedResults(data, challengeId);
  return rs.length ? rs.reduce((a, r) => a + r.rawTotal, 0) / rs.length : null;
}

// ---------------------------------------------------------------------------
// Hall of fame records
// ---------------------------------------------------------------------------

export interface RecordEntry {
  playerId: number;
  value: number;
  detail?: string;
  href?: string;
}

export interface HallOfFame {
  players: Map<number, Player>;
  champions: { seasonNumber: number; seasonName: string; playerId: number | null; points: number | null }[];
  titles: RecordEntry[];
  wins: RecordEntry[];
  podiums: RecordEntry[];
  bestRaw: RecordEntry[];
  fiveKs: RecordEntry[];
  sniper: RecordEntry[];
  consistency: RecordEntry[];
  podiumStreak: RecordEntry[];
  closedChallenges: number;
}

const top = (m: Map<number, number>, n = 5): RecordEntry[] =>
  [...m.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, n)
    .map(([playerId, value]) => ({ playerId, value }));

const add = (m: Map<number, number>, id: number, v: number) => m.set(id, (m.get(id) ?? 0) + v);

/**
 * The single credited champion of a season: the admin-set championId, else the first
 * rank-1 player in the standings. Used by every page so titles are counted the same way.
 */
export function seasonChampionId(d: Pick<SeasonData, "season" | "standings">): number | null {
  return d.season.championId ?? d.standings.find((s) => s.rank === 1)?.playerId ?? null;
}

/** `datas` must be ordered oldest season first. */
export function buildHallOfFame(datas: SeasonData[]): HallOfFame {
  const players = new Map<number, Player>();
  const champions: HallOfFame["champions"] = [];
  const titles = new Map<number, number>();
  const wins = new Map<number, number>();
  const podiums = new Map<number, number>();
  const fiveKs = new Map<number, number>();
  const sniper = new Map<number, number>();
  const consistency = new Map<number, number>();
  const raws: RecordEntry[] = [];
  const streakCur = new Map<number, { len: number; from: string }>();
  const streakBest = new Map<number, { len: number; detail: string }>();
  let closedChallenges = 0;

  for (const d of datas) {
    for (const [id, p] of d.players) players.set(id, p);
    const complete = d.season.status === "completed" || d.season.status === "archived";
    if (complete) {
      const championId = seasonChampionId(d);
      const champStanding = d.standings.find((s) => s.playerId === championId);
      champions.push({
        seasonNumber: d.season.number,
        seasonName: d.season.name,
        playerId: championId,
        points: champStanding?.totalPoints ?? null,
      });
      if (championId !== null) add(titles, championId, 1);
    }

    for (const c of d.challenges.filter((x) => x.closed)) {
      closedChallenges++;
      const results = rankedResults(d, c.id);
      const label = `S${d.season.number} #${c.index}`;
      const onPodium = new Set<number>();
      for (const r of results) {
        if (r.rank === 1) add(wins, r.playerId, 1);
        if ((r.rank ?? Infinity) <= 3) {
          add(podiums, r.playerId, 1);
          onPodium.add(r.playerId);
        }
        add(fiveKs, r.playerId, r.fiveKCount);
        add(sniper, r.playerId, r.bonusSniper);
        if (r.bonusConsistency > 0) add(consistency, r.playerId, 1);
        raws.push({
          playerId: r.playerId,
          value: r.rawTotal,
          detail: `${label} · ${c.title}`,
          href: `/challenges/${c.id}`,
        });
      }
      // Podium streaks across consecutive closed league challenges (all seasons).
      for (const id of new Set([...streakCur.keys(), ...onPodium])) {
        if (onPodium.has(id)) {
          const cur = streakCur.get(id);
          const next = { len: (cur?.len ?? 0) + 1, from: cur?.from ?? label };
          streakCur.set(id, next);
          const best = streakBest.get(id);
          if (!best || next.len > best.len) {
            streakBest.set(id, {
              len: next.len,
              detail: next.len > 1 ? `${next.from} – ${label}` : label,
            });
          }
        } else {
          streakCur.delete(id);
        }
      }
    }
  }

  const round = (m: Map<number, number>) => {
    for (const [k, v] of m) m.set(k, Math.round(v * 1e6) / 1e6);
    return m;
  };

  return {
    players,
    champions: champions.reverse(),
    titles: top(titles),
    wins: top(wins),
    podiums: top(podiums),
    bestRaw: raws.sort((a, b) => b.value - a.value || a.playerId - b.playerId).slice(0, 5),
    fiveKs: top(fiveKs),
    sniper: top(round(sniper)),
    consistency: top(consistency),
    podiumStreak: [...streakBest.entries()]
      .sort((a, b) => b[1].len - a[1].len || a[0] - b[0])
      .slice(0, 5)
      .map(([playerId, s]) => ({ playerId, value: s.len, detail: s.detail })),
    closedChallenges,
  };
}
