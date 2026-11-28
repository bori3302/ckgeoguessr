import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { Badge, btn, Card, input, PageHeader } from "@/components/ui";
import { addToRoster, mergePlayers, savePlayer } from "@/lib/admin/player-actions";
import { ActionForm, SubmitButton } from "../../../_components/action-form";
import { PlayerFields } from "../player-fields";
import { ENTRY_STATUSES, RosterRowActions } from "../roster-row-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit player" };

export default async function PlayerEditPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; merged?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const player = await prisma.player.findUnique({
    where: { id: Number(id) || 0 },
    include: {
      entries: { include: { season: true }, orderBy: { season: { number: "desc" } } },
      participations: { where: { dq: true }, include: { challenge: { include: { season: true } } } },
      championOf: true,
    },
  });
  if (!player) notFound();
  const [seasons, others, scoreCounts] = await Promise.all([
    prisma.season.findMany({ orderBy: { number: "desc" } }),
    prisma.player.findMany({ where: { id: { not: player.id } }, orderBy: { displayName: "asc" } }),
    prisma.roundScore.groupBy({ by: ["challengeId"], where: { playerId: player.id }, _count: true }),
  ]);
  const challengeIds = scoreCounts.map((s) => s.challengeId);
  const playedChallenges = challengeIds.length
    ? await prisma.challenge.findMany({ where: { id: { in: challengeIds } }, select: { seasonId: true } })
    : [];
  const playedBySeason = new Map<number, number>();
  for (const c of playedChallenges) playedBySeason.set(c.seasonId, (playedBySeason.get(c.seasonId) ?? 0) + 1);
  const joined = new Set(player.entries.map((e) => e.seasonId));
  const joinable = seasons.filter((s) => !joined.has(s.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title={player.displayName}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>/players/{player.slug}</span>
            {player.championOf.map((s) => (
              <Badge key={s.id} tone="gold">
                Champion S{s.number}
              </Badge>
            ))}
          </span>
        }
        actions={
          <>
            <Link href="/admin/players?view=all" className={btn.secondary}>
              All players
            </Link>
            <Link href={`/players/${player.slug}`} className={btn.secondary}>
              Public page
            </Link>
          </>
        }
      />
      {(sp.created || sp.merged) && (
        <p role="status" className="text-sm text-accent">
          {sp.created ? "Player created." : "Players merged."}
        </p>
      )}

      <Card title="Profile">
        <ActionForm action={savePlayer} className="space-y-4">
          <input type="hidden" name="id" value={player.id} />
          <PlayerFields player={player} />
          <SubmitButton className={btn.primary}>Save player</SubmitButton>
        </ActionForm>
      </Card>

      <Card title="Seasons">
        {player.entries.length === 0 ? (
          <p className="mb-4 text-sm text-muted">Not on any season roster.</p>
        ) : (
          <div className="mb-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-3 py-2">Season</th>
                  <th scope="col" className="px-3 py-2 text-right">Challenges with scores</th>
                  <th scope="col" className="px-3 py-2 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {player.entries.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Link href={`/admin/players?season=${e.season.number}`} className="hover:text-accent">
                        {e.season.name}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right tabular">{playedBySeason.get(e.seasonId) ?? 0}</td>
                    <td className="px-3 py-2">
                      <RosterRowActions
                        seasonId={e.seasonId}
                        playerId={player.id}
                        status={e.status}
                        playerName={player.displayName}
                        seasonName={e.season.name}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {joinable.length > 0 && (
          <ActionForm action={addToRoster} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="playerId" value={player.id} />
            <label className="block min-w-0 flex-1 text-sm">
              <span className="mb-1 block font-medium">Add to season</span>
              <select name="seasonId" className={input} required>
                {joinable.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Status</span>
              <select name="status" className={input} defaultValue="active">
                {ENTRY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <SubmitButton className={btn.primary}>Add</SubmitButton>
          </ActionForm>
        )}
      </Card>

      {player.participations.length > 0 && (
        <Card title="Challenge DQs">
          <ul className="space-y-1 text-sm">
            {player.participations.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/challenges/${p.challengeId}`} className="hover:text-accent">
                  S{p.challenge.season.number} #{p.challenge.index} {p.challenge.title}
                </Link>{" "}
                <span className="text-muted">— {p.dqReason || "no reason"}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {others.length > 0 && (
        <Card title="Merge a duplicate into this player">
          <p className="mb-3 text-sm text-muted">
            Moves the other player&apos;s round scores, roster entries, DQs and titles to <strong>{player.displayName}</strong>, then
            deletes the other player. Where both have a row for the same round, season or challenge, {player.displayName}&apos;s row
            is kept.
          </p>
          <ActionForm
            action={mergePlayers}
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            confirm="Merge these players? This cannot be undone."
          >
            <input type="hidden" name="keepId" value={player.id} />
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Duplicate to remove</span>
              <select name="removeId" className={input} required defaultValue="">
                <option value="" disabled>
                  Choose…
                </option>
                {others.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.displayName}
                    {o.geoguessrUsername ? ` (${o.geoguessrUsername})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Type the duplicate&apos;s name to confirm</span>
              <input name="confirm" className={input} autoComplete="off" required />
            </label>
            <SubmitButton className={btn.danger} pendingText="Merging…">
              Merge
            </SubmitButton>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
