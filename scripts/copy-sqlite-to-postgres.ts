/**
 * One-off: copies players, rosters, round scores, DQs and challenge links from the old
 * local SQLite file (prisma/dev.db) into the database in DATABASE_URL (Neon Postgres).
 * Matches seasons by number, challenges by (season, index), players by slug. Safe to re-run.
 *   npx tsx scripts/copy-sqlite-to-postgres.ts
 */
import { DatabaseSync } from "node:sqlite";
import { PrismaClient } from "@prisma/client";

type Row = Record<string, unknown>;
const src = new DatabaseSync("prisma/dev.db", { readOnly: true });
const all = (sql: string) => src.prepare(sql).all() as Row[];
const p = new PrismaClient();

(async () => {
  const players = all("select * from Player");
  const entries = all("select e.*, s.number seasonNumber, pl.slug from SeasonEntry e join Season s on s.id=e.seasonId join Player pl on pl.id=e.playerId");
  const challenges = all('select c.*, s.number seasonNumber from Challenge c join Season s on s.id=c.seasonId');
  const scores = all('select r.*, c."index" chIndex, s.number seasonNumber, pl.slug from RoundScore r join Challenge c on c.id=r.challengeId join Season s on s.id=c.seasonId join Player pl on pl.id=r.playerId');
  const dqs = all('select d.*, c."index" chIndex, s.number seasonNumber, pl.slug from ChallengeParticipation d join Challenge c on c.id=d.challengeId join Season s on s.id=c.seasonId join Player pl on pl.id=d.playerId');

  const seasonId = new Map<number, number>();
  for (const s of await p.season.findMany()) seasonId.set(s.number, s.id);
  const chId = new Map<string, number>();
  for (const c of await p.challenge.findMany()) {
    const num = [...seasonId].find(([, id]) => id === c.seasonId)![0];
    chId.set(`${num}:${c.index}`, c.id);
  }
  const need = (m: Map<string, number> | Map<number, number>, k: never) => {
    const v = (m as Map<unknown, number>).get(k);
    if (v === undefined) throw new Error(`Missing in target DB: ${k}`);
    return v;
  };

  await p.$transaction(async (tx) => {
    const playerId = new Map<string, number>();
    for (const pl of players) {
      const data = {
        displayName: pl.displayName as string,
        geoguessrUsername: pl.geoguessrUsername as string | null,
        geoguessrUserId: pl.geoguessrUserId as string | null,
        discordUserId: pl.discordUserId as string | null,
        countryCode: pl.countryCode as string | null,
        avatarUrl: pl.avatarUrl as string | null,
      };
      const row = await tx.player.upsert({ where: { slug: pl.slug as string }, create: { slug: pl.slug as string, ...data }, update: {} });
      playerId.set(pl.slug as string, row.id);
    }
    for (const e of entries) {
      const sId = need(seasonId, e.seasonNumber as never);
      const pId = playerId.get(e.slug as string)!;
      await tx.seasonEntry.upsert({
        where: { seasonId_playerId: { seasonId: sId, playerId: pId } },
        create: { seasonId: sId, playerId: pId, status: e.status as string },
        update: {},
      });
    }
    for (const c of challenges) {
      if (!c.url && !c.token && !c.mapName) continue;
      await tx.challenge.update({
        where: { id: need(chId, `${c.seasonNumber}:${c.index}` as never) },
        data: { url: c.url as string | null, token: c.token as string | null, mapName: c.mapName as string | null },
      });
    }
    for (const r of scores) {
      const cId = need(chId, `${r.seasonNumber}:${r.chIndex}` as never);
      const pId = playerId.get(r.slug as string)!;
      await tx.roundScore.upsert({
        where: { challengeId_playerId_roundNumber: { challengeId: cId, playerId: pId, roundNumber: r.roundNumber as number } },
        create: { challengeId: cId, playerId: pId, roundNumber: r.roundNumber as number, score: r.score as number, distanceM: r.distanceM as number | null, timeS: r.timeS as number | null },
        update: {},
      });
    }
    for (const d of dqs) {
      const cId = need(chId, `${d.seasonNumber}:${d.chIndex}` as never);
      const pId = playerId.get(d.slug as string)!;
      await tx.challengeParticipation.upsert({
        where: { challengeId_playerId: { challengeId: cId, playerId: pId } },
        create: { challengeId: cId, playerId: pId, dq: !!d.dq, dqReason: d.dqReason as string | null, notes: d.notes as string | null },
        update: {},
      });
    }
    await tx.auditLog.create({
      data: { actor: "Claude (migration)", action: "import", entity: "Database", afterJson: JSON.stringify({ from: "prisma/dev.db", players: players.length, roundScores: scores.length }) },
    });
  }, { timeout: 120000 });

  console.log("Target now has:", {
    players: await p.player.count(),
    seasonEntries: await p.seasonEntry.count(),
    roundScores: await p.roundScore.count(),
    challengesWithLinks: await p.challenge.count({ where: { url: { not: null } } }),
  });
})().finally(() => p.$disconnect());
