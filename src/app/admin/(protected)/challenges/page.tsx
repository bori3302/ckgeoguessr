import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { challengeStatus, getSeasons, resolveSeason } from "@/lib/league";
import { parseSettings } from "@/lib/scoring/settings";
import { addDays, fmtDate, fmtLeagueTime } from "@/lib/time";
import { Badge, btn, Card, EmptyState, PageHeader } from "@/components/ui";
import { SeasonSelect } from "@/components/season-select";
import { generateSchedule, saveChallenge } from "@/lib/admin/challenge-actions";
import { ActionForm, SubmitButton } from "../../_components/action-form";
import { CheckField, Field } from "../../_components/fields";
import { ChallengeStatusBadge } from "../../_components/status-badge";
import { ChallengeFields } from "./challenge-fields";

export const dynamic = "force-dynamic";
export const metadata = { title: "Challenges" };

export default async function ChallengesAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string; deleted?: string }>;
}) {
  const sp = await searchParams;
  const [season, seasons] = await Promise.all([resolveSeason(sp.season), getSeasons()]);
  if (!season) {
    return (
      <div>
        <PageHeader title="Challenges" />
        <EmptyState>
          No seasons yet.{" "}
          <Link href="/admin/seasons/new" className="text-accent underline">
            Create one
          </Link>{" "}
          first.
        </EmptyState>
      </div>
    );
  }
  const settings = parseSettings(season.settingsJson);
  const [challenges, rosterCount] = await Promise.all([
    prisma.challenge.findMany({
      where: { seasonId: season.id },
      orderBy: { index: "asc" },
      include: { roundScores: { select: { playerId: true } }, participations: { where: { dq: true }, select: { id: true } } },
    }),
    prisma.seasonEntry.count({ where: { seasonId: season.id, status: "active" } }),
  ]);
  const now = new Date();
  const last = challenges[challenges.length - 1];
  const nextIndex = (last?.index ?? 0) + 1;
  const nextDate = last ? addDays(last.date, 1) : season.startDate;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Challenges"
        subtitle={`${season.name} · ${challenges.length} challenges · ${rosterCount} on roster`}
        actions={
          <Suspense>
            <SeasonSelect seasons={seasons.map((s) => ({ number: s.number, name: s.name }))} current={season.number} />
          </Suspense>
        }
      />
      {sp.deleted && (
        <p role="status" className="text-sm text-accent">
          Challenge deleted.
        </p>
      )}

      {challenges.length === 0 ? (
        <EmptyState>No challenges in this season yet. Generate a schedule below.</EmptyState>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-3 py-2">#</th>
                  <th scope="col" className="px-3 py-2">Challenge</th>
                  <th scope="col" className="px-3 py-2">Date</th>
                  <th scope="col" className="px-3 py-2">Deadline</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                  <th scope="col" className="px-3 py-2 text-right">Players scored</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {challenges.map((c) => {
                  const status = challengeStatus(c, now);
                  const scored = new Set(c.roundScores.map((r) => r.playerId)).size;
                  return (
                    <tr key={c.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                      <td className="px-3 py-2 tabular">{c.index}</td>
                      <td className="px-3 py-2">
                        <Link href={`/admin/challenges/${c.id}`} className="font-medium hover:text-accent">
                          {c.title}
                        </Link>
                        <span className="ml-2 inline-flex gap-1">
                          {c.isFinale && <Badge tone="gold">Finale</Badge>}
                          {c.participations.length > 0 && <Badge tone="danger">{c.participations.length} DQ</Badge>}
                          {!c.url && <Badge tone="warn">no link</Badge>}
                        </span>
                        {c.mapName && <div className="text-xs text-muted">{c.mapName}</div>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{fmtDate(c.date)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-muted">{fmtLeagueTime(c.deadlineAt)}</td>
                      <td className="px-3 py-2">
                        <ChallengeStatusBadge status={status} />
                      </td>
                      <td className="px-3 py-2 text-right tabular">
                        <span className={status === "closed" && scored < rosterCount ? "text-warn" : ""}>
                          {scored}/{rosterCount}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Link href={`/admin/scores?challenge=${c.id}`} className="text-accent hover:underline">
                          Scores
                        </Link>
                        <span className="text-muted"> · </span>
                        <Link href={`/admin/challenges/${c.id}`} className="hover:underline">
                          Edit
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Generate schedule">
          <p className="mb-4 text-sm text-muted">
            Creates one challenge per day, each open 12:00 AM – 11:59:59 PM ET. Numbers that already exist are skipped.
          </p>
          <ActionForm action={generateSchedule} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="seasonId" value={season.id} />
            <Field label="First date (ET)" name="startDate" type="date" required defaultValue={challenges.length ? nextDate : season.startDate} />
            <Field label="How many" name="count" type="number" min={1} max={100} required defaultValue={challenges.length ? 1 : 14} />
            <Field label="First number" name="startIndex" type="number" min={1} required defaultValue={nextIndex} />
            <Field
              label="Title pattern"
              name="titlePattern"
              required
              defaultValue="Challenge #{n}"
              hint="{n} = number, {date} = date"
            />
            <div className="sm:col-span-2">
              <CheckField name="lastIsFinale" label="Mark the last one as the finale" defaultChecked={challenges.length === 0} />
            </div>
            <div className="sm:col-span-2">
              <SubmitButton className={btn.primary} pendingText="Generating…">
                Generate
              </SubmitButton>
            </div>
          </ActionForm>
        </Card>

        <Card title="Add one challenge">
          <ActionForm action={saveChallenge} className="space-y-4">
            <input type="hidden" name="seasonId" value={season.id} />
            <ChallengeFields defaults={{ index: nextIndex, date: nextDate, roundsCount: settings.roundsPerChallenge }} />
            <SubmitButton className={btn.primary}>Create challenge</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
