import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, EmptyState, Card, btn } from "@/components/ui";
import { prisma } from "@/lib/db";
import { DEFAULT_DISCORD_URL } from "@/lib/constants";
import { fmtDate } from "@/lib/time";
import { getSeasonContext, SeasonPicker, type SeasonSearchParams } from "@/components/public/season-context";
import { SeasonStatusBadge } from "@/components/public/status-badge";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Join" };

export default async function JoinPage({ searchParams }: { searchParams: SeasonSearchParams }) {
  const { season, seasons } = await getSeasonContext(searchParams);
  if (!season) {
    return (
      <>
        <PageHeader title="Join the league" />
        <EmptyState>No season has been set up yet. Check back soon.</EmptyState>
      </>
    );
  }

  const entries = await prisma.seasonEntry.findMany({
    where: { seasonId: season.id, status: "active" },
    include: { player: true },
    orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
  });
  const discord = season.discordUrl ?? DEFAULT_DISCORD_URL;
  const finished = season.status === "completed" || season.status === "archived";
  const sorted = [...entries].sort((a, b) =>
    a.player.displayName.localeCompare(b.player.displayName, undefined, { sensitivity: "base" }),
  );

  return (
    <>
      <PageHeader
        title="Join the league"
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            {season.name} · {fmtDate(season.startDate)} – {fmtDate(season.endDate)}
            <SeasonStatusBadge status={season.status} />
          </span>
        }
        actions={<SeasonPicker seasons={seasons} season={season} />}
      />

      {finished && (
        <p className="mb-6 rounded-lg border border-line bg-surface-2 p-3 text-sm text-muted">
          This season is over. The list below shows who played in it. Join the Discord to hear about the next season.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-start">
        <Card title="How to join">
          <ol className="space-y-5">
            <li className="flex gap-3">
              <StepNum n={1} />
              <div className="min-w-0">
                <h3 className="font-medium">Fill out the signup form</h3>
                <p className="text-sm text-muted mt-0.5">Tell us your GeoGuessr username so we can match your scores.</p>
                <div className="mt-2">
                  {season.signupFormUrl ? (
                    <a href={season.signupFormUrl} target="_blank" rel="noopener noreferrer" className={btn.primary}>
                      Open the signup form
                    </a>
                  ) : (
                    <span className="inline-flex rounded-md border border-dashed border-line px-3 py-2 text-sm text-muted">
                      Signup form link coming soon
                    </span>
                  )}
                </div>
              </div>
            </li>
            <li className="flex gap-3">
              <StepNum n={2} />
              <div className="min-w-0">
                <h3 className="font-medium">Join the Discord server</h3>
                <p className="text-sm text-muted mt-0.5">Daily challenge links, announcements and league chat live there.</p>
                <div className="mt-2">
                  <a
                    href={discord}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-md bg-[#5865F2] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
                  >
                    Join the Discord
                  </a>
                </div>
              </div>
            </li>
            <li className="flex gap-3">
              <StepNum n={3} />
              <div className="min-w-0">
                <h3 className="font-medium">Play each day&apos;s challenge</h3>
                <p className="text-sm text-muted mt-0.5">
                  A new 10-round challenge opens every day at 12:00 AM Eastern and closes at 11:59 PM Eastern. Find the link on
                  the{" "}
                  <Link href={`/schedule?season=${season.number}`} className="text-accent underline">
                    schedule
                  </Link>
                  . Read the{" "}
                  <Link href={`/rules?season=${season.number}`} className="text-accent underline">
                    rules
                  </Link>{" "}
                  and{" "}
                  <Link href={`/scoring?season=${season.number}`} className="text-accent underline">
                    scoring
                  </Link>{" "}
                  first.
                </p>
              </div>
            </li>
          </ol>
          <p className="mt-5 text-xs text-muted">
            Joining late is fine. Challenges before you joined count as missed (0 points), and your lowest results are dropped.
          </p>
        </Card>

        <Card
          title={
            <span className="flex items-baseline justify-between gap-2">
              <span>{finished ? "Players" : "Current signups"}</span>
              <span className="text-sm font-normal text-muted tabular">
                {entries.length} {entries.length === 1 ? "player" : "players"}
              </span>
            </span>
          }
        >
          {sorted.length === 0 ? (
            <p className="text-sm text-muted">No one has signed up yet. Be the first!</p>
          ) : (
            <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {sorted.map((e) => (
                <li key={e.id} className="min-w-0">
                  <Link
                    href={`/players/${e.player.slug}?season=${season.number}`}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2"
                  >
                    <Avatar name={e.player.displayName} url={e.player.avatarUrl} />
                    <span className="truncate">{e.player.displayName}</span>
                    {e.player.geoguessrUsername && e.player.geoguessrUsername !== e.player.displayName && (
                      <span className="truncate text-xs text-muted">{e.player.geoguessrUsername}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function StepNum({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-semibold text-accent"
    >
      {n}
    </span>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={24} height={24} className="h-6 w-6 shrink-0 rounded-full object-cover" />;
  }
  return (
    <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-medium text-muted">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
