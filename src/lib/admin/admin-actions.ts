"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireOwner, type Session } from "@/lib/auth";
import { logAudit } from "@/lib/league";
import { actorOf, blankToNull, runAction, type ActionState } from "./actions-util";
import { envOwnerIds } from "./owners";

const role = z.enum(["owner", "admin"]);
const discordId = z.string().trim().regex(/^\d{15,22}$/, "must be a numeric Discord user ID");

/** True when removing/demoting `discordUserId` would leave the acting owner without owner access. */
async function wouldLockOutSelf(session: Session, discordUserId: string): Promise<boolean> {
  if (session.sub !== `discord:${discordUserId}`) return false;
  if (envOwnerIds().includes(discordUserId)) return false; // still an owner via OWNER_DISCORD_IDS
  const otherOwners = await prisma.adminUser.count({ where: { role: "owner", discordUserId: { not: discordUserId } } });
  return otherOwners + envOwnerIds().length === 0;
}

export async function addAdmin(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireOwner();
    const d = z
      .object({ discordUserId: discordId, name: z.string().trim().max(60), role })
      .parse({ discordUserId: fd.get("discordUserId") ?? "", name: fd.get("name") ?? "", role: fd.get("role") ?? "admin" });
    const existing = await prisma.adminUser.findUnique({ where: { discordUserId: d.discordUserId } });
    if (existing) throw new Error("That Discord user is already an admin.");
    const row = await prisma.adminUser.create({
      data: { discordUserId: d.discordUserId, name: blankToNull(d.name), role: d.role, addedBy: actorOf(session) },
    });
    await logAudit(actorOf(session), "create", "AdminUser", row.id, null, { discordUserId: row.discordUserId, name: row.name, role: row.role });
    revalidatePath("/admin/admins");
    return `${row.name ?? row.discordUserId} added as ${row.role}.`;
  });
}

export async function setAdminRole(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireOwner();
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const newRole = role.parse(fd.get("role"));
    const before = await prisma.adminUser.findUniqueOrThrow({ where: { id } });
    if (before.role === newRole) return "No change.";
    if (newRole === "admin" && (await wouldLockOutSelf(session, before.discordUserId))) {
      throw new Error("You are the last owner. Add another owner before demoting yourself.");
    }
    await prisma.adminUser.update({ where: { id }, data: { role: newRole } });
    await logAudit(actorOf(session), "role", "AdminUser", id, { role: before.role }, { role: newRole });
    revalidatePath("/admin/admins");
    return `Role set to ${newRole}.`;
  });
}

export async function removeAdmin(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireOwner();
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const before = await prisma.adminUser.findUniqueOrThrow({ where: { id } });
    if (await wouldLockOutSelf(session, before.discordUserId)) {
      throw new Error("You are the last owner. Add another owner before removing yourself.");
    }
    await prisma.adminUser.delete({ where: { id } });
    await logAudit(actorOf(session), "delete", "AdminUser", id, { discordUserId: before.discordUserId, name: before.name, role: before.role }, null);
    revalidatePath("/admin/admins");
    return "Admin removed. Their session stops working immediately.";
  });
}

// ---------------------------------------------------------------------------
// Audit revert
// ---------------------------------------------------------------------------

const scoreJson = z.object({ score: z.number().int() }).nullable();

function parseScore(json: string | null): { score: number } | null {
  if (!json) return null;
  return scoreJson.parse(JSON.parse(json));
}

/** Revert one RoundScore audit entry: restore its `before` value (delete the row if before was null). */
export async function revertAuditEntry(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const entry = await prisma.auditLog.findUniqueOrThrow({ where: { id } });
    if (entry.entity !== "RoundScore" || !entry.entityId) throw new Error("Only round score changes can be reverted.");
    const [challengeId, playerId, roundNumber] = entry.entityId.split(":").map(Number);
    if (![challengeId, playerId, roundNumber].every((n) => Number.isInteger(n) && n > 0)) {
      throw new Error("Malformed audit entry id.");
    }
    const target = parseScore(entry.beforeJson);
    const challenge = await prisma.challenge.findUnique({ where: { id: challengeId } });
    if (!challenge) throw new Error("That challenge no longer exists.");
    if (challenge.finalized) throw new Error("That challenge is finalized. Unlock it before reverting scores.");
    const player = await prisma.player.findUnique({ where: { id: playerId } });
    if (!player) throw new Error("That player no longer exists.");
    if (target && (target.score < 0 || roundNumber > challenge.roundsCount)) throw new Error("Restored value is out of range.");

    const key = { challengeId_playerId_roundNumber: { challengeId, playerId, roundNumber } };
    const current = await prisma.roundScore.findUnique({ where: key });
    const currentVal = current ? { score: current.score } : null;
    if ((currentVal?.score ?? null) === (target?.score ?? null)) return "Already at that value. Nothing to revert.";

    if (target) {
      await prisma.roundScore.upsert({
        where: key,
        create: { challengeId, playerId, roundNumber, score: target.score },
        update: { score: target.score },
      });
    } else {
      await prisma.roundScore.deleteMany({ where: { challengeId, playerId, roundNumber } });
    }
    await logAudit(actorOf(session), `revert #${entry.id}`, "RoundScore", entry.entityId, currentVal, target);
    revalidatePath("/", "layout");
    return `Reverted: ${player.displayName}, challenge #${challenge.index}, round ${roundNumber} → ${target ? target.score : "no score"}.`;
  });
}
