/**
 * Loads prisma/data-export.json into an EMPTY database (e.g. a fresh Postgres after `prisma db push`).
 * Keeps original IDs, then resets Postgres ID sequences.
 *   npx tsx scripts/import-data.ts
 * Do NOT run `npm run db:seed` first — the export already contains Season 1.
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";

const p = new PrismaClient();
const dates = <T extends Record<string, unknown>>(rows: T[], keys: string[]) =>
  rows.map((r) => {
    const o: Record<string, unknown> = { ...r };
    for (const k of keys) if (o[k]) o[k] = new Date(o[k] as string);
    return o;
  });

(async () => {
  const d = JSON.parse(readFileSync("prisma/data-export.json", "utf8"));
  if ((await p.season.count()) + (await p.player.count()) > 0) {
    throw new Error("Target database is not empty. Import only into a fresh database.");
  }
  await p.$transaction(async (tx) => {
    await tx.player.createMany({ data: dates(d.players, ["createdAt"]) as never });
    await tx.season.createMany({ data: dates(d.seasons, ["createdAt", "updatedAt"]) as never });
    await tx.seasonEntry.createMany({ data: dates(d.seasonEntries, ["joinedAt"]) as never });
    await tx.challenge.createMany({ data: dates(d.challenges, ["releaseAt", "deadlineAt", "createdAt", "updatedAt"]) as never });
    await tx.roundScore.createMany({ data: d.roundScores });
    await tx.challengeParticipation.createMany({ data: d.participations });
    await tx.adminUser.createMany({ data: dates(d.adminUsers, ["addedAt"]) as never });
    await tx.auditLog.createMany({ data: dates(d.auditLogs, ["at"]) as never });
  });
  // Postgres: move autoincrement sequences past the imported IDs.
  if ((process.env.DATABASE_URL ?? "").startsWith("postgres")) {
    for (const t of ["Season", "Player", "SeasonEntry", "Challenge", "RoundScore", "ChallengeParticipation", "AdminUser", "AuditLog"]) {
      await p.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('"${t}"', 'id'), COALESCE((SELECT MAX(id) FROM "${t}"), 0) + 1, false)`,
      );
    }
  }
  console.log("Imported:", { seasons: d.seasons.length, players: d.players.length, challenges: d.challenges.length, roundScores: d.roundScores.length });
})().finally(() => p.$disconnect());
