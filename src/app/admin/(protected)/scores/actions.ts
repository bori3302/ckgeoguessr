"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseSettings } from "@/lib/scoring/settings";
import { diffGrids, slugifyName, type PlayerLite, type Scores } from "@/lib/admin/scores";

export type SaveResult = { ok: true; changed: number } | { ok: false; error: string };

const rowsSchema = z
  .array(
    z.object({
      playerId: z.number().int().positive(),
      scores: z.array(z.number().int().nullable()),
    }),
  )
  .max(1000);

/**
 * Save full score rows for the given players on a challenge (SPEC §8.5).
 * Players not in `rows` are untouched. `null` cells are deleted.
 * One AuditLog row per changed cell, all in a single transaction.
 */
export async function saveChallengeScores(
  challengeId: number,
  rows: { playerId: number; scores: (number | null)[] }[],
): Promise<SaveResult> {
  const session = await requireAdmin();
  if (!Number.isInteger(challengeId)) return { ok: false, error: "Invalid challenge" };

  const challenge = await prisma.challenge.findUnique({ where: { id: challengeId }, include: { season: true } });
  if (!challenge) return { ok: false, error: "Challenge not found" };
  if (challenge.finalized) return { ok: false, error: "This challenge is finalized. Unlock it before editing scores." };

  const settings = parseSettings(challenge.season.settingsJson);
  const max = settings.maxPointsPerRound;
  const rounds = challenge.roundsCount;

  const parsed = rowsSchema
    .superRefine((arr, ctx) => {
      const seen = new Set<number>();
      arr.forEach((r, i) => {
        if (seen.has(r.playerId)) ctx.addIssue({ code: "custom", message: `Duplicate player ${r.playerId}`, path: [i] });
        seen.add(r.playerId);
        if (r.scores.length !== rounds)
          ctx.addIssue({ code: "custom", message: `Expected ${rounds} rounds, got ${r.scores.length}`, path: [i, "scores"] });
        r.scores.forEach((v, j) => {
          if (v !== null && (v < 0 || v > max))
            ctx.addIssue({ code: "custom", message: `Round ${j + 1} score ${v} is outside 0–${max}`, path: [i, "scores", j] });
        });
      });
    })
    .safeParse(rows);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).slice(0, 5).join("; ") };
  const data = parsed.data;
  if (data.length === 0) return { ok: true, changed: 0 };

  const ids = data.map((r) => r.playerId);
  const existingPlayers = await prisma.player.count({ where: { id: { in: ids } } });
  if (existingPlayers !== ids.length) return { ok: false, error: "One or more players no longer exist" };

  let changed: number;
  try {
    changed = await writeChanges(challengeId, rounds, ids, data, session);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed" };
  }

  if (changed > 0) revalidatePath("/", "layout");
  return { ok: true, changed };
}

async function writeChanges(
  challengeId: number,
  rounds: number,
  ids: number[],
  data: { playerId: number; scores: (number | null)[] }[],
  session: { name: string; sub: string },
): Promise<number> {
  return prisma.$transaction(async (tx) => {
    // Re-check the lock inside the transaction.
    const fresh = await tx.challenge.findUnique({ where: { id: challengeId }, select: { finalized: true } });
    if (!fresh || fresh.finalized) throw new Error("This challenge is finalized. Unlock it before editing scores.");

    const existing = await tx.roundScore.findMany({ where: { challengeId, playerId: { in: ids } } });
    const before = new Map<number, Scores>();
    for (const rs of existing) {
      const arr = before.get(rs.playerId) ?? Array(rounds).fill(null);
      if (rs.roundNumber >= 1 && rs.roundNumber <= rounds) arr[rs.roundNumber - 1] = rs.score;
      before.set(rs.playerId, arr);
    }
    const after = new Map<number, Scores>(data.map((r) => [r.playerId, r.scores]));
    const changes = diffGrids(before, after, rounds);

    for (const ch of changes) {
      const where = { challengeId_playerId_roundNumber: { challengeId, playerId: ch.playerId, roundNumber: ch.round } };
      let action: string;
      if (ch.after === null) {
        await tx.roundScore.delete({ where });
        action = "score.delete";
      } else if (ch.before === null) {
        await tx.roundScore.create({
          data: { challengeId, playerId: ch.playerId, roundNumber: ch.round, score: ch.after },
        });
        action = "score.create";
      } else {
        await tx.roundScore.update({ where, data: { score: ch.after } });
        action = "score.update";
      }
      await tx.auditLog.create({
        data: {
          actor: session.name ? `${session.name} (${session.sub})` : session.sub,
          action,
          entity: "RoundScore",
          entityId: `${challengeId}:${ch.playerId}:${ch.round}`,
          beforeJson: ch.before === null ? null : JSON.stringify({ score: ch.before }),
          afterJson: ch.after === null ? null : JSON.stringify({ score: ch.after }),
        },
      });
    }
    return changes.length;
  });
}

export type CreatePlayersResult = { ok: true; players: PlayerLite[] } | { ok: false; error: string };

const namesSchema = z.array(z.string().trim().min(1).max(80)).min(1).max(200);

/** Create new players from unmatched bulk-paste names and add them to the season roster. */
export async function createPlayersForPaste(seasonId: number, names: string[]): Promise<CreatePlayersResult> {
  const session = await requireAdmin();
  const parsed = namesSchema.safeParse(names);
  if (!parsed.success) return { ok: false, error: "Invalid player names" };
  const season = await prisma.season.findUnique({ where: { id: seasonId } });
  if (!season) return { ok: false, error: "Season not found" };

  const unique = [...new Map(parsed.data.map((n) => [n.toLowerCase(), n])).values()];
  const actor = session.name ? `${session.name} (${session.sub})` : session.sub;

  const created = await prisma.$transaction(async (tx) => {
    const out: PlayerLite[] = [];
    for (const name of unique) {
      const base = slugifyName(name);
      let slug = base;
      for (let n = 2; await tx.player.findUnique({ where: { slug } }); n++) slug = `${base}-${n}`;
      const player = await tx.player.create({ data: { displayName: name, slug, geoguessrUsername: name } });
      await tx.seasonEntry.create({ data: { seasonId, playerId: player.id, status: "active" } });
      await tx.auditLog.create({
        data: {
          actor,
          action: "player.create",
          entity: "Player",
          entityId: String(player.id),
          afterJson: JSON.stringify({ displayName: name, slug, seasonId, source: "bulk-paste" }),
        },
      });
      out.push({ id: player.id, displayName: player.displayName, slug: player.slug, geoguessrUsername: player.geoguessrUsername });
    }
    return out;
  });

  revalidatePath("/", "layout");
  return { ok: true, players: created };
}
