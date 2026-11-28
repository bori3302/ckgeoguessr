import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader, EmptyState, Card, Badge } from "@/components/ui";
import { parseSettings, maxPointsPerChallenge, type LeagueSettings } from "@/lib/scoring/settings";
import { fmtPts, placementPoints } from "@/lib/scoring/engine";
import { getSeasonContext, SeasonPicker, type SeasonSearchParams } from "@/components/public/season-context";
import { TieSplitCalculator } from "@/components/public/tie-split-calculator";
import { SectionNav } from "@/components/public/section-markdown";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Scoring" };

const nf = new Intl.NumberFormat("en-US");

const ordinal = (n: number) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const TIEBREAKER_TEXT: Record<LeagueSettings["tiebreakers"][number], string> = {
  totalPoints: "Total league points after drops",
  rawCounted: "Cumulative raw GeoGuessr points across counted (non-dropped) challenges",
  wins: "Most 1st-place finishes across all challenges in the season (a shared 1st counts as a win)",
};

/** Group consecutive equal table values into ranges, e.g. 11th–15th. */
function placementRows(s: LeagueSettings) {
  const rows: { label: string; position: number }[] = [];
  const t = s.placementTable;
  let i = 0;
  while (i < t.length) {
    let j = i;
    while (j + 1 < t.length && t[j + 1] === t[i]) j++;
    rows.push({ label: i === j ? ordinal(i + 1) : `${ordinal(i + 1)}–${ordinal(j + 1)}`, position: i + 1 });
    i = j + 1;
  }
  return rows;
}

const SECTIONS = [
  { id: "settings", title: "League settings" },
  { id: "placement", title: "Placement points" },
  { id: "bonuses", title: "Bonuses" },
  { id: "calculator", title: "Tie split calculator" },
  { id: "standings", title: "Standings & tiebreakers" },
];

function Section({ id, title, children, intro }: { id: string; title: string; children: ReactNode; intro?: ReactNode }) {
  return (
    <Card className="min-w-0">
      <h2 id={id} className="scroll-mt-20 text-lg font-semibold">
        {title}
      </h2>
      {intro && <p className="mt-1 mb-3 text-sm text-muted">{intro}</p>}
      <div className={intro ? "" : "mt-3"}>{children}</div>
    </Card>
  );
}

const th = "px-3 py-2 text-xs font-medium uppercase tracking-wide text-muted";
const td = "px-3 py-2 border-t border-line align-top";
const podiumColor = (p: number) => (p === 1 ? "text-gold" : p === 2 ? "text-silver" : p === 3 ? "text-bronze" : "");

export default async function ScoringPage({ searchParams }: { searchParams: SeasonSearchParams }) {
  const { season, seasons } = await getSeasonContext(searchParams);
  if (!season) {
    return (
      <>
        <PageHeader title="Scoring" />
        <EmptyState>No season has been set up yet.</EmptyState>
      </>
    );
  }
  const s = parseSettings(season.settingsJson);
  const mult = s.finaleMultiplier;
  const { fiveK, sniper, consistency } = s.bonuses;

  const settingsRows: [string, ReactNode, ReactNode?][] = [
    ["Rounds per challenge", nf.format(s.roundsPerChallenge)],
    ["Max points per round", nf.format(s.maxPointsPerRound), "GeoGuessr perfect score"],
    ["Max points per challenge", nf.format(maxPointsPerChallenge(s)), "Rounds × max per round"],
    [
      "Lowest challenges dropped per player",
      nf.format(s.dropLowest),
      s.dropLowest > 0 ? `Applies once more than ${s.dropLowest} challenges have closed` : undefined,
    ],
    ["Finale placement multiplier", `×${fmtPts(mult)}`, "Placement points only. Bonuses are not multiplied"],
    ["Finale can be dropped", s.finaleDroppable ? "Yes" : "No"],
    ["Consistency threshold", nf.format(s.consistencyThreshold), "Minimum score on every round"],
    ["Participation points", fmtPts(s.participationPoints), `Every ranked finish below ${ordinal(s.placementTable.length)}`],
    ["Challenge window", "24 hours", "Opens 12:00 AM, closes 11:59 PM Eastern Time on the challenge date"],
    ["Other players' scores visible", s.hideScoresUntilDeadline ? "After deadline" : "Live"],
  ];

  const rows = placementRows(s);

  return (
    <>
      <PageHeader
        title="Scoring"
        subtitle={
          <>
            {season.name}. How league points are earned. See the{" "}
            <Link href={`/rules?season=${season.number}`} className="text-accent underline">
              Rules
            </Link>{" "}
            for the full details.
          </>
        }
        actions={<SeasonPicker seasons={seasons} season={season} />}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_15rem] lg:items-start">
        <div className="lg:order-2 lg:sticky lg:top-20">
          <SectionNav sections={SECTIONS} />
        </div>

        <div className="min-w-0 space-y-6 lg:order-1">
          <Section id="settings" title="League settings">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={`${th} text-left`}>
                      Setting
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Value
                    </th>
                    <th scope="col" className={`${th} text-left hidden sm:table-cell`}>
                      Notes
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {settingsRows.map(([label, value, note]) => (
                    <tr key={label}>
                      <th scope="row" className={`${td} text-left font-normal`}>
                        {label}
                        {note && <div className="sm:hidden text-xs text-muted mt-0.5">{note}</div>}
                      </th>
                      <td className={`${td} text-right font-semibold tabular whitespace-nowrap`}>{value}</td>
                      <td className={`${td} hidden sm:table-cell text-muted`}>{note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            id="placement"
            title="Placement points"
            intro={
              <>
                After each deadline, everyone who played at least one round is ranked by raw total (unplayed rounds count as 0).
                The finale pays ×{fmtPts(mult)} placement points.
              </>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full max-w-md text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={`${th} text-left`}>
                      Finish
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Challenge
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Finale (×{fmtPts(mult)})
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label}>
                      <th scope="row" className={`${td} text-left font-medium`}>
                        <span className={podiumColor(r.position)}>{r.label}</span>
                      </th>
                      <td className={`${td} text-right tabular`}>{fmtPts(placementPoints(s, r.position, false))}</td>
                      <td className={`${td} text-right tabular`}>{fmtPts(placementPoints(s, r.position, true))}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className={`${td} text-left font-medium`}>
                      {ordinal(s.placementTable.length + 1)} and below{" "}
                      <span className="text-muted font-normal">(participation)</span>
                    </th>
                    <td className={`${td} text-right tabular`}>
                      {fmtPts(placementPoints(s, s.placementTable.length + 1, false))}
                    </td>
                    <td className={`${td} text-right tabular`}>
                      {fmtPts(placementPoints(s, s.placementTable.length + 1, true))}
                    </td>
                  </tr>
                  <tr>
                    <th scope="row" className={`${td} text-left font-medium`}>
                      DNF <span className="text-muted font-normal">(no rounds played)</span>
                    </th>
                    <td className={`${td} text-right tabular`}>0</td>
                    <td className={`${td} text-right tabular`}>0</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-muted">
              <strong className="text-text">Ties:</strong> players with equal raw totals share the positions they occupy and each
              gets the average of those positions&apos; points. A 2-way tie for 1st gets ({fmtPts(placementPoints(s, 1, false))} +{" "}
              {fmtPts(placementPoints(s, 2, false))}) / 2 = {fmtPts((placementPoints(s, 1, false) + placementPoints(s, 2, false)) / 2)}{" "}
              each. Try other cases in the calculator below.
            </p>
          </Section>

          <Section
            id="bonuses"
            title="Bonuses"
            intro="Earned on every challenge, the finale included. Bonuses are never multiplied. DNF and disqualified players get no bonuses."
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={`${th} text-left`}>
                      Bonus
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Points
                    </th>
                    <th scope="col" className={`${th} text-right`}>
                      Max
                    </th>
                    <th scope="col" className={`${th} text-left`}>
                      Rule
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr className={fiveK.enabled ? "" : "opacity-60"}>
                    <th scope="row" className={`${td} text-left font-medium whitespace-nowrap`}>
                      5K {!fiveK.enabled && <Badge>Off</Badge>}
                    </th>
                    <td className={`${td} text-right tabular whitespace-nowrap`}>+{fmtPts(fiveK.pointsEach)} / round</td>
                    <td className={`${td} text-right tabular`}>+{fmtPts(fiveK.maxPerChallenge)}</td>
                    <td className={td}>For each round scored exactly {nf.format(s.maxPointsPerRound)}.</td>
                  </tr>
                  <tr className={sniper.enabled ? "" : "opacity-60"}>
                    <th scope="row" className={`${td} text-left font-medium whitespace-nowrap`}>
                      Sniper {!sniper.enabled && <Badge>Off</Badge>}
                    </th>
                    <td className={`${td} text-right tabular whitespace-nowrap`}>+{fmtPts(sniper.points)}</td>
                    <td className={`${td} text-right tabular`}>+{fmtPts(sniper.points)}</td>
                    <td className={td}>
                      Find the <strong>hardest round</strong>: the round with the lowest average score of the{" "}
                      {s.roundsPerChallenge} rounds (averaged over the players who played it; if two rounds have the same average,
                      the earlier round counts). The player with the <strong>highest score on that round</strong> gets the bonus.
                      Score only, never distance. Ties split it evenly ({fmtPts(sniper.points / 2)} each for 2 players).
                    </td>
                  </tr>
                  <tr className={consistency.enabled ? "" : "opacity-60"}>
                    <th scope="row" className={`${td} text-left font-medium whitespace-nowrap`}>
                      Consistency {!consistency.enabled && <Badge>Off</Badge>}
                    </th>
                    <td className={`${td} text-right tabular whitespace-nowrap`}>+{fmtPts(consistency.points)}</td>
                    <td className={`${td} text-right tabular`}>+{fmtPts(consistency.points)}</td>
                    <td className={td}>
                      Played all {s.roundsPerChallenge} rounds and scored at least {nf.format(s.consistencyThreshold)} on every
                      round.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-muted">
              <strong className="text-text">Challenge league points</strong> = placement points
              {mult !== 1 ? ` (×${fmtPts(mult)} in the finale)` : ""} + bonus points.
            </p>
          </Section>

          <Section
            id="calculator"
            title="Tie split calculator"
            intro="Pick the positions the tied players occupy, or enter the position they tied for and how many players tied."
          >
            <TieSplitCalculator settings={s} />
          </Section>

          <Section id="standings" title="Standings & tiebreakers">
            <ol className="list-decimal pl-5 space-y-1.5 text-sm">
              {s.tiebreakers.map((k, i) => (
                <li key={k}>
                  <span className="text-muted">{i === 0 ? "Primary: " : `Tiebreaker ${i}: `}</span>
                  {TIEBREAKER_TEXT[k]}
                </li>
              ))}
              <li>
                <span className="text-muted">If still tied: </span>shared rank (shown as &ldquo;T-3&rdquo;)
              </li>
            </ol>
            {s.dropLowest > 0 && (
              <div className="mt-4 text-sm space-y-1.5">
                <h3 className="font-semibold">Drops</h3>
                <p className="text-muted">
                  Each player&apos;s {s.dropLowest} lowest challenge totals (bonuses included) are dropped. Missed challenges
                  count as 0 and are usually dropped first. On equal points the lower raw score is dropped first, then the
                  earlier challenge. Drops only start once more than {s.dropLowest} challenges have closed, and are shown as
                  &ldquo;projected&rdquo; until the season ends.
                  {s.finaleDroppable ? " The finale can be dropped." : " The finale can never be dropped."}
                </p>
              </div>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
