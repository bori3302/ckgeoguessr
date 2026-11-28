"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Challenge } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { logAudit } from "@/lib/league";
import { parseSettings } from "@/lib/scoring/settings";
import { addDays, challengeWindow, zonedToUtc } from "@/lib/time";
import { actorOf, blankToNull, isChecked, runAction, uniqueViolation, type ActionState } from "./actions-util";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");
/** datetime-local value "2026-12-01T23:59" or "2026-12-01T23:59:59", interpreted in league time. */
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "must be a date and time");

function snapshot(c: Challenge) {
  return {
    seasonId: c.seasonId,
    index: c.index,
    title: c.title,
    mapName: c.mapName,
    url: c.url,
    token: c.token,
    date: c.date,
    releaseAt: c.releaseAt.toISOString(),
    deadlineAt: c.deadlineAt.toISOString(),
    isFinale: c.isFinale,
    finalized: c.finalized,
    roundsCount: c.roundsCount,
  };
}

function refresh(id?: number) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/admin/challenges/${id}`);
}

/** Pull the token out of a GeoGuessr challenge URL (…/challenge/<token>). */
function tokenFromUrl(url: string | null): string | null {
  if (!url) return null;
  const m = url.match(/\/challenge\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

const challengeSchema = z.object({
  seasonId: z.coerce.number().int().positive(),
  index: z.coerce.number().int().min(1).max(999),
  title: z.string().trim().min(1, "required").max(120),
  mapName: z.string().trim().max(120),
  url: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.string().url("must be a URL").nullable()),
  token: z.string().trim().max(100),
  date: dateStr,
  releaseOverride: z.union([z.literal(""), localDateTime]),
  deadlineOverride: z.union([z.literal(""), localDateTime]),
  roundsCount: z.coerce.number().int().min(1).max(50),
});

/** "2026-12-01T23:59" (league time) → UTC Date. */
function fromLocal(v: string, defaultSeconds: "00" | "59"): Date {
  const [date, time] = v.split("T");
  return zonedToUtc(date, time.length === 5 ? `${time}:${defaultSeconds}` : time);
}

/** Create (no id) or update a challenge. */
export async function saveChallenge(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let createdId = 0;
  const res = await runAction(async () => {
    const session = await requireAdmin();
    const idRaw = String(fd.get("id") ?? "");
    const d = challengeSchema.parse({
      seasonId: fd.get("seasonId"),
      index: fd.get("index"),
      title: fd.get("title") ?? "",
      mapName: fd.get("mapName") ?? "",
      url: fd.get("url") ?? "",
      token: fd.get("token") ?? "",
      date: fd.get("date") ?? "",
      releaseOverride: fd.get("releaseOverride") ?? "",
      deadlineOverride: fd.get("deadlineOverride") ?? "",
      roundsCount: fd.get("roundsCount"),
    });
    const win = challengeWindow(d.date);
    const releaseAt = d.releaseOverride ? fromLocal(d.releaseOverride, "00") : win.releaseAt;
    // A minute-precision deadline means "until the end of that minute" (23:59 → 23:59:59).
    const deadlineAt = d.deadlineOverride ? fromLocal(d.deadlineOverride, "59") : win.deadlineAt;
    if (deadlineAt.getTime() <= releaseAt.getTime()) throw new Error("Deadline must be after the release time.");
    const url = d.url;
    const data = {
      seasonId: d.seasonId,
      index: d.index,
      title: d.title,
      mapName: blankToNull(d.mapName),
      url,
      token: blankToNull(d.token) ?? tokenFromUrl(url),
      date: d.date,
      releaseAt,
      deadlineAt,
      isFinale: isChecked(fd, "isFinale"),
      roundsCount: d.roundsCount,
    };

    try {
      if (idRaw) {
        const id = Number(idRaw);
        const before = await prisma.challenge.findUniqueOrThrow({ where: { id } });
        if (before.finalized) throw new Error("This challenge is finalized. Unlock it before editing.");
        if (before.seasonId !== data.seasonId) throw new Error("Cannot move a challenge to another season.");
        const after = await prisma.challenge.update({ where: { id }, data });
        await logAudit(actorOf(session), "update", "Challenge", id, snapshot(before), snapshot(after));
        refresh(id);
        return "Challenge saved.";
      }
      const created = await prisma.challenge.create({ data });
      createdId = created.id;
      await logAudit(actorOf(session), "create", "Challenge", created.id, null, snapshot(created));
      refresh();
    } catch (e) {
      const u = uniqueViolation(e);
      if (u) throw new Error(`Challenge #${d.index} already exists in this season.`);
      throw e;
    }
  });
  if (createdId) redirect(`/admin/challenges/${createdId}?created=1`);
  return res;
}

const generateSchema = z.object({
  seasonId: z.coerce.number().int().positive(),
  startDate: dateStr,
  count: z.coerce.number().int().min(1).max(100),
  startIndex: z.coerce.number().int().min(1).max(999),
  titlePattern: z.string().trim().min(1).max(120),
});

/** Bulk-generate daily challenges. Skips indexes that already exist. */
export async function generateSchedule(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const d = generateSchema.parse({
      seasonId: fd.get("seasonId"),
      startDate: fd.get("startDate"),
      count: fd.get("count"),
      startIndex: fd.get("startIndex") || 1,
      titlePattern: fd.get("titlePattern") || "Challenge #{n}",
    });
    const lastIsFinale = isChecked(fd, "lastIsFinale");
    const season = await prisma.season.findUniqueOrThrow({ where: { id: d.seasonId }, include: { challenges: true } });
    const settings = parseSettings(season.settingsJson);
    const existing = new Set(season.challenges.map((c) => c.index));
    const rows = [];
    const skipped: number[] = [];
    for (let i = 0; i < d.count; i++) {
      const index = d.startIndex + i;
      if (existing.has(index)) {
        skipped.push(index);
        continue;
      }
      const date = addDays(d.startDate, i);
      const isFinale = lastIsFinale && i === d.count - 1;
      const title = d.titlePattern
        .replaceAll("{n}", String(index))
        .replaceAll("{date}", date)
        .replace(/\s*$/, "") + (isFinale && !/finale/i.test(d.titlePattern) ? " (Finale)" : "");
      rows.push({
        seasonId: season.id,
        index,
        title,
        date,
        ...challengeWindow(date),
        isFinale,
        roundsCount: settings.roundsPerChallenge,
      });
    }
    if (rows.length) await prisma.challenge.createMany({ data: rows });
    await logAudit(actorOf(session), "generate_schedule", "Season", season.id, null, {
      ...d,
      lastIsFinale,
      created: rows.map((r) => r.index),
      skipped,
    });
    refresh();
    return `Created ${rows.length} challenge${rows.length === 1 ? "" : "s"}.${skipped.length ? ` Skipped existing #${skipped.join(", #")}.` : ""}`;
  });
}

export async function setFinalized(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const finalized = fd.get("finalized") === "1";
    const before = await prisma.challenge.findUniqueOrThrow({ where: { id } });
    if (finalized && before.deadlineAt.getTime() > Date.now() && !isChecked(fd, "force")) {
      throw new Error("The deadline has not passed yet. Finalizing early closes the challenge now.");
    }
    await prisma.challenge.update({ where: { id }, data: { finalized } });
    await logAudit(actorOf(session), finalized ? "finalize" : "unlock", "Challenge", id, { finalized: before.finalized }, { finalized });
    refresh(id);
    return finalized ? "Challenge finalized and locked." : "Challenge unlocked. Edits are allowed again.";
  });
}

const dqSchema = z.object({
  challengeId: z.coerce.number().int().positive(),
  playerId: z.coerce.number().int().positive(),
  reason: z.string().trim().max(500),
});

export async function setDq(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const d = dqSchema.parse({ challengeId: fd.get("challengeId"), playerId: fd.get("playerId"), reason: fd.get("reason") ?? "" });
    const dq = fd.get("dq") !== "0";
    const challenge = await prisma.challenge.findUniqueOrThrow({ where: { id: d.challengeId } });
    if (challenge.finalized) throw new Error("This challenge is finalized. Unlock it first.");
    if (dq && !d.reason) throw new Error("Give a reason for the DQ.");
    const key = { challengeId_playerId: { challengeId: d.challengeId, playerId: d.playerId } };
    const before = await prisma.challengeParticipation.findUnique({ where: key });
    const after = await prisma.challengeParticipation.upsert({
      where: key,
      create: { challengeId: d.challengeId, playerId: d.playerId, dq, dqReason: dq ? d.reason : null },
      update: { dq, dqReason: dq ? d.reason : null },
    });
    await logAudit(
      actorOf(session),
      dq ? "dq" : "undq",
      "ChallengeParticipation",
      `${d.challengeId}:${d.playerId}`,
      before ? { dq: before.dq, dqReason: before.dqReason } : null,
      { dq: after.dq, dqReason: after.dqReason },
    );
    refresh(d.challengeId);
    return dq ? "Player disqualified for this challenge." : "DQ removed.";
  });
}

export async function deleteChallenge(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let seasonNumber = 0;
  const res = await runAction(async () => {
    const session = await requireAdmin();
    const id = z.coerce.number().int().positive().parse(fd.get("id"));
    const c = await prisma.challenge.findUniqueOrThrow({
      where: { id },
      include: {
        season: true,
        roundScores: { select: { playerId: true, roundNumber: true, score: true }, orderBy: [{ playerId: "asc" }, { roundNumber: "asc" }] },
        participations: { select: { playerId: true, dq: true, dqReason: true } },
      },
    });
    if (c.finalized) throw new Error("This challenge is finalized. Unlock it before deleting.");
    if (String(fd.get("confirmIndex") ?? "").trim() !== String(c.index)) {
      throw new Error(`Type the challenge number (${c.index}) to confirm.`);
    }
    const { season, roundScores, participations, ...rest } = c;
    // The delete cascades to scores and DQs; keep their values in the audit trail, atomically.
    await prisma.$transaction([
      prisma.auditLog.create({
        data: {
          actor: actorOf(session),
          action: "delete",
          entity: "Challenge",
          entityId: String(id),
          beforeJson: JSON.stringify({ ...snapshot(rest), roundScores, participations }),
          afterJson: null,
        },
      }),
      prisma.challenge.delete({ where: { id } }),
    ]);
    seasonNumber = season.number;
    refresh();
  });
  if (seasonNumber) redirect(`/admin/challenges?season=${seasonNumber}&deleted=1`);
  return res;
}
