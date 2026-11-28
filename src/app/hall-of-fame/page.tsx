import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { loadSeasonData, type SeasonData } from "@/lib/league";
import { fmtPts } from "@/lib/scoring/engine";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { PlayerLink } from "@/components/detail/player-bits";
import { buildHallOfFame, type RecordEntry } from "@/components/detail/compute";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hall of Fame", description: "Champions and all-time league records." };

export default async function HallOfFamePage() {
  const seasons = await prisma.season.findMany({ where: { status: { not: "draft" } }, orderBy: { number: "asc" } });
  const datas: SeasonData[] = [];
  for (const s of seasons) {
    const d = await loadSeasonData(s.id);
    if (d) datas.push(d);
  }
  const hof = buildHallOfFame(datas);

  const RecordList = ({ entries, unit, fmt }: { entries: RecordEntry[]; unit: string; fmt?: (v: number) => string }) =>
    entries.length === 0 ? (
      <p className="text-sm text-muted">No record yet.</p>
    ) : (
      <ol className="space-y-2 text-sm">
        {entries.map((e, i) => {
          const p = hof.players.get(e.playerId);
          const rank = 1 + entries.filter((x) => x.value > e.value).length;
          const lead = rank === 1;
          return (
            <li key={`${e.playerId}-${i}`} className="flex items-start gap-2">
              <span className={`w-5 shrink-0 text-right tabular ${lead ? "text-gold font-semibold" : "text-muted"}`}>
                {rank}
              </span>
              <div className="min-w-0 flex-1">
                {p ? <PlayerLink player={p} /> : <span>Player {e.playerId}</span>}
                {e.detail && (
                  <div className="text-xs text-muted truncate">
                    {e.href ? (
                      <Link href={e.href} className="hover:underline">
                        {e.detail}
                      </Link>
                    ) : (
                      e.detail
                    )}
                  </div>
                )}
              </div>
              <span className={`tabular whitespace-nowrap ${lead ? "font-semibold" : ""}`}>
                {fmt ? fmt(e.value) : e.value.toLocaleString("en-US")} <span className="text-muted text-xs">{unit}</span>
              </span>
            </li>
          );
        })}
      </ol>
    );

  return (
    <div className="space-y-8">
      <PageHeader title="Hall of Fame" subtitle="Champions and all-time records across every season." />

      {datas.length === 0 || hof.closedChallenges === 0 ? (
        <EmptyState>
          No records yet. They appear here once the first challenge closes.
        </EmptyState>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Champions</h2>
        {hof.champions.length === 0 ? (
          <EmptyState>No season has been completed yet. The first champion will be crowned here.</EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {hof.champions.map((c) => {
              const p = c.playerId !== null ? hof.players.get(c.playerId) : undefined;
              return (
                <li key={c.seasonNumber} className="rounded-xl border border-gold/40 bg-gold/5 p-4">
                  <div className="text-xs uppercase tracking-wide text-muted">
                    <Link href={`/leaderboard?season=${c.seasonNumber}`} className="hover:underline">
                      {c.seasonName}
                    </Link>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span aria-hidden="true">🏆</span>
                    {p ? <PlayerLink player={p} season={c.seasonNumber} /> : <span className="text-muted">No champion</span>}
                    {c.points !== null && <span className="ml-auto tabular text-sm text-muted">{fmtPts(c.points)} pts</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {hof.closedChallenges > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">All-time records</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card title="Most titles">
              <RecordList entries={hof.titles} unit="titles" />
            </Card>
            <Card title="Most challenge wins">
              <RecordList entries={hof.wins} unit="wins" />
            </Card>
            <Card title="Most podiums">
              <RecordList entries={hof.podiums} unit="podiums" />
            </Card>
            <Card title="Highest single-challenge score">
              <RecordList entries={hof.bestRaw} unit="pts" />
            </Card>
            <Card title="Most 5K rounds">
              <RecordList entries={hof.fiveKs} unit="5Ks" />
            </Card>
            <Card title="Most sniper points">
              <RecordList entries={hof.sniper} unit="pts" fmt={fmtPts} />
            </Card>
            <Card title="Most consistency bonuses">
              <RecordList entries={hof.consistency} unit="bonuses" />
            </Card>
            <Card title="Longest podium streak">
              <RecordList entries={hof.podiumStreak} unit="in a row" />
            </Card>
          </div>
          <p className="text-xs text-muted">
            Records count closed challenges only. A podium streak is consecutive league challenges finished in the top
            3; missing a challenge ends the streak.
          </p>
        </section>
      )}
    </div>
  );
}
