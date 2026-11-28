/**
 * Data layer: loads a season from the DB and runs the scoring engine.
 * Results are computed per request (a league is small), so there is no cache to invalidate.
 */
import "server-only";
import type { Challenge, Player, Season } from "@prisma/client";
import { prisma } from "./db";
import {
  computeChallenge,
  computeStandings,
  type ChallengeInput,
  type ChallengeSummary,
  type Standing,
} from "./scoring/engine";
import { parseSettings, type LeagueSettings } from "./scoring/settings";

export type ChallengeStatus = "scheduled" | "open" | "closed" | "finalized";

export function challengeStatus(c: Pick<Challenge, "releaseAt" | "deadlineAt" | "finalized">, now = new Date()): ChallengeStatus {
  if (c.finalized) return "finalized";
  if (now.getTime() > c.deadlineAt.getTime()) return "closed";
  if (now.getTime() >= c.releaseAt.getTime()) return "open";
  return "scheduled";
}

export const isClosedStatus = (s: ChallengeStatus) => s === "closed" || s === "finalized";

export async function getSeasons() {
  return prisma.season.findMany({ orderBy: { number: "desc" }, include: { champion: true } });
}

export async function getCurrentSeason(): Promise<Season | null> {
  return (
    (await prisma.season.findFirst({ where: { isCurrent: true } })) ??
    (await prisma.season.findFirst({ where: { status: { not: "draft" } }, orderBy: { number: "desc" } })) ??
    (await prisma.season.findFirst({ orderBy: { number: "desc" } }))
  );
}

/** Resolve `?season=` (number or slug). Falls back to the current season. */
export async function resolveSeason(param?: string | string[] | null): Promise<Season | null> {
  const p = Array.isArray(param) ? param[0] : param;
  if (p) {
    const n = Number(p);
    const s = Number.isInteger(n)
      ? await prisma.season.findUnique({ where: { number: n } })
      : await prisma.season.findUnique({ where: { slug: p } });
    if (s) return s;
  }
  return getCurrentSeason();
}

/** Seasons for public selectors: drafts are hidden unless marked current. */
export async function getPublicSeasons() {
  return prisma.season.findMany({
    where: { OR: [{ status: { not: "draft" } }, { isCurrent: true }] },
    orderBy: { number: "desc" },
    include: { champion: true },
  });
}

/** resolveSeason for public pages: a non-current draft season falls back to the current season. */
export async function resolvePublicSeason(param?: string | string[] | null): Promise<Season | null> {
  const s = await resolveSeason(param);
  if (s && s.status === "draft" && !s.isCurrent) return getCurrentSeason();
  return s;
}

export interface ChallengeView extends Challenge {
  status: ChallengeStatus;
  closed: boolean;
}

export interface SeasonData {
  season: Season;
  settings: LeagueSettings;
  challenges: ChallengeView[];
  players: Map<number, Player>;
  rosterIds: number[];
  /** Summaries for every challenge (open ones too — callers must respect `closed` / hide settings). */
  summaries: Map<number, ChallengeSummary>;
  standings: Standing[];
  /** Standings before the most recently closed challenge, for ▲▼ movement. */
  previousRanks: Map<number, number>;
}

function toInput(c: ChallengeView): ChallengeInput {
  return { id: c.id, index: c.index, isFinale: c.isFinale, roundsCount: c.roundsCount, closed: c.closed };
}

export async function loadSeasonData(seasonId: number, now = new Date()): Promise<SeasonData | null> {
  const season = await prisma.season.findUnique({
    where: { id: seasonId },
    include: {
      entries: { include: { player: true } },
      challenges: {
        orderBy: { index: "asc" },
        include: { roundScores: { include: { player: true } }, participations: true },
      },
    },
  });
  if (!season) return null;
  const settings = parseSettings(season.settingsJson);

  const players = new Map<number, Player>();
  for (const e of season.entries) players.set(e.playerId, e.player);
  const rosterIds = season.entries.filter((e) => e.status === "active").map((e) => e.playerId);
  // Season-level DQ: every result counts as DQ (unranked, 0 pts, excluded from averages)
  // and the player is removed from the standings (SPEC §4.9).
  const seasonDq = new Set(season.entries.filter((e) => e.status === "disqualified").map((e) => e.playerId));

  const challenges: ChallengeView[] = [];
  const summaries = new Map<number, ChallengeSummary>();
  for (const c of season.challenges) {
    const status = challengeStatus(c, now);
    const { roundScores, participations, ...rest } = c;
    const view: ChallengeView = { ...rest, status, closed: isClosedStatus(status) };
    challenges.push(view);

    const byPlayer = new Map<number, (number | null)[]>();
    for (const rs of roundScores) {
      players.set(rs.playerId, rs.player);
      const arr = byPlayer.get(rs.playerId) ?? Array(c.roundsCount).fill(null);
      if (rs.roundNumber >= 1 && rs.roundNumber <= c.roundsCount) arr[rs.roundNumber - 1] = rs.score;
      byPlayer.set(rs.playerId, arr);
    }
    const dq = new Set(participations.filter((p) => p.dq).map((p) => p.playerId));
    for (const id of seasonDq) if (byPlayer.has(id)) dq.add(id);
    for (const id of dq) if (!byPlayer.has(id)) byPlayer.set(id, Array(c.roundsCount).fill(null));
    summaries.set(
      c.id,
      computeChallenge(
        settings,
        toInput(view),
        [...byPlayer.entries()].map(([playerId, scores]) => ({ playerId, scores, dq: dq.has(playerId) })),
      ),
    );
  }

  const inputs = challenges.map(toInput);
  const allSummaries = [...summaries.values()];
  const standings = computeStandings(settings, inputs, allSummaries, rosterIds, seasonDq);

  const closed = challenges.filter((c) => c.closed);
  const previousRanks = new Map<number, number>();
  if (closed.length >= 2) {
    const lastId = closed[closed.length - 1].id;
    const prev = computeStandings(
      settings,
      inputs.map((c) => (c.id === lastId ? { ...c, closed: false } : c)),
      allSummaries,
      rosterIds,
      seasonDq,
    );
    for (const st of prev) previousRanks.set(st.playerId, st.rank);
  }

  return { season, settings, challenges, players, rosterIds, summaries, standings, previousRanks };
}

/** Career: one row per season the player appears in. */
export async function getPlayerCareer(playerId: number) {
  const seasons = await prisma.season.findMany({
    where: {
      OR: [{ entries: { some: { playerId } } }, { challenges: { some: { roundScores: { some: { playerId } } } } }],
    },
    orderBy: { number: "asc" },
  });
  const rows: { season: Season; standing: Standing | null; seasonPlayers: number; data: SeasonData }[] = [];
  for (const s of seasons) {
    const data = await loadSeasonData(s.id);
    if (!data) continue;
    rows.push({
      season: s,
      standing: data.standings.find((x) => x.playerId === playerId) ?? null,
      seasonPlayers: data.standings.length,
      data,
    });
  }
  return rows;
}

export async function logAudit(
  actor: string,
  action: string,
  entity: string,
  entityId: string | number | null,
  before: unknown,
  after: unknown,
) {
  await prisma.auditLog.create({
    data: {
      actor,
      action,
      entity,
      entityId: entityId === null ? null : String(entityId),
      beforeJson: before === undefined || before === null ? null : JSON.stringify(before),
      afterJson: after === undefined || after === null ? null : JSON.stringify(after),
    },
  });
}

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "player"
  );
}
