import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { loadSeasonData } from "@/lib/league";
import { fmtPts } from "@/lib/scoring/engine";
import { fmtDate, fmtLeagueTime } from "@/lib/time";
import { Badge, Card, EmptyState, RankCell, btn } from "@/components/ui";
import { ChallengeStatusBadge, PlayerLink } from "@/components/detail/player-bits";
import { RoundAveragesChart } from "@/components/charts/round-averages-chart";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

async function findChallenge(idParam: string) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) return null;
  return prisma.challenge.findUnique({ where: { id }, include: { season: true } });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await findChallenge((await params).id);
  return c ? { title: `#${c.index} ${c.title}`, description: `${c.season.name} challenge #${c.index}` } : { title: "Challenge not found" };
}

export default async function ChallengePage({ params }: Props) {
  const found = await findChallenge((await params).id);
  if (!found) notFound();
  const data = await loadSeasonData(found.seasonId);
  if (!data) notFound();

  const { season, settings, challenges, players } = data;
  const c = challenges.find((x) => x.id === found.id)!;
  const summary = data.summaries.get(c.id);
  const pos = challenges.findIndex((x) => x.id === c.id);
  const prev = pos > 0 ? challenges[pos - 1] : null;
  const next = pos < challenges.length - 1 ? challenges[pos + 1] : null;

  const hidden = !c.closed && settings.hideScoresUntilDeadline;
  const results = summary?.results ?? [];
  const submitted = results.filter((r) => !r.dnf && !r.dq);
  const name = (id: number) => players.get(id);
  const fmtN = (v: number | null | undefined) => (v === null || v === undefined ? "–" : Math.round(v).toLocaleString("en-US"));

  const fiveKs = submitted.filter((r) => r.fiveKCount > 0).sort((a, b) => b.fiveKCount - a.fiveKCount);
  const consistent = submitted.filter((r) => r.bonusConsistency > 0 || isConsistent(r.scores, settings.consistencyThreshold));
  const showResults = c.status !== "scheduled" && !hidden;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="text-sm text-muted">
          <Link href={`/schedule?season=${season.number}`} className="hover:underline">
            {season.name}
          </Link>{" "}
          · Challenge #{c.index}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight break-words">{c.title}</h1>
          <ChallengeStatusBadge status={c.status} />
          {c.isFinale && (
            <Badge tone="gold">
              Finale · ×{settings.finaleMultiplier} placement
            </Badge>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-1 text-sm">
          <div>
            <dt className="inline text-muted">Map: </dt>
            <dd className="inline">{c.mapName ?? "TBA"}</dd>
          </div>
          <div>
            <dt className="inline text-muted">Date: </dt>
            <dd className="inline">{fmtDate(c.date)}</dd>
          </div>
          <div>
            <dt className="inline text-muted">Window: </dt>
            <dd className="inline">
              {fmtLeagueTime(c.releaseAt).replace(/ ET$/, "")} – {fmtLeagueTime(c.deadlineAt)}
            </dd>
          </div>
        </dl>
        {c.status === "open" && c.url && (
          <a href={c.url} target="_blank" rel="noopener noreferrer" className={`${btn.primary} mt-4`}>
            Play on GeoGuessr ↗
          </a>
        )}
      </div>

      {c.status === "scheduled" && (
        <EmptyState>
          This challenge opens {fmtLeagueTime(c.releaseAt)}. The link appears here and in Discord on release.
        </EmptyState>
      )}

      {c.status === "open" && hidden && (
        <Card title={`Submitted (${submitted.length})`}>
          <p className="text-sm text-muted mb-3">
            Scores are hidden until the deadline ({fmtLeagueTime(c.deadlineAt)}) to avoid spoilers.
          </p>
          {submitted.length ? (
            <ul className="flex flex-wrap gap-2">
              {submitted
                .map((r) => name(r.playerId))
                .filter((p) => !!p)
                .sort((a, b) => a!.displayName.localeCompare(b!.displayName))
                .map((p) => (
                  <li key={p!.id} className="rounded-full border border-line px-2 py-1 text-sm">
                    <PlayerLink player={p!} season={season.number} />
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nobody has submitted yet.</p>
          )}
        </Card>
      )}

      {showResults && (
        <>
          {!c.closed && (
            <p className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm">
              Live, provisional results. Placements are final after the deadline ({fmtLeagueTime(c.deadlineAt)}).
            </p>
          )}

          {results.length === 0 ? (
            <EmptyState>No scores recorded for this challenge.</EmptyState>
          ) : (
            <>
              <section className="grid gap-4 lg:grid-cols-3">
                <Card title="Sniper round" className="lg:col-span-1">
                  {summary?.sniperRound ? (
                    <div className="space-y-2 text-sm">
                      <p>
                        Round <strong>{summary.sniperRound}</strong> was the hardest (avg{" "}
                        <span className="tabular">{fmtN(summary.roundAverages[summary.sniperRound - 1])}</span>).
                      </p>
                      <p>
                        Top score: <strong className="tabular">{fmtN(summary.sniperTopScore)}</strong>
                      </p>
                      <ul className="space-y-1">
                        {summary.sniperWinnerIds.map((id) => {
                          const p = name(id);
                          return p ? (
                            <li key={id} className="flex items-center justify-between gap-2">
                              <PlayerLink player={p} season={season.number} />
                              {settings.bonuses.sniper.enabled && (
                                <span className="tabular text-muted">
                                  +{fmtPts(settings.bonuses.sniper.points / summary.sniperWinnerIds.length)}
                                </span>
                              )}
                            </li>
                          ) : null;
                        })}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-sm text-muted">No rounds played.</p>
                  )}
                </Card>
                <Card title="Average per round" className="lg:col-span-2">
                  <RoundAveragesChart
                    max={settings.maxPointsPerRound}
                    data={(summary?.roundAverages ?? []).map((avg, i) => ({
                      label: `R${i + 1}`,
                      avg,
                      sniper: summary?.sniperRound === i + 1,
                    }))}
                  />
                </Card>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-semibold">Results</h2>
                <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="bg-surface-2 text-left text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th scope="col" className="px-2 py-2 text-right w-12">Rank</th>
                        <th scope="col" className="px-2 py-2 sticky left-0 bg-surface-2">Player</th>
                        <th scope="col" className="px-2 py-2 text-right">Raw</th>
                        <th scope="col" className="px-2 py-2 text-right">Rounds</th>
                        <th scope="col" className="px-2 py-2 text-right">Place pts</th>
                        <th scope="col" className="px-2 py-2 text-right">5K</th>
                        <th scope="col" className="px-2 py-2 text-right">Sniper</th>
                        <th scope="col" className="px-2 py-2 text-right">Cons.</th>
                        <th scope="col" className="px-2 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((r) => {
                        const p = name(r.playerId);
                        const b = (x: number) => (x ? `+${fmtPts(x)}` : <span className="text-muted">–</span>);
                        return (
                          <tr key={r.playerId} className={`border-t border-line ${r.dq ? "text-muted" : ""}`}>
                            <td className="px-2 py-2 text-right">
                              <RankCell rank={r.rank} tied={r.tied} />
                            </td>
                            <td className="px-2 py-2 sticky left-0 bg-surface max-w-[200px]">
                              <div className="flex items-center gap-2">
                                {p ? <PlayerLink player={p} season={season.number} /> : `Player ${r.playerId}`}
                                {r.dq && <Badge tone="danger">DQ</Badge>}
                                {!r.dq && r.dnf && <Badge>DNF</Badge>}
                              </div>
                            </td>
                            <td className={`px-2 py-2 text-right tabular ${r.dq ? "line-through" : ""}`}>
                              {r.dnf ? "–" : r.rawTotal.toLocaleString("en-US")}
                            </td>
                            <td className="px-2 py-2 text-right tabular">
                              {r.roundsPlayed}/{c.roundsCount}
                            </td>
                            <td className="px-2 py-2 text-right tabular">{fmtPts(r.placementPoints)}</td>
                            <td className="px-2 py-2 text-right tabular">{b(r.bonus5k)}</td>
                            <td className="px-2 py-2 text-right tabular">{b(r.bonusSniper)}</td>
                            <td className="px-2 py-2 text-right tabular">{b(r.bonusConsistency)}</td>
                            <td className="px-2 py-2 text-right tabular font-semibold">{fmtPts(r.leaguePoints)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {c.isFinale && (
                  <p className="text-xs text-muted">
                    Finale: placement points ×{settings.finaleMultiplier}. Bonuses are not multiplied.
                  </p>
                )}
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-semibold">Round scores</h2>
                <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="bg-surface-2 text-xs uppercase tracking-wide text-muted">
                      <tr>
                        <th scope="col" className="px-2 py-2 text-left sticky left-0 bg-surface-2">Player</th>
                        {Array.from({ length: c.roundsCount }, (_, i) => (
                          <th
                            key={i}
                            scope="col"
                            className={`px-2 py-2 text-right ${summary?.sniperRound === i + 1 ? "text-info" : ""}`}
                          >
                            R{i + 1}
                            {summary?.sniperRound === i + 1 && <span className="sr-only"> (sniper round)</span>}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {results
                        .filter((r) => !r.dnf)
                        .map((r) => (
                          <tr key={r.playerId} className={`border-t border-line ${r.dq ? "text-muted" : ""}`}>
                            <th scope="row" className="px-2 py-1.5 text-left font-normal sticky left-0 bg-surface max-w-[160px] truncate">
                              {name(r.playerId)?.displayName ?? `Player ${r.playerId}`}
                            </th>
                            {r.scores.map((v, i) => {
                              const perfect = v !== null && v >= settings.maxPointsPerRound;
                              const low = v !== null && v < settings.consistencyThreshold;
                              const sniper = summary?.sniperRound === i + 1;
                              return (
                                <td
                                  key={i}
                                  className={`px-2 py-1.5 text-right tabular ${sniper ? "bg-info/10" : ""} ${
                                    perfect ? "text-gold font-semibold" : low ? "text-danger" : ""
                                  }`}
                                >
                                  {v === null ? "–" : v.toLocaleString("en-US")}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      <tr className="border-t-2 border-line bg-surface-2/60 font-medium">
                        <th scope="row" className="px-2 py-1.5 text-left sticky left-0 bg-surface-2">Average</th>
                        {(summary?.roundAverages ?? []).map((a, i) => (
                          <td key={i} className="px-2 py-1.5 text-right tabular">
                            {fmtN(a)}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-muted">
                  <span className="text-gold font-semibold">Gold</span> = {settings.maxPointsPerRound.toLocaleString("en-US")}{" "}
                  · <span className="text-danger">red</span> = below {settings.consistencyThreshold.toLocaleString("en-US")}{" "}
                  · <span className="text-info">shaded column</span> = sniper round
                </p>
              </section>

              <section className="grid gap-4 sm:grid-cols-2">
                <Card title={`5K rounds (${fiveKs.reduce((a, r) => a + r.fiveKCount, 0)})`}>
                  {fiveKs.length ? (
                    <ul className="space-y-1 text-sm">
                      {fiveKs.map((r) => {
                        const p = name(r.playerId);
                        return (
                          <li key={r.playerId} className="flex items-center justify-between gap-2">
                            {p ? <PlayerLink player={p} season={season.number} /> : r.playerId}
                            <span className="tabular text-muted">
                              {r.fiveKCount}× {r.bonus5k ? `(+${fmtPts(r.bonus5k)})` : ""}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">No perfect rounds.</p>
                  )}
                </Card>
                <Card title={`Consistency (all rounds ≥ ${settings.consistencyThreshold.toLocaleString("en-US")})`}>
                  {consistent.length ? (
                    <ul className="space-y-1 text-sm">
                      {consistent.map((r) => {
                        const p = name(r.playerId);
                        return (
                          <li key={r.playerId} className="flex items-center justify-between gap-2">
                            {p ? <PlayerLink player={p} season={season.number} /> : r.playerId}
                            <span className="tabular text-muted">{r.bonusConsistency ? `+${fmtPts(r.bonusConsistency)}` : ""}</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Nobody kept every round above the threshold.</p>
                  )}
                </Card>
              </section>
            </>
          )}
        </>
      )}

      <nav className="flex flex-wrap justify-between gap-3 border-t border-line pt-4 text-sm" aria-label="Other challenges">
        {prev ? (
          <Link href={`/challenges/${prev.id}`} className={btn.secondary}>
            ← #{prev.index} {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/challenges/${next.id}`} className={btn.secondary}>
            #{next.index} {next.title} →
          </Link>
        )}
      </nav>
    </div>
  );
}

function isConsistent(scores: (number | null)[], threshold: number) {
  return scores.length > 0 && scores.every((v) => v !== null && v >= threshold);
}
