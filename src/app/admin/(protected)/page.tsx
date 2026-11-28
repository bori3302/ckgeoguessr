import Link from "next/link";
import { prisma } from "@/lib/db";
import { getCurrentSeason, loadSeasonData } from "@/lib/league";
import { fmtDate, fmtLeagueTime, todayInTz } from "@/lib/time";
import { Badge, btn, Card, EmptyState, PageHeader, Stat } from "@/components/ui";
import { STATUS_LABEL, type SeasonStatus } from "@/lib/admin/season-status";
import { ChallengeStatusBadge } from "../_components/status-badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

export default async function AdminDashboard() {
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <div>
        <PageHeader title="Dashboard" />
        <EmptyState>
          No seasons yet.{" "}
          <Link href="/admin/seasons/new" className="text-accent underline">
            Create the first season
          </Link>
          .
        </EmptyState>
      </div>
    );
  }
  const [data, recent] = await Promise.all([
    loadSeasonData(season.id),
    prisma.auditLog.findMany({ orderBy: { id: "desc" }, take: 6 }),
  ]);
  if (!data) return null;
  const today = todayInTz();
  const todays = data.challenges.find((c) => c.date === today);
  const open = data.challenges.filter((c) => c.status === "open");
  const closedCount = data.challenges.filter((c) => c.closed).length;
  const leader = data.standings[0];

  const needs = data.challenges
    .filter((c) => c.status === "closed")
    .map((c) => {
      const sum = data.summaries.get(c.id);
      const accounted = new Set((sum?.results ?? []).filter((r) => r.dq || r.roundsPlayed > 0).map((r) => r.playerId));
      const partial = (sum?.results ?? []).filter((r) => !r.dq && r.roundsPlayed > 0 && r.roundsPlayed < c.roundsCount).length;
      const missing = data.rosterIds.filter((id) => !accounted.has(id));
      return { c, scored: sum?.participants ?? 0, missing, partial };
    });
  const attention = needs.filter((n) => n.scored === 0 || n.missing.length > 0 || n.partial > 0);
  const readyToFinalize = needs.filter((n) => n.scored > 0 && n.missing.length === 0 && n.partial === 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/seasons/${season.id}`} className="font-medium text-text hover:text-accent">
              {season.name}
            </Link>
            <Badge tone="info">{STATUS_LABEL[season.status as SeasonStatus] ?? season.status}</Badge>
            <span>
              {fmtDate(season.startDate)} – {fmtDate(season.endDate)}
            </span>
          </span>
        }
        actions={
          <Link href="/admin/scores" className={btn.primary}>
            Enter scores
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Roster" value={data.rosterIds.length} hint="active players" />
        <Stat label="Challenges" value={`${closedCount}/${data.challenges.length}`} hint="closed" />
        <Stat label="Open now" value={open.length} hint={open[0] ? `#${open[0].index} until ${fmtLeagueTime(open[0].deadlineAt)}` : "none"} />
        <Stat label="Leader" value={leader && closedCount ? (data.players.get(leader.playerId)?.displayName ?? "–") : "–"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Today's challenge">
          {todays ? (
            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/admin/challenges/${todays.id}`} className="font-medium hover:text-accent">
                  #{todays.index} {todays.title}
                </Link>
                <ChallengeStatusBadge status={todays.status} />
                {todays.isFinale && <Badge tone="gold">Finale</Badge>}
              </div>
              <p className="text-muted">
                {fmtLeagueTime(todays.releaseAt)} – {fmtLeagueTime(todays.deadlineAt)}
                {todays.mapName ? ` · ${todays.mapName}` : ""}
              </p>
              {todays.url ? (
                <a href={todays.url} target="_blank" rel="noopener noreferrer" className="break-all text-accent hover:underline">
                  {todays.url}
                </a>
              ) : (
                <p className="text-warn">
                  No GeoGuessr link yet.{" "}
                  <Link href={`/admin/challenges/${todays.id}`} className="underline">
                    Add it
                  </Link>
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">No challenge scheduled for {fmtDate(today)}.</p>
          )}
        </Card>

        <Card title="Needs scores">
          {attention.length === 0 ? (
            <p className="text-sm text-muted">Every closed challenge has scores for the whole roster.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {attention.map(({ c, scored, missing, partial }) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-medium">
                    #{c.index} {c.title}
                  </span>
                  {scored === 0 ? (
                    <Badge tone="danger">no scores</Badge>
                  ) : (
                    <>
                      {missing.length > 0 && <Badge tone="warn">{missing.length} roster missing</Badge>}
                      {partial > 0 && <Badge tone="info">{partial} partial</Badge>}
                    </>
                  )}
                  <Link href={`/admin/scores?challenge=${c.id}`} className="ml-auto text-accent hover:underline">
                    Enter scores
                  </Link>
                  {missing.length > 0 && missing.length <= 8 && (
                    <span className="basis-full text-xs text-muted">
                      Missing: {missing.map((id) => data.players.get(id)?.displayName ?? id).join(", ")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {readyToFinalize.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              Complete and ready to finalize:{" "}
              {readyToFinalize.map(({ c }, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/admin/challenges/${c.id}`} className="text-accent hover:underline">
                    #{c.index}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </Card>

        <Card title="Quick links">
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/challenges?season=${season.number}`} className={btn.secondary}>
              Challenges
            </Link>
            <Link href={`/admin/players?season=${season.number}`} className={btn.secondary}>
              Roster
            </Link>
            <Link href={`/admin/players/import?season=${season.number}`} className={btn.secondary}>
              Import roster
            </Link>
            <Link href={`/admin/seasons/${season.id}`} className={btn.secondary}>
              Season settings
            </Link>
            <Link href="/admin/seasons/new" className={btn.secondary}>
              New season
            </Link>
            <Link href={`/leaderboard?season=${season.number}`} className={btn.secondary}>
              Public leaderboard
            </Link>
          </div>
        </Card>

        <Card title="Recent activity">
          {recent.length === 0 ? (
            <p className="text-sm text-muted">Nothing yet.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {recent.map((e) => (
                <li key={e.id} className="flex min-w-0 gap-2">
                  <span className="shrink-0 text-xs text-muted tabular">{fmtLeagueTime(e.at)}</span>
                  <span className="min-w-0 truncate">
                    {e.actor.replace(/\s*\(.*\)$/, "")} · {e.action} {e.entity}
                    {e.entityId ? ` ${e.entityId}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin/audit" className="mt-3 inline-block text-sm text-accent hover:underline">
            Full audit log
          </Link>
        </Card>
      </div>
    </div>
  );
}
