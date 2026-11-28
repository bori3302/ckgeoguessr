import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { challengeStatus } from "@/lib/league";
import { fmtDate, fmtLeagueTime } from "@/lib/time";
import { Badge, btn, Card, input, PageHeader } from "@/components/ui";
import { deleteChallenge, saveChallenge, setDq, setFinalized } from "@/lib/admin/challenge-actions";
import { ActionForm, SubmitButton } from "../../../_components/action-form";
import { CheckField } from "../../../_components/fields";
import { ChallengeStatusBadge } from "../../../_components/status-badge";
import { ChallengeFields } from "../challenge-fields";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit challenge" };

export default async function ChallengeEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const c = await prisma.challenge.findUnique({
    where: { id: Number(id) || 0 },
    include: {
      season: { include: { entries: { include: { player: true } } } },
      roundScores: { select: { playerId: true, score: true } },
      participations: { include: { player: true } },
    },
  });
  if (!c) notFound();
  const status = challengeStatus(c);
  const played = new Map<number, { rounds: number; total: number }>();
  for (const r of c.roundScores) {
    const p = played.get(r.playerId) ?? { rounds: 0, total: 0 };
    p.rounds++;
    p.total += r.score;
    played.set(r.playerId, p);
  }
  const dqs = c.participations.filter((p) => p.dq);
  const dqIds = new Set(dqs.map((p) => p.playerId));
  // Candidates for DQ: roster + anyone with scores.
  const candidates = new Map<number, string>();
  for (const e of c.season.entries) candidates.set(e.playerId, e.player.displayName);
  const extraIds = [...played.keys()].filter((pid) => !candidates.has(pid));
  if (extraIds.length) {
    for (const p of await prisma.player.findMany({ where: { id: { in: extraIds } } })) candidates.set(p.id, p.displayName);
  }
  const dqOptions = [...candidates.entries()].filter(([pid]) => !dqIds.has(pid)).sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`#${c.index} ${c.title}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/challenges?season=${c.season.number}`} className="hover:text-accent">
              {c.season.name}
            </Link>
            <span>· {fmtDate(c.date)}</span>
            <ChallengeStatusBadge status={status} />
            {c.isFinale && <Badge tone="gold">Finale</Badge>}
          </span>
        }
        actions={
          <>
            <Link href={`/admin/scores?challenge=${c.id}`} className={btn.primary}>
              Enter scores
            </Link>
            <Link href={`/challenges/${c.id}`} className={btn.secondary}>
              Public page
            </Link>
          </>
        }
      />
      {sp.created && (
        <p role="status" className="text-sm text-accent">
          Challenge created.
        </p>
      )}

      <Card title="Lock">
        <p className="mb-3 text-sm text-muted">
          Opens {fmtLeagueTime(c.releaseAt)} · closes {fmtLeagueTime(c.deadlineAt)} · {played.size} player
          {played.size === 1 ? "" : "s"} with scores.{" "}
          {c.finalized
            ? "Finalized: details, scores and DQs are locked until you unlock it."
            : "Finalize once all scores are in to lock the results."}
        </p>
        <ActionForm
          action={setFinalized}
          className="flex flex-wrap items-center gap-3"
          confirm={c.finalized ? "Unlock this challenge for editing? This is recorded in the audit log." : undefined}
        >
          <input type="hidden" name="id" value={c.id} />
          <input type="hidden" name="finalized" value={c.finalized ? "0" : "1"} />
          {!c.finalized && status !== "closed" && (
            <CheckField name="force" label="Finalize before the deadline" />
          )}
          <SubmitButton className={c.finalized ? btn.secondary : btn.primary}>
            {c.finalized ? "Unlock" : "Finalize"}
          </SubmitButton>
        </ActionForm>
      </Card>

      <Card title="Details">
        {c.finalized ? (
          <p className="text-sm text-muted">Unlock the challenge to edit its details.</p>
        ) : (
          <ActionForm action={saveChallenge} className="space-y-4">
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="seasonId" value={c.seasonId} />
            <ChallengeFields challenge={c} defaults={{ index: c.index, date: c.date, roundsCount: c.roundsCount }} />
            <SubmitButton className={btn.primary}>Save challenge</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card title="Disqualifications">
        <p className="mb-3 text-sm text-muted">A DQ counts as a DNF and is excluded from the round averages (sniper).</p>
        {dqs.length > 0 ? (
          <ul className="mb-4 divide-y divide-line rounded-lg border border-line">
            {dqs.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <Link href={`/admin/players/${p.playerId}`} className="font-medium hover:text-accent">
                  {p.player.displayName}
                </Link>
                <span className="min-w-0 flex-1 text-muted">{p.dqReason || "No reason given"}</span>
                {!c.finalized && (
                  <ActionForm action={setDq} confirm={`Remove the DQ for ${p.player.displayName}?`}>
                    <input type="hidden" name="challengeId" value={c.id} />
                    <input type="hidden" name="playerId" value={p.playerId} />
                    <input type="hidden" name="dq" value="0" />
                    <SubmitButton className={`${btn.secondary} !py-1`}>Remove DQ</SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-4 text-sm">No DQs for this challenge.</p>
        )}
        {!c.finalized && dqOptions.length > 0 && (
          <ActionForm action={setDq} className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto] sm:items-end" resetOnSuccess>
            <input type="hidden" name="challengeId" value={c.id} />
            <input type="hidden" name="dq" value="1" />
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Player</span>
              <select name="playerId" className={input} required defaultValue="">
                <option value="" disabled>
                  Choose…
                </option>
                {dqOptions.map(([pid, name]) => (
                  <option key={pid} value={pid}>
                    {name}
                    {played.has(pid) ? ` (${played.get(pid)!.rounds} rounds)` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Reason</span>
              <input name="reason" className={input} required maxLength={500} placeholder="e.g. replayed the seed" />
            </label>
            <SubmitButton className={btn.danger}>Disqualify</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card title="Delete challenge" className="border-danger/40">
        {c.finalized ? (
          <p className="text-sm text-muted">Unlock the challenge before deleting it.</p>
        ) : (
          <ActionForm
            action={deleteChallenge}
            className="flex flex-wrap items-end gap-3"
            confirm="Delete this challenge and all its round scores? This cannot be undone."
          >
            <input type="hidden" name="id" value={c.id} />
            <label className="block min-w-0 flex-1 text-sm">
              <span className="mb-1 block font-medium">
                Type <code>{c.index}</code> to confirm ({c.roundScores.length} round scores will be deleted)
              </span>
              <input name="confirmIndex" className={input} autoComplete="off" required />
            </label>
            <SubmitButton className={btn.danger} pendingText="Deleting…">
              Delete
            </SubmitButton>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
