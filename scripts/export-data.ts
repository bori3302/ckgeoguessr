/**
 * Dumps every table to prisma/data-export.json (works with any provider).
 *   npx tsx scripts/export-data.ts
 */
import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "node:fs";

const p = new PrismaClient();
(async () => {
  const data = {
    exportedAt: new Date().toISOString(),
    seasons: await p.season.findMany({ orderBy: { id: "asc" } }),
    players: await p.player.findMany({ orderBy: { id: "asc" } }),
    seasonEntries: await p.seasonEntry.findMany({ orderBy: { id: "asc" } }),
    challenges: await p.challenge.findMany({ orderBy: { id: "asc" } }),
    roundScores: await p.roundScore.findMany({ orderBy: { id: "asc" } }),
    participations: await p.challengeParticipation.findMany({ orderBy: { id: "asc" } }),
    adminUsers: await p.adminUser.findMany({ orderBy: { id: "asc" } }),
    auditLogs: await p.auditLog.findMany({ orderBy: { id: "asc" } }),
  };
  writeFileSync("prisma/data-export.json", JSON.stringify(data, null, 2));
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v)) console.log(k.padEnd(15), v.length);
})().finally(() => p.$disconnect());
