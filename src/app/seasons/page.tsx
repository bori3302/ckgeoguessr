import Link from "next/link";
import type { Metadata } from "next";
import { getSeasons, loadSeasonData } from "@/lib/league";
import { fmtPts } from "@/lib/scoring/engine";
import { fmtDate } from "@/lib/time";
import { Badge, EmptyState, PageHeader, RankCell } from "@/components/ui";
import { PlayerLink, SeasonStatusBadge, isSeasonComplete } from "@/components/detail/player-bits";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Seasons", description: "Every league season with its champion and podium." };

export default async function SeasonsPage() {
  const seasons = (await getSeasons()).filter((s) => s.status !== "draft");
  const rows = await Promise.all(
    seasons.map(async (s) => {
      const data = await loadSeasonData(s.id);
      return { s, data };
    }),
  );

  return (
    <div>
      <PageHeader title="Seasons" subtitle="Every season of the league, with champions and podiums." />
      {rows.length === 0 ? (
        <EmptyState>No seasons yet.</EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map(({ s, data }) => {
            const complete = isSeasonComplete(s.status);
            const closed = data?.challenges.filter((c) => c.closed).length ?? 0;
            const podium = complete ? (data?.standings ?? []).filter((x) => x.rank <= 3).slice(0, 5) : [];
            const leader = !complete && closed > 0 ? data?.standings[0] : undefined;
            const championId = complete ? (s.championId ?? podium.find((x) => x.rank === 1)?.playerId) : undefined;
            return (
              <li key={s.id} className="rounded-xl border border-line bg-surface p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0">
                    <div className="text-xs uppercase tracking-wide text-muted">Season {s.number}</div>
                    <h2 className="text-lg font-semibold break-words">{s.name}</h2>
                  </div>
                  <div className="ml-auto flex gap-1">
                    {s.isCurrent && <Badge tone="accent">Current</Badge>}
                    <SeasonStatusBadge status={s.status} />
                  </div>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Dates</dt>
                    <dd>
                      {fmtDate(s.startDate).replace(/^\w+, /, "")} – {fmtDate(s.endDate).replace(/^\w+, /, "")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Players</dt>
                    <dd className="tabular">{data?.standings.length ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Challenges</dt>
                    <dd className="tabular">
                      {complete ? (data?.challenges.length ?? 0) : `${closed}/${data?.challenges.length ?? 0}`}
                    </dd>
                  </div>
                </dl>

                {complete && podium.length > 0 && data && (
                  <ol className="space-y-1.5 text-sm" aria-label="Podium">
                    {podium.map((st) => {
                      const p = data.players.get(st.playerId);
                      return (
                        <li key={st.playerId} className="flex items-center gap-2">
                          <span className="w-8 text-right">
                            <RankCell rank={st.rank} tied={st.tied} />
                          </span>
                          {p && <PlayerLink player={p} season={s.number} />}
                          {st.playerId === championId && <span aria-label="Champion">🏆</span>}
                          <span className="ml-auto tabular text-muted">{fmtPts(st.totalPoints)} pts</span>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {leader && data && data.players.get(leader.playerId) && (
                  <p className="text-sm text-muted flex flex-wrap items-center gap-2">
                    Leader:
                    <PlayerLink player={data.players.get(leader.playerId)!} season={s.number} />
                    <span className="tabular">{fmtPts(leader.totalPoints)} pts</span>
                  </p>
                )}

                <div className="mt-auto flex flex-wrap gap-3 text-sm">
                  <Link href={`/leaderboard?season=${s.number}`} className="text-accent hover:underline">
                    Leaderboard →
                  </Link>
                  <Link href={`/schedule?season=${s.number}`} className="text-accent hover:underline">
                    Schedule →
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
