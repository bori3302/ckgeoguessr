import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { parseSettings } from "@/lib/scoring/settings";
import { Badge, btn, Card, PageHeader } from "@/components/ui";
import { input } from "@/components/ui";
import {
  deleteSeason,
  setCurrentSeason,
  setSeasonStatus,
  updateSeasonContent,
  updateSeasonDetails,
  updateSeasonSettings,
} from "@/lib/admin/season-actions";
import { nextStatuses, SEASON_STATUSES, STATUS_LABEL, type SeasonStatus } from "@/lib/admin/season-status";
import { ActionForm, SubmitButton } from "../../../_components/action-form";
import { CheckField } from "../../../_components/fields";
import { MarkdownEditor } from "../../../_components/markdown-editor";
import { SeasonDetailsFields } from "../season-details-fields";
import { SettingsFields } from "./settings-fields";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit season" };

export default async function SeasonEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const season = await prisma.season.findUnique({
    where: { id: Number(id) || 0 },
    include: { champion: true, _count: { select: { challenges: true, entries: true } } },
  });
  if (!season) notFound();
  const session = await getSession();
  const settings = parseSettings(season.settingsJson);
  const locked = season.status === "completed" || season.status === "archived";
  const status = season.status as SeasonStatus;
  const idx = SEASON_STATUSES.indexOf(status);

  return (
    <div className="space-y-6">
      <PageHeader
        title={season.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>Season #{season.number}</span>
            <Badge tone="info">{STATUS_LABEL[status] ?? season.status}</Badge>
            {season.isCurrent && <Badge tone="accent">current</Badge>}
            <span>
              · {season._count.challenges} challenges · {season._count.entries} on roster
            </span>
          </span>
        }
        actions={
          <>
            <Link href={`/admin/challenges?season=${season.number}`} className={btn.secondary}>
              Challenges
            </Link>
            <Link href={`/admin/players?season=${season.number}`} className={btn.secondary}>
              Roster
            </Link>
            <Link href={`/leaderboard?season=${season.number}`} className={btn.secondary}>
              Public leaderboard
            </Link>
            <a href={`/admin/seasons/${season.id}/export?format=json`} className={btn.secondary} download>
              Export JSON
            </a>
            <a href={`/admin/seasons/${season.id}/export?format=csv`} className={btn.secondary} download>
              Results CSV
            </a>
            <a href={`/admin/seasons/${season.id}/export?format=csv&table=standings`} className={btn.secondary} download>
              Standings CSV
            </a>
          </>
        }
      />
      {sp.created && (
        <p role="status" className="text-sm text-accent">
          Season created.
        </p>
      )}

      <Card title="Status">
        <ol className="mb-4 flex flex-wrap items-center gap-1 text-xs" aria-label="Season lifecycle">
          {SEASON_STATUSES.map((s, i) => (
            <li key={s} className="flex items-center gap-1">
              <span
                aria-current={s === status ? "step" : undefined}
                className={`rounded-full px-2 py-0.5 ${
                  s === status ? "bg-accent text-accent-fg" : i < idx ? "bg-surface-2 text-text" : "bg-surface-2 text-muted"
                }`}
              >
                {STATUS_LABEL[s]}
              </span>
              {i < SEASON_STATUSES.length - 1 && <span className="text-muted" aria-hidden>→</span>}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-start gap-3">
          {nextStatuses(season.status).map((to) => (
            <ActionForm
              key={to}
              action={setSeasonStatus}
              confirm={
                to === "completed"
                  ? "Complete this season? Standings are frozen and the current leader becomes champion."
                  : `Change status to ${STATUS_LABEL[to]}?`
              }
            >
              <input type="hidden" name="id" value={season.id} />
              <input type="hidden" name="status" value={to} />
              <SubmitButton className={SEASON_STATUSES.indexOf(to) > idx ? btn.primary : btn.secondary}>
                {SEASON_STATUSES.indexOf(to) > idx ? "Move to" : "Back to"} {STATUS_LABEL[to]}
              </SubmitButton>
            </ActionForm>
          ))}
          {!season.isCurrent && (
            <ActionForm action={setCurrentSeason}>
              <input type="hidden" name="id" value={season.id} />
              <SubmitButton className={btn.secondary}>Set as current season</SubmitButton>
            </ActionForm>
          )}
        </div>
        <p className="mt-3 text-sm text-muted">
          Champion: {season.champion ? <strong className="text-text">{season.champion.displayName}</strong> : "not set"}
          {" "}(set automatically from rank 1 when the season is completed).
        </p>
      </Card>

      <Card title="Details">
        <ActionForm action={updateSeasonDetails} className="space-y-4">
          <input type="hidden" name="id" value={season.id} />
          <SeasonDetailsFields season={season} />
          <SubmitButton className={btn.primary}>Save details</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="League settings">
        {locked && (
          <p role="note" className="mb-4 rounded-md border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
            This season is {season.status}. Changing its settings rewrites its final standings.
          </p>
        )}
        <ActionForm action={updateSeasonSettings} className="space-y-4">
          <input type="hidden" name="id" value={season.id} />
          <SettingsFields s={settings} />
          {locked && <CheckField name="confirmCompleted" label="I understand. Recompute this completed season." />}
          <SubmitButton className={btn.primary}>Save settings</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="Rules page">
        <ActionForm action={updateSeasonContent} className="space-y-3">
          <input type="hidden" name="id" value={season.id} />
          <input type="hidden" name="field" value="rulesMarkdown" />
          <MarkdownEditor name="value" label="Rules" defaultValue={season.rulesMarkdown} />
          <SubmitButton className={btn.primary}>Save rules</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="FAQ page">
        <ActionForm action={updateSeasonContent} className="space-y-3">
          <input type="hidden" name="id" value={season.id} />
          <input type="hidden" name="field" value="faqMarkdown" />
          <MarkdownEditor name="value" label="FAQ" defaultValue={season.faqMarkdown} />
          <SubmitButton className={btn.primary}>Save FAQ</SubmitButton>
        </ActionForm>
      </Card>

      {session?.role === "owner" && (
        <Card title="Danger zone" className="border-danger/40">
          <p className="mb-3 text-sm text-muted">
            Deleting a season permanently removes its challenges, round scores, DQs and roster entries. Players are kept.
          </p>
          <ActionForm action={deleteSeason} className="flex flex-wrap items-end gap-3" confirm="Permanently delete this season?">
            <input type="hidden" name="id" value={season.id} />
            <label className="block min-w-0 flex-1 text-sm">
              <span className="mb-1 block font-medium">
                Type <code>{season.name}</code> to confirm
              </span>
              <input className={input} name="confirmName" autoComplete="off" required />
            </label>
            <SubmitButton className={btn.danger} pendingText="Deleting…">
              Delete season
            </SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
