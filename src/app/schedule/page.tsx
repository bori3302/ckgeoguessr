import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, EmptyState, Badge } from "@/components/ui";
import { prisma } from "@/lib/db";
import { challengeStatus, isClosedStatus } from "@/lib/league";
import { LEAGUE_TZ, fmtDate, fmtLeagueTime, todayInTz } from "@/lib/time";
import { getSeasonContext, SeasonPicker, type SeasonSearchParams } from "@/components/public/season-context";
import { ChallengeStatusBadge } from "@/components/public/status-badge";
import { Countdown } from "@/components/public/countdown";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Schedule" };

const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: LEAGUE_TZ, hour: "numeric", minute: "2-digit" });

/** "12:00 AM – 11:59 PM ET", or full dates when the window spans days. */
function windowText(date: string, releaseAt: Date, deadlineAt: Date): string {
  const sameDay = todayInTz(releaseAt) === date && todayInTz(deadlineAt) === date;
  if (sameDay) return `${timeFmt.format(releaseAt)} – ${timeFmt.format(deadlineAt)} ET`;
  return `${fmtLeagueTime(releaseAt).replace(/ ET$/, "")} – ${fmtLeagueTime(deadlineAt)}`;
}

export default async function SchedulePage({ searchParams }: { searchParams: SeasonSearchParams }) {
  const { season, seasons } = await getSeasonContext(searchParams);
  if (!season) {
    return (
      <>
        <PageHeader title="Schedule" />
        <EmptyState>No season has been set up yet.</EmptyState>
      </>
    );
  }

  const now = new Date();
  const today = todayInTz(now);
  const challenges = (await prisma.challenge.findMany({ where: { seasonId: season.id }, orderBy: { index: "asc" } })).map(
    (c) => ({ ...c, status: challengeStatus(c, now) }),
  );
  const open = challenges.filter((c) => c.status === "open");

  return (
    <>
      <PageHeader
        title="Schedule"
        subtitle={
          <>
            {season.name} · {challenges.length} challenges, each open for 24 hours (12:00 AM – 11:59 PM Eastern Time).
          </>
        }
        actions={<SeasonPicker seasons={seasons} season={season} />}
      />

      {open.map((c) => (
        <div
          key={c.id}
          className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-accent/40 bg-accent/10 p-4"
        >
          <div className="min-w-0">
            <div className="text-sm text-muted">Open now</div>
            <div className="font-semibold">
              #{c.index} · {c.title}
            </div>
          </div>
          <div className="text-sm">
            <span className="text-muted">Closes in </span>
            <span className="font-semibold">
              <Countdown target={c.deadlineAt.toISOString()} fallback={fmtLeagueTime(c.deadlineAt)} />
            </span>
          </div>
          <div className="sm:ml-auto">
            {c.url ? (
              <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-md bg-accent px-3.5 py-2 text-sm font-medium text-accent-fg hover:bg-accent-strong">
                Play on GeoGuessr
              </a>
            ) : (
              <span className="text-sm text-muted">Link coming soon</span>
            )}
          </div>
        </div>
      ))}

      {challenges.length === 0 ? (
        <EmptyState>The schedule for this season hasn&apos;t been posted yet.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="sr-only">Challenge schedule for {season.name}</caption>
            <thead className="bg-surface-2/60">
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th scope="col" className="px-3 py-2.5 font-medium w-12">
                  #
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Date
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Challenge
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Window
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  <span className="sr-only">Links</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {challenges.map((c) => {
                const isToday = c.date === today;
                const closed = isClosedStatus(c.status);
                const rowTone = c.isFinale ? "bg-gold/10" : isToday ? "bg-accent/10" : "";
                return (
                  <tr
                    key={c.id}
                    className={`border-t border-line ${rowTone}`}
                    aria-current={isToday ? "date" : undefined}
                  >
                    <td className={`px-3 py-2.5 tabular font-semibold ${isToday ? "border-l-4 border-l-accent" : ""}`}>
                      {c.index}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {fmtDate(c.date)}
                      {isToday && (
                        <span className="ml-2">
                          <Badge tone="accent">Today</Badge>
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{c.title}</span>
                        {c.isFinale && <Badge tone="gold">Finale</Badge>}
                      </div>
                      {c.mapName && <div className="text-xs text-muted">{c.mapName}</div>}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-muted tabular">
                      {windowText(c.date, c.releaseAt, c.deadlineAt)}
                    </td>
                    <td className="px-3 py-2.5">
                      <ChallengeStatusBadge status={c.status} />
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        {c.status !== "scheduled" && c.url ? (
                          <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-accent underline">
                            Play<span className="sr-only"> challenge {c.index} on GeoGuessr</span>
                          </a>
                        ) : c.status === "scheduled" ? (
                          <span className="text-xs text-muted">Link on {fmtDate(c.date).replace(/^\w+, /, "")}</span>
                        ) : c.status === "open" ? (
                          <span className="text-xs text-muted">Link coming soon</span>
                        ) : null}
                        {closed && (
                          <Link href={`/challenges/${c.id}`} className="text-accent underline">
                            Results<span className="sr-only"> for challenge {c.index}</span>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">All times are Eastern Time (America/New_York). Links appear when each challenge opens.</p>
    </>
  );
}
