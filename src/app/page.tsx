import Link from "next/link";
import { Card, EmptyState, RankCell, btn } from "@/components/ui";
import { getCurrentSeason, loadSeasonData, type ChallengeView } from "@/lib/league";
import { fmtPts } from "@/lib/scoring/engine";
import { DEFAULT_DISCORD_URL, LEAGUE_NAME } from "@/lib/constants";
import { fmtDate, fmtLeagueTime, todayInTz } from "@/lib/time";
import { Countdown } from "@/components/public/countdown";
import { ChallengeStatusBadge, SeasonStatusBadge } from "@/components/public/status-badge";

export const dynamic = "force-dynamic";

const nf = new Intl.NumberFormat("en-US");

function dayDiff(a: string, b: string): number {
  const toUtc = (d: string) => {
    const [y, m, dd] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86400000);
}

export default async function HomePage() {
  const season = await getCurrentSeason();
  if (!season) {
    return (
      <div className="space-y-6">
        <Hero title={LEAGUE_NAME} subtitle="An asynchronous GeoGuessr challenge league." />
        <EmptyState>No season has been set up yet. Join the Discord to hear when the first one starts.</EmptyState>
        <Ctas discordUrl={DEFAULT_DISCORD_URL} />
      </div>
    );
  }

  const now = new Date();
  const data = await loadSeasonData(season.id, now);
  if (!data) return <EmptyState>Season not found.</EmptyState>;
  const { challenges, summaries, standings, players, previousRanks } = data;
  const q = `?season=${season.number}`;
  const discordUrl = season.discordUrl ?? DEFAULT_DISCORD_URL;

  const today = todayInTz(now);
  const totalDays = dayDiff(season.startDate, season.endDate) + 1;
  const dayNum = dayDiff(season.startDate, today) + 1;
  const ended = season.status === "completed" || season.status === "archived" || dayNum > totalDays;
  const phase: "pre" | "live" | "post" = ended ? "post" : dayNum < 1 ? "pre" : "live";

  const todays = challenges.find((c) => c.date === today) ?? null;
  const openNow = challenges.find((c) => c.status === "open") ?? null;
  const featured: ChallengeView | null = openNow ?? todays;
  const next = challenges.find((c) => c.status === "scheduled") ?? null;
  const closed = challenges.filter((c) => c.closed);
  const lastClosed = closed.length ? closed[closed.length - 1] : null;
  const lastSummary = lastClosed ? summaries.get(lastClosed.id) : undefined;
  const top5 = closed.length ? standings.slice(0, 5) : [];
  const name = (id: number) => players.get(id)?.displayName ?? "Unknown";
  const slug = (id: number) => players.get(id)?.slug;
  const champion =
    phase === "post" && closed.length
      ? (season.championId ? players.get(season.championId) : null) ?? players.get(standings[0]?.playerId ?? -1) ?? null
      : null;

  return (
    <div className="space-y-6">
      {/* Season banner */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{LEAGUE_NAME}</span>
          <SeasonStatusBadge status={season.status} />
        </div>
        <h1 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight">{season.name}</h1>
        <p className="mt-2 text-muted">
          {fmtDate(season.startDate)} – {fmtDate(season.endDate)} · {challenges.length} daily challenges
          {phase === "live" && (
            <>
              {" "}
              · <span className="text-text font-medium">Day {dayNum} of {totalDays}</span>
            </>
          )}
          {phase === "pre" && (
            <>
              {" "}
              · <span className="text-text font-medium">Starts in {1 - dayNum} {1 - dayNum === 1 ? "day" : "days"}</span>
            </>
          )}
        </p>
        {phase === "live" && totalDays > 0 && (
          <div
            className="mt-4 h-2 w-full overflow-hidden rounded-full bg-surface-2"
            role="progressbar"
            aria-label="Season progress"
            aria-valuemin={0}
            aria-valuemax={totalDays}
            aria-valuenow={dayNum}
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (dayNum / totalDays) * 100)}%` }} />
          </div>
        )}
        <div className="mt-5">
          <Ctas discordUrl={discordUrl} joinOpen={phase !== "post"} />
        </div>
      </section>

      {phase === "post" && (
        <Card>
          <div className="text-sm text-muted">Season complete</div>
          {champion ? (
            <p className="mt-1 text-lg">
              Champion:{" "}
              <Link href={`/players/${champion.slug}${q}`} className="font-semibold text-gold hover:underline">
                {champion.displayName}
              </Link>
            </p>
          ) : (
            <p className="mt-1">Final standings are below.</p>
          )}
          <Link href={`/leaderboard${q}`} className="mt-2 inline-block text-sm text-accent underline">
            Final standings
          </Link>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Today's challenge */}
        {phase !== "post" && (
          <Card title={featured ? (featured.date === today ? "Today's challenge" : "Open challenge") : "Next challenge"}>
            {featured ? (
              <ChallengeCard c={featured} />
            ) : next ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">
                    #{next.index} · {next.title}
                  </span>
                  <ChallengeStatusBadge status={next.status} />
                </div>
                <p className="text-sm text-muted">Opens {fmtLeagueTime(next.releaseAt)}</p>
                <p className="text-sm">
                  <span className="text-muted">Opens in </span>
                  <span className="font-semibold">
                    <Countdown target={next.releaseAt.toISOString()} fallback={fmtLeagueTime(next.releaseAt)} doneLabel="now" />
                  </span>
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted">No challenge scheduled for today.</p>
            )}
            <Link href={`/schedule${q}`} className="mt-4 inline-block text-sm text-accent underline">
              Full schedule
            </Link>
          </Card>
        )}

        {/* Latest results */}
        <Card title={lastClosed ? `Latest results · #${lastClosed.index} ${lastClosed.title}` : "Latest results"}>
          {lastClosed && lastSummary && lastSummary.participants > 0 ? (
            <>
              <ol className="space-y-2">
                {lastSummary.results
                  .filter((r) => r.rank !== null && r.rank <= 3)
                  .map((r) => (
                    <li key={r.playerId} className="flex items-center gap-3">
                      <span className="w-8 shrink-0 text-center">
                        <RankCell rank={r.rank} tied={r.tied} />
                      </span>
                      <PlayerLink slug={slug(r.playerId)} q={q} className="min-w-0 flex-1 truncate font-medium">
                        {name(r.playerId)}
                      </PlayerLink>
                      <span className="text-sm text-muted tabular">{nf.format(r.rawTotal)}</span>
                      <span className="w-16 text-right text-sm font-semibold tabular">{fmtPts(r.leaguePoints)} pts</span>
                    </li>
                  ))}
              </ol>
              {lastSummary.sniperRound !== null && lastSummary.sniperWinnerIds.length > 0 && (
                <p className="mt-4 border-t border-line pt-3 text-sm">
                  <span className="text-muted">Sniper (round {lastSummary.sniperRound}, the hardest): </span>
                  {lastSummary.sniperWinnerIds.map((id, i) => (
                    <span key={id}>
                      {i > 0 && ", "}
                      <PlayerLink slug={slug(id)} q={q} className="font-medium">
                        {name(id)}
                      </PlayerLink>
                    </span>
                  ))}
                  {lastSummary.sniperTopScore !== null && (
                    <span className="text-muted tabular"> with {nf.format(lastSummary.sniperTopScore)}</span>
                  )}
                </p>
              )}
              <Link href={`/challenges/${lastClosed.id}`} className="mt-4 inline-block text-sm text-accent underline">
                Full results
              </Link>
            </>
          ) : lastClosed ? (
            <p className="text-sm text-muted">No scores have been entered for this challenge yet.</p>
          ) : (
            <p className="text-sm text-muted">Results appear here after the first challenge closes at 11:59 PM ET.</p>
          )}
        </Card>
      </div>

      {/* Top 5 standings */}
      <Card
        title={
          <span className="flex items-baseline justify-between gap-2">
            <span>{phase === "post" ? "Final standings" : "Standings"}</span>
            {closed.length > 0 && (
              <span className="text-xs font-normal text-muted">
                after {closed.length} of {challenges.length} challenges
              </span>
            )}
          </span>
        }
      >
        {top5.length === 0 ? (
          <p className="text-sm text-muted">Standings appear once the first challenge closes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="px-2 py-2 font-medium w-14">
                    Rank
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium">
                    Player
                  </th>
                  <th scope="col" className="px-2 py-2 font-medium text-right">
                    Points
                  </th>
                  <th scope="col" className="hidden px-2 py-2 font-medium text-right sm:table-cell">
                    Wins
                  </th>
                  <th scope="col" className="hidden px-2 py-2 font-medium text-right sm:table-cell">
                    Played
                  </th>
                </tr>
              </thead>
              <tbody>
                {top5.map((st) => {
                  const prev = previousRanks.get(st.playerId);
                  const move = prev !== undefined ? prev - st.rank : 0;
                  return (
                    <tr key={st.playerId} className="border-t border-line">
                      <td className="px-2 py-2 whitespace-nowrap">
                        <RankCell rank={st.rank} tied={st.tied} />
                        {move !== 0 && (
                          <span className={`ml-1 text-xs ${move > 0 ? "text-accent" : "text-danger"}`}>
                            <span aria-hidden>{move > 0 ? "▲" : "▼"}</span>
                            <span className="sr-only">{move > 0 ? "up" : "down"}</span>
                            {Math.abs(move)}
                          </span>
                        )}
                      </td>
                      <td className="max-w-0 px-2 py-2">
                        <PlayerLink slug={slug(st.playerId)} q={q} className="block truncate font-medium">
                          {name(st.playerId)}
                        </PlayerLink>
                      </td>
                      <td className="px-2 py-2 text-right font-semibold tabular">{fmtPts(st.totalPoints)}</td>
                      <td className="hidden px-2 py-2 text-right tabular sm:table-cell">{st.wins}</td>
                      <td className="hidden px-2 py-2 text-right tabular sm:table-cell">
                        {st.played}/{st.closedChallenges}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Link href={`/leaderboard${q}`} className="mt-4 inline-block text-sm text-accent underline">
          Full leaderboard
        </Link>
      </Card>
    </div>
  );
}

function ChallengeCard({ c }: { c: ChallengeView }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-semibold">
          #{c.index} · {c.title}
        </span>
        {c.isFinale && <span className="rounded-full bg-gold/15 px-2 py-0.5 text-xs font-medium text-gold">Finale</span>}
        <ChallengeStatusBadge status={c.status} />
      </div>
      {c.mapName && <p className="text-sm text-muted">Map: {c.mapName}</p>}
      {c.status === "open" ? (
        <>
          <p className="text-sm">
            <span className="text-muted">Closes in </span>
            <span className="text-xl font-bold">
              <Countdown target={c.deadlineAt.toISOString()} fallback={fmtLeagueTime(c.deadlineAt)} />
            </span>
          </p>
          <p className="text-xs text-muted">Deadline: {fmtLeagueTime(c.deadlineAt)}</p>
          {c.url ? (
            <a href={c.url} target="_blank" rel="noopener noreferrer" className={btn.primary}>
              Play on GeoGuessr
            </a>
          ) : (
            <span className="inline-flex rounded-md border border-dashed border-line px-3 py-2 text-sm text-muted">
              Link coming soon
            </span>
          )}
        </>
      ) : c.status === "scheduled" ? (
        <p className="text-sm">
          <span className="text-muted">Opens in </span>
          <span className="font-semibold">
            <Countdown target={c.releaseAt.toISOString()} fallback={fmtLeagueTime(c.releaseAt)} doneLabel="now" />
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted">
          Closed {fmtLeagueTime(c.deadlineAt)}.{" "}
          <Link href={`/challenges/${c.id}`} className="text-accent underline">
            See results
          </Link>
        </p>
      )}
    </div>
  );
}

function PlayerLink({ slug, q, className, children }: { slug?: string; q: string; className?: string; children: React.ReactNode }) {
  if (!slug) return <span className={className}>{children}</span>;
  return (
    <Link href={`/players/${slug}${q}`} className={`${className ?? ""} hover:underline`}>
      {children}
    </Link>
  );
}

function Hero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
      <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted">{subtitle}</p>
    </section>
  );
}

function Ctas({ discordUrl, joinOpen = true }: { discordUrl: string; joinOpen?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {joinOpen && (
        <Link href="/join" className={btn.primary}>
          Join the league
        </Link>
      )}
      <a
        href={discordUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center rounded-md bg-[#5865F2] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        Join the Discord
      </a>
      <Link href="/rules" className={btn.secondary}>
        Rules
      </Link>
    </div>
  );
}
