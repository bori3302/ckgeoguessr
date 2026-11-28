"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Player, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { logAudit, slugify } from "@/lib/league";
import { actorOf, runAction, type ActionState } from "./actions-util";
import { parseRoster, type RosterLine } from "./roster-import";

type Db = Prisma.TransactionClient | typeof prisma;

function refresh(playerId?: number) {
  revalidatePath("/", "layout");
  if (playerId) revalidatePath(`/admin/players/${playerId}`);
}

function snapshot(p: Player) {
  return {
    displayName: p.displayName,
    slug: p.slug,
    geoguessrUsername: p.geoguessrUsername,
    geoguessrUserId: p.geoguessrUserId,
    discordUserId: p.discordUserId,
    countryCode: p.countryCode,
    avatarUrl: p.avatarUrl,
  };
}

/** A slug based on `base` that no other player uses ("alex", "alex-2", …). */
async function uniqueSlug(db: Db, base: string, excludeId?: number): Promise<string> {
  const root = slugify(base).slice(0, 50);
  const taken = new Set(
    (await db.player.findMany({ where: { slug: { startsWith: root } }, select: { id: true, slug: true } }))
      .filter((p) => p.id !== excludeId)
      .map((p) => p.slug),
  );
  if (!taken.has(root)) return root;
  for (let i = 2; ; i++) if (!taken.has(`${root}-${i}`)) return `${root}-${i}`;
}

const optional = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const playerSchema = z.object({
  displayName: z.string().trim().min(1, "required").max(60),
  slug: z.string().trim().max(60),
  geoguessrUsername: optional(60),
  geoguessrUserId: optional(60),
  discordUserId: optional(22).pipe(z.string().regex(/^\d{15,22}$/, "must be a numeric Discord user ID").nullable()),
  countryCode: optional(2)
    .transform((v) => v?.toUpperCase() ?? null)
    .pipe(z.string().regex(/^[A-Z]{2}$/, "must be a 2-letter country code").nullable()),
  avatarUrl: optional(500).pipe(z.string().url("must be a URL").nullable()),
});

export async function savePlayer(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let createdId = 0;
  const res = await runAction(async () => {
    const session = await requireAdmin();
    const idRaw = String(fd.get("id") ?? "");
    const d = playerSchema.parse({
      displayName: fd.get("displayName") ?? "",
      slug: fd.get("slug") ?? "",
      geoguessrUsername: fd.get("geoguessrUsername") ?? "",
      geoguessrUserId: fd.get("geoguessrUserId") ?? "",
      discordUserId: fd.get("discordUserId") ?? "",
      countryCode: fd.get("countryCode") ?? "",
      avatarUrl: fd.get("avatarUrl") ?? "",
    });
    const id = idRaw ? Number(idRaw) : undefined;
    let slug: string;
    if (d.slug) {
      slug = slugify(d.slug);
      const clash = await prisma.player.findUnique({ where: { slug } });
      if (clash && clash.id !== id) throw new Error(`Slug "${slug}" is already used by ${clash.displayName}.`);
    } else {
      slug = await uniqueSlug(prisma, d.displayName, id);
    }
    const data = { ...d, slug };

    if (id) {
      const before = await prisma.player.findUniqueOrThrow({ where: { id } });
      const after = await prisma.player.update({ where: { id }, data });
      await logAudit(actorOf(session), "update", "Player", id, snapshot(before), snapshot(after));
      refresh(id);
      return "Player saved.";
    }
    const created = await prisma.player.create({ data });
    createdId = created.id;
    await logAudit(actorOf(session), "create", "Player", created.id, null, snapshot(created));

    const seasonId = Number(fd.get("addToSeasonId") || 0);
    if (seasonId) {
      await prisma.seasonEntry.create({ data: { seasonId, playerId: created.id } });
      await logAudit(actorOf(session), "add", "SeasonEntry", `${seasonId}:${created.id}`, null, { status: "active" });
    }
    refresh();
  });
  if (createdId) redirect(`/admin/players/${createdId}?created=1`);
  return res;
}

const entrySchema = z.object({
  seasonId: z.coerce.number().int().positive(),
  playerId: z.coerce.number().int().positive(),
});
const entryStatus = z.enum(["active", "withdrawn", "disqualified"]);

export async function addToRoster(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const { seasonId, playerId } = entrySchema.parse({ seasonId: fd.get("seasonId"), playerId: fd.get("playerId") });
    const status = entryStatus.parse(fd.get("status") || "active");
    const existing = await prisma.seasonEntry.findUnique({ where: { seasonId_playerId: { seasonId, playerId } } });
    if (existing) throw new Error("Already on that season's roster.");
    await prisma.seasonEntry.create({ data: { seasonId, playerId, status } });
    await logAudit(actorOf(session), "add", "SeasonEntry", `${seasonId}:${playerId}`, null, { status });
    refresh(playerId);
    return "Added to roster.";
  });
}

export async function setEntryStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const { seasonId, playerId } = entrySchema.parse({ seasonId: fd.get("seasonId"), playerId: fd.get("playerId") });
    const status = entryStatus.parse(fd.get("status"));
    const key = { seasonId_playerId: { seasonId, playerId } };
    const before = await prisma.seasonEntry.findUniqueOrThrow({ where: key });
    await prisma.seasonEntry.update({ where: key, data: { status } });
    await logAudit(actorOf(session), "status", "SeasonEntry", `${seasonId}:${playerId}`, { status: before.status }, { status });
    refresh(playerId);
    return `Roster status set to ${status}.`;
  });
}

export async function removeFromRoster(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const { seasonId, playerId } = entrySchema.parse({ seasonId: fd.get("seasonId"), playerId: fd.get("playerId") });
    const key = { seasonId_playerId: { seasonId, playerId } };
    const before = await prisma.seasonEntry.findUniqueOrThrow({ where: key });
    await prisma.seasonEntry.delete({ where: key });
    await logAudit(actorOf(session), "remove", "SeasonEntry", `${seasonId}:${playerId}`, { status: before.status }, null);
    refresh(playerId);
    return "Removed from roster. Their round scores are kept.";
  });
}

// ---------------------------------------------------------------------------
// Roster import
// ---------------------------------------------------------------------------

export interface RosterPreviewRow extends RosterLine {
  /** new = create player; existing = add existing player; on_roster = nothing to do; duplicate = repeated in paste. */
  action: "new" | "existing" | "on_roster" | "duplicate";
  playerId: number | null;
  playerName: string | null;
  matchedBy: "discord" | "geoguessr" | "name" | null;
}

export interface RosterPreview {
  rows: RosterPreviewRow[];
  errors: { line: number; message: string }[];
  headerDetected: boolean;
  seasonName: string;
}

async function buildPreview(text: string, seasonId: number): Promise<RosterPreview> {
  const season = await prisma.season.findUniqueOrThrow({ where: { id: seasonId }, include: { entries: true } });
  const parsed = parseRoster(text);
  const players = await prisma.player.findMany();
  const byDiscord = new Map<string, Player>();
  const byGeo = new Map<string, Player>();
  const byName = new Map<string, Player>();
  for (const p of players) {
    if (p.discordUserId) byDiscord.set(p.discordUserId, p);
    if (p.geoguessrUsername) byGeo.set(p.geoguessrUsername.toLowerCase(), p);
    byName.set(p.displayName.toLowerCase(), p);
    byName.set(p.slug, p);
  }
  const onRoster = new Set(season.entries.map((e) => e.playerId));
  const seenPlayers = new Set<number>();
  const seenNames = new Set<string>();
  const rows: RosterPreviewRow[] = parsed.rows.map((r) => {
    let match: Player | undefined;
    let matchedBy: RosterPreviewRow["matchedBy"] = null;
    if (r.discordUserId && byDiscord.has(r.discordUserId)) [match, matchedBy] = [byDiscord.get(r.discordUserId), "discord"];
    else if (r.geoguessrUsername && byGeo.has(r.geoguessrUsername.toLowerCase()))
      [match, matchedBy] = [byGeo.get(r.geoguessrUsername.toLowerCase()), "geoguessr"];
    else if (byName.has(r.name.toLowerCase())) [match, matchedBy] = [byName.get(r.name.toLowerCase()), "name"];
    else if (byName.has(slugify(r.name))) [match, matchedBy] = [byName.get(slugify(r.name)), "name"];

    const nameKey = r.name.toLowerCase();
    const dup = match ? seenPlayers.has(match.id) : seenNames.has(nameKey);
    if (match) seenPlayers.add(match.id);
    seenNames.add(nameKey);
    return {
      ...r,
      action: dup ? "duplicate" : !match ? "new" : onRoster.has(match.id) ? "on_roster" : "existing",
      playerId: match?.id ?? null,
      playerName: match?.displayName ?? null,
      matchedBy,
    };
  });
  return { rows, errors: parsed.errors, headerDetected: parsed.headerDetected, seasonName: season.name };
}

/** Preview only, no writes. */
export async function previewRosterImport(text: string, seasonId: number): Promise<RosterPreview | { error: string }> {
  await requireAdmin();
  try {
    if (text.length > 200_000) return { error: "Paste is too large." };
    return await buildPreview(text, z.number().int().positive().parse(seasonId));
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Preview failed." };
  }
}

/** Re-parses the paste server-side and commits it. */
export async function commitRosterImport(text: string, seasonId: number): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    if (text.length > 200_000) throw new Error("Paste is too large.");
    const sid = z.number().int().positive().parse(seasonId);
    const preview = await buildPreview(text, sid);
    const created: string[] = [];
    const added: string[] = [];
    await prisma.$transaction(async (tx) => {
      for (const r of preview.rows) {
        if (r.action === "new") {
          const p = await tx.player.create({
            data: {
              displayName: r.name,
              slug: await uniqueSlug(tx, r.name),
              geoguessrUsername: r.geoguessrUsername,
              discordUserId: r.discordUserId,
            },
          });
          await tx.seasonEntry.create({ data: { seasonId: sid, playerId: p.id } });
          created.push(p.displayName);
        } else if (r.action === "existing" && r.playerId) {
          await tx.seasonEntry.create({ data: { seasonId: sid, playerId: r.playerId } });
          // Fill in identifiers the existing player is missing.
          const p = await tx.player.findUniqueOrThrow({ where: { id: r.playerId } });
          const fill: Partial<Player> = {};
          if (!p.geoguessrUsername && r.geoguessrUsername) fill.geoguessrUsername = r.geoguessrUsername;
          if (!p.discordUserId && r.discordUserId) fill.discordUserId = r.discordUserId;
          if (Object.keys(fill).length) await tx.player.update({ where: { id: p.id }, data: fill });
          added.push(p.displayName);
        }
      }
    });
    await logAudit(actorOf(session), "import_roster", "Season", sid, null, { created, added });
    refresh();
    return `Imported: ${created.length} new player${created.length === 1 ? "" : "s"}, ${added.length} existing added to ${preview.seasonName}.`;
  });
}

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

/** Merge `removeId` into `keepId`: move scores, entries and DQs (keeping the kept player's rows on collisions), then delete. */
export async function mergePlayers(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let keptId = 0;
  const res = await runAction(async () => {
    const session = await requireAdmin();
    const keepId = z.coerce.number().int().positive().parse(fd.get("keepId"));
    const removeId = z.coerce.number().int().positive().parse(fd.get("removeId"));
    if (keepId === removeId) throw new Error("Pick two different players.");
    const [keep, remove] = await Promise.all([
      prisma.player.findUniqueOrThrow({ where: { id: keepId } }),
      prisma.player.findUniqueOrThrow({ where: { id: removeId } }),
    ]);
    if (String(fd.get("confirm") ?? "").trim() !== remove.displayName) {
      throw new Error(`Type "${remove.displayName}" to confirm the merge.`);
    }

    const stats = { scoresMoved: 0, scoresDropped: 0, entriesMoved: 0, entriesDropped: 0, dqMoved: 0, dqDropped: 0, titles: 0 };
    const actor = actorOf(session);
    await prisma.$transaction(async (tx) => {
      // Finalize lock: refuse to touch scores or DQs on finalized challenges.
      const [removeScoreChallenges, removePartChallenges] = await Promise.all([
        tx.roundScore.findMany({ where: { playerId: removeId }, select: { challengeId: true }, distinct: ["challengeId"] }),
        tx.challengeParticipation.findMany({ where: { playerId: removeId }, select: { challengeId: true } }),
      ]);
      const touched = [...new Set([...removeScoreChallenges, ...removePartChallenges].map((r) => r.challengeId))];
      if (touched.length) {
        const locked = await tx.challenge.findMany({
          where: { id: { in: touched }, finalized: true },
          select: { index: true, season: { select: { number: true } } },
          orderBy: [{ seasonId: "asc" }, { index: "asc" }],
        });
        if (locked.length) {
          throw new Error(
            `${remove.displayName} has results on finalized challenges (${locked
              .map((c) => `S${c.season.number} #${c.index}`)
              .join(", ")}). Unlock them first.`,
          );
        }
      }
      const auditScore = (action: string, challengeId: number, playerId: number, round: number, before: number | null, after: number | null) =>
        tx.auditLog.create({
          data: {
            actor,
            action,
            entity: "RoundScore",
            entityId: `${challengeId}:${playerId}:${round}`,
            beforeJson: before === null ? null : JSON.stringify({ score: before }),
            afterJson: after === null ? null : JSON.stringify({ score: after }),
          },
        });

      const keepScores = new Set(
        (await tx.roundScore.findMany({ where: { playerId: keepId }, select: { challengeId: true, roundNumber: true } })).map(
          (r) => `${r.challengeId}:${r.roundNumber}`,
        ),
      );
      for (const r of await tx.roundScore.findMany({ where: { playerId: removeId } })) {
        if (keepScores.has(`${r.challengeId}:${r.roundNumber}`)) {
          await tx.roundScore.delete({ where: { id: r.id } });
          await auditScore("score.delete (merge)", r.challengeId, removeId, r.roundNumber, r.score, null);
          stats.scoresDropped++;
        } else {
          await tx.roundScore.update({ where: { id: r.id }, data: { playerId: keepId } });
          await auditScore("score.delete (merge)", r.challengeId, removeId, r.roundNumber, r.score, null);
          await auditScore("score.create (merge)", r.challengeId, keepId, r.roundNumber, null, r.score);
          stats.scoresMoved++;
        }
      }

      const keepSeasons = new Set((await tx.seasonEntry.findMany({ where: { playerId: keepId } })).map((e) => e.seasonId));
      for (const e of await tx.seasonEntry.findMany({ where: { playerId: removeId } })) {
        if (keepSeasons.has(e.seasonId)) {
          await tx.seasonEntry.delete({ where: { id: e.id } });
          stats.entriesDropped++;
        } else {
          await tx.seasonEntry.update({ where: { id: e.id }, data: { playerId: keepId } });
          stats.entriesMoved++;
        }
      }

      const keepParts = new Set(
        (await tx.challengeParticipation.findMany({ where: { playerId: keepId } })).map((p) => p.challengeId),
      );
      for (const p of await tx.challengeParticipation.findMany({ where: { playerId: removeId } })) {
        if (keepParts.has(p.challengeId)) {
          await tx.challengeParticipation.delete({ where: { id: p.id } });
          stats.dqDropped++;
        } else {
          await tx.challengeParticipation.update({ where: { id: p.id }, data: { playerId: keepId } });
          stats.dqMoved++;
        }
      }

      stats.titles = (await tx.season.updateMany({ where: { championId: removeId }, data: { championId: keepId } })).count;

      const fill: Partial<Player> = {};
      for (const k of ["geoguessrUsername", "geoguessrUserId", "discordUserId", "countryCode", "avatarUrl"] as const) {
        if (!keep[k] && remove[k]) fill[k] = remove[k];
      }
      await tx.player.delete({ where: { id: removeId } });
      if (Object.keys(fill).length) await tx.player.update({ where: { id: keepId }, data: fill });
    });

    await logAudit(actor, "merge", "Player", keepId, { kept: snapshot(keep), removed: { id: removeId, ...snapshot(remove) } }, stats);
    keptId = keepId;
    refresh(keepId);
  });
  if (keptId) redirect(`/admin/players/${keptId}?merged=1`);
  return res;
}

