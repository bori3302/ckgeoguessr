import Link from "next/link";
import { Suspense } from "react";
import { requireAdminPage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { challengeStatus, getSeasons, resolveSeason, type ChallengeStatus } from "@/lib/league";
import { fmtDate, fmtLeagueTime } from "@/lib/time";
import { Badge, Card, EmptyState, PageHeader, btn } from "@/components/ui";
import { SeasonSelect } from "@/components/season-select";

export const dynamic = "force-dynamic";
export const metadata = { title: "Score entry" };

const STATUS_TONE: Record<ChallengeStatus, "neutral" | "accent" | "info" | "gold"> = {
  scheduled: "neutral",
  open: "accent",
  closed: "info",
  finalized: "gold",
};

export default async function AdminScoresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const season = await resolveSeason(sp.season);
  const seasons = await getSeasons();

  if (!season) {
    return (
      <div>
        <PageHeader title="Score entry" />
        <EmptyState>No seasons yet. Create a season first.</EmptyState>
      </div>
    );
  }

  const [challenges, counts] = await Promise.all([
    prisma.challenge.findMany({ where: { seasonId: season.id }, orderBy: { index: "asc" } }),
    prisma.roundScore.groupBy({
      by: ["challengeId", "playerId"],
      where: { challenge: { seasonId: season.id } },
    }),
  ]);
  const playersWithScores = new Map<number, number>();
  for (const c of counts) playersWithScores.set(c.challengeId, (playersWithScores.get(c.challengeId) ?? 0) + 1);

  const now = new Date();
  const rows = challenges.map((c) => ({ ...c, status: challengeStatus(c, now) }));
  const released = rows.filter((c) => c.status !== "scheduled");
  const defaultChallenge = released.length ? released[released.length - 1] : rows[0];

  return (
    <div>
      <PageHeader
        title="Score entry"
        subtitle={season.name}
        actions={
          <Suspense>
            <SeasonSelect seasons={seasons.map((s) => ({ number: s.number, name: s.name }))} current={season.number} />
          </Suspense>
        }
      />

      {rows.length === 0 ? (
        <EmptyState>This season has no challenges yet.</EmptyState>
      ) : (
        <>
          {defaultChallenge && (
            <Card className="mb-6">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0">
                  <div className="text-xs uppercase tracking-wide text-muted">
                    {released.length ? "Most recent released challenge" : "First challenge"}
                  </div>
                  <div className="font-semibold">
                    #{defaultChallenge.index} {defaultChallenge.title}
                    {defaultChallenge.isFinale && <span className="ml-2"><Badge tone="gold">Finale</Badge></span>}
                  </div>
                  <div className="text-sm text-muted">
                    {fmtDate(defaultChallenge.date)} · closes {fmtLeagueTime(defaultChallenge.deadlineAt)} ·{" "}
                    {playersWithScores.get(defaultChallenge.id) ?? 0} players with scores
                  </div>
                </div>
                <Link href={`/admin/scores/${defaultChallenge.id}`} className={`${btn.primary} ml-auto`}>
                  Enter scores
                </Link>
              </div>
            </Card>
          )}

          <Card title="All challenges">
            <div className="-mx-4 sm:-mx-5 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted">
                  <tr className="border-b border-line">
                    <th scope="col" className="px-3 py-2 font-medium">#</th>
                    <th scope="col" className="px-3 py-2 font-medium">Challenge</th>
                    <th scope="col" className="px-3 py-2 font-medium">Date</th>
                    <th scope="col" className="px-3 py-2 font-medium">Status</th>
                    <th scope="col" className="px-3 py-2 font-medium text-right">Players</th>
                    <th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr
                      key={c.id}
                      className={`border-b border-line last:border-0 ${c.id === defaultChallenge?.id ? "bg-accent/5" : ""}`}
                    >
                      <td className="px-3 py-2 tabular">{c.index}</td>
                      <td className="px-3 py-2">
                        <Link href={`/admin/scores/${c.id}`} className="font-medium hover:text-accent">
                          {c.title}
                        </Link>
                        {c.isFinale && <span className="ml-2"><Badge tone="gold">Finale</Badge></span>}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">{fmtDate(c.date)}</td>
                      <td className="px-3 py-2">
                        <Badge tone={STATUS_TONE[c.status]}>{c.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right tabular">{playersWithScores.get(c.id) ?? 0}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Link href={`/admin/scores/${c.id}`} className="text-accent hover:underline">
                          {c.finalized ? "View" : "Edit"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
