"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireOwner } from "@/lib/auth";
import { loadSeasonData, logAudit, slugify } from "@/lib/league";
import { DEFAULT_SETTINGS } from "@/lib/scoring/settings";
import { DEFAULT_FAQ_MD, DEFAULT_RULES_MD } from "@/lib/content/defaults";
import { actorOf, blankToNull, isChecked, runAction, uniqueViolation, type ActionState } from "./actions-util";
import { settingsFromForm } from "./settings-form";
import { SEASON_STATUSES, nextStatuses, type SeasonStatus } from "./season-status";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD");
const optUrl = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.string().url("must be a URL").nullable());

const detailsSchema = z
  .object({
    number: z.coerce.number().int().min(1),
    name: z.string().trim().min(1, "required").max(100),
    slug: z.string().trim().max(60),
    startDate: dateStr,
    endDate: dateStr,
    discordUrl: optUrl,
    signupFormUrl: optUrl,
    prizesText: z.string().max(2000),
  })
  .refine((d) => d.endDate >= d.startDate, { message: "end date must be on or after start date", path: ["endDate"] });

function parseDetails(fd: FormData) {
  const d = detailsSchema.parse({
    number: fd.get("number"),
    name: fd.get("name") ?? "",
    slug: fd.get("slug") ?? "",
    startDate: fd.get("startDate") ?? "",
    endDate: fd.get("endDate") ?? "",
    discordUrl: fd.get("discordUrl") ?? "",
    signupFormUrl: fd.get("signupFormUrl") ?? "",
    prizesText: fd.get("prizesText") ?? "",
  });
  return { ...d, slug: slugify(d.slug || d.name), prizesText: blankToNull(d.prizesText) };
}

function refresh(id?: number) {
  revalidatePath("/", "layout");
  if (id) revalidatePath(`/admin/seasons/${id}`);
}

const idOf = (fd: FormData) => z.coerce.number().int().positive().parse(fd.get("id"));

export async function createSeason(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let newId = 0;
  const res = await runAction(async () => {
    const session = await requireAdmin();
    const d = parseDetails(fd);
    const status = z.enum(SEASON_STATUSES).parse(fd.get("status") ?? "draft");
    const cloneFromRaw = String(fd.get("cloneFrom") ?? "");
    const source = cloneFromRaw
      ? await prisma.season.findUnique({ where: { id: Number(cloneFromRaw) }, include: { entries: true } })
      : null;
    if (cloneFromRaw && !source) throw new Error("Season to clone from was not found.");

    const cloneSettings = source && isChecked(fd, "cloneSettings");
    const cloneRules = source && isChecked(fd, "cloneRules");
    const cloneFaq = source && isChecked(fd, "cloneFaq");
    const cloneRoster = source && isChecked(fd, "cloneRoster");

    try {
      const created = await prisma.season.create({
        data: {
          ...d,
          status,
          timezone: "America/New_York",
          settingsJson: cloneSettings ? source.settingsJson : JSON.stringify(DEFAULT_SETTINGS),
          rulesMarkdown: cloneRules ? source.rulesMarkdown : DEFAULT_RULES_MD,
          faqMarkdown: cloneFaq ? source.faqMarkdown : DEFAULT_FAQ_MD,
          entries: cloneRoster
            ? {
                create: source.entries
                  .filter((e) => e.status === "active")
                  .map((e) => ({ playerId: e.playerId, status: "active" })),
              }
            : undefined,
        },
      });
      newId = created.id;
      await logAudit(actorOf(session), "create", "Season", created.id, null, {
        ...d,
        status,
        clonedFrom: source ? { id: source.id, settings: !!cloneSettings, rules: !!cloneRules, faq: !!cloneFaq, roster: !!cloneRoster } : null,
      });
    } catch (e) {
      throw new Error(uniqueViolation(e) ?? (e instanceof Error ? e.message : "Create failed"));
    }
    refresh();
  });
  if (newId) redirect(`/admin/seasons/${newId}?created=1`);
  return res;
}

export async function updateSeasonDetails(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = idOf(fd);
    const d = parseDetails(fd);
    const before = await prisma.season.findUniqueOrThrow({ where: { id } });
    try {
      await prisma.season.update({ where: { id }, data: d });
    } catch (e) {
      throw new Error(uniqueViolation(e) ?? "Update failed");
    }
    await logAudit(
      actorOf(session),
      "update",
      "Season",
      id,
      {
        number: before.number,
        name: before.name,
        slug: before.slug,
        startDate: before.startDate,
        endDate: before.endDate,
        discordUrl: before.discordUrl,
        signupFormUrl: before.signupFormUrl,
        prizesText: before.prizesText,
      },
      d,
    );
    refresh(id);
    return "Season details saved.";
  });
}

export async function updateSeasonSettings(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = idOf(fd);
    const before = await prisma.season.findUniqueOrThrow({ where: { id } });
    if ((before.status === "completed" || before.status === "archived") && !isChecked(fd, "confirmCompleted")) {
      throw new Error("This season is completed. Tick the confirmation box to change its settings (standings will be recomputed).");
    }
    const settings = settingsFromForm(fd);
    await prisma.season.update({ where: { id }, data: { settingsJson: JSON.stringify(settings) } });
    await logAudit(actorOf(session), "update_settings", "Season", id, JSON.parse(before.settingsJson), settings);
    refresh(id);
    return "Settings saved. Standings recomputed.";
  });
}

export async function updateSeasonContent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = idOf(fd);
    const field = z.enum(["rulesMarkdown", "faqMarkdown"]).parse(fd.get("field"));
    const value = z.string().max(100_000).parse(fd.get("value") ?? "");
    const before = await prisma.season.findUniqueOrThrow({ where: { id } });
    await prisma.season.update({ where: { id }, data: { [field]: value } });
    await logAudit(actorOf(session), `update_${field === "rulesMarkdown" ? "rules" : "faq"}`, "Season", id, { [field]: before[field] }, { [field]: value });
    refresh(id);
    return field === "rulesMarkdown" ? "Rules saved." : "FAQ saved.";
  });
}

export async function setSeasonStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = idOf(fd);
    const status = z.enum(SEASON_STATUSES).parse(fd.get("status"));
    const season = await prisma.season.findUniqueOrThrow({ where: { id } });
    const from = season.status as SeasonStatus;
    if (!nextStatuses(from).includes(status)) throw new Error(`Cannot change status from ${from} to ${status}.`);

    let championId: number | null = season.championId;
    let note = "";
    if (status === "completed") {
      const data = await loadSeasonData(id);
      const leaders = data?.standings.filter((s) => s.rank === 1) ?? [];
      championId = leaders[0]?.playerId ?? null;
      if (leaders.length > 1) note = " Note: rank 1 is tied; the first listed player was set as champion — adjust if needed.";
      if (!championId) note = " No standings yet, so no champion was set.";
    } else if (from === "completed" && status === "active") {
      championId = null;
    }
    await prisma.season.update({ where: { id }, data: { status, championId } });
    await logAudit(
      actorOf(session),
      "status",
      "Season",
      id,
      { status: from, championId: season.championId },
      { status, championId },
    );
    refresh(id);
    return `Status set to ${status}.${note}`;
  });
}

export async function setCurrentSeason(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const session = await requireAdmin();
    const id = idOf(fd);
    const prev = await prisma.season.findFirst({ where: { isCurrent: true } });
    await prisma.$transaction([
      prisma.season.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } }),
      prisma.season.update({ where: { id }, data: { isCurrent: true } }),
    ]);
    await logAudit(actorOf(session), "set_current", "Season", id, { currentSeasonId: prev?.id ?? null }, { currentSeasonId: id });
    refresh(id);
    return "This is now the current season.";
  });
}

export async function deleteSeason(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let deleted = false;
  const res = await runAction(async () => {
    const session = await requireOwner();
    const id = idOf(fd);
    const season = await prisma.season.findUniqueOrThrow({
      where: { id },
      include: { _count: { select: { challenges: true, entries: true } } },
    });
    if (String(fd.get("confirmName") ?? "").trim() !== season.name) {
      throw new Error(`Type the season name exactly ("${season.name}") to confirm.`);
    }
    await prisma.season.delete({ where: { id } });
    const { _count, ...snapshot } = season;
    await logAudit(actorOf(session), "delete", "Season", id, { ...snapshot, counts: _count }, null);
    deleted = true;
    refresh();
  });
  if (deleted) redirect("/admin/seasons?deleted=1");
  return res;
}
