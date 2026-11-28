import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { getSeasons, resolveSeason } from "@/lib/league";
import { Badge, btn, Card, EmptyState, input, PageHeader } from "@/components/ui";
import { SeasonSelect } from "@/components/season-select";
import { addToRoster, savePlayer } from "@/lib/admin/player-actions";
import { ActionForm, SubmitButton } from "../../_components/action-form";
import { PlayerFields } from "./player-fields";
import { RosterRowActions } from "./roster-row-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Players" };

const STATUS_TONE = { active: "accent", withdrawn: "warn", disqualified: "danger" } as const;

export default async function PlayersAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string; q?: string; view?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const [season, seasons] = await Promise.all([resolveSeason(sp.season), getSeasons()]);
  const view = sp.view === "all" || !season ? "all" : "roster";

  const players = await prisma.player.findMany({
    where: q
      ? {
          OR: [
            { displayName: { contains: q } },
            { slug: { contains: q.toLowerCase() } },
            { geoguessrUsername: { contains: q } },
            { discordUserId: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { displayName: "asc" },
    include: { entries: { include: { season: { select: { id: true, number: true } } } }, _count: { select: { roundScores: true } } },
  });

  const rosterEntries = season
    ? players
        .map((p) => ({ p, e: p.entries.find((e) => e.seasonId === season.id) }))
        .filter((x): x is { p: (typeof players)[number]; e: NonNullable<typeof x.e> } => !!x.e)
    : [];
  const notOnRoster = season
    ? (await prisma.player.findMany({ where: { entries: { none: { seasonId: season.id } } }, orderBy: { displayName: "asc" } }))
    : [];

  const tabHref = (v: string) => {
    const p = new URLSearchParams();
    if (season) p.set("season", String(season.number));
    if (q) p.set("q", q);
    p.set("view", v);
    return `/admin/players?${p}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Players"
        subtitle="Players are global and carry across seasons. Rosters are per season."
        actions={
          <>
            <Suspense>
              {season && <SeasonSelect seasons={seasons.map((s) => ({ number: s.number, name: s.name }))} current={season.number} />}
            </Suspense>
            <Link href={`/admin/players/import${season ? `?season=${season.number}` : ""}`} className={btn.secondary}>
              Import roster
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Player views" className="flex gap-1 text-sm">
          {season && (
            <Link
              href={tabHref("roster")}
              aria-current={view === "roster" ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 ${view === "roster" ? "bg-surface-2 font-medium" : "text-muted hover:text-text"}`}
            >
              {season.name} roster ({rosterEntries.length}
              {q ? " matching" : ""})
            </Link>
          )}
          <Link
            href={tabHref("all")}
            aria-current={view === "all" ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 ${view === "all" ? "bg-surface-2 font-medium" : "text-muted hover:text-text"}`}
          >
            All players ({players.length})
          </Link>
        </nav>
        <form className="ml-auto flex w-full gap-2 sm:w-auto" role="search">
          {season && <input type="hidden" name="season" value={season.number} />}
          <input type="hidden" name="view" value={view} />
          <label htmlFor="player-q" className="sr-only">
            Search players
          </label>
          <input id="player-q" name="q" defaultValue={q} placeholder="Search name, username, Discord ID" className={`${input} sm:w-64`} />
          <button type="submit" className={btn.secondary}>
            Search
          </button>
        </form>
      </div>

      {view === "roster" && season ? (
        <>
          {rosterEntries.length === 0 ? (
            <EmptyState>{q ? "No roster players match." : "Nobody on this roster yet. Add players below or import a list."}</EmptyState>
          ) : (
            <Card className="!p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted">
                    <tr className="border-b border-line">
                      <th scope="col" className="sticky left-0 bg-surface px-3 py-2">Player</th>
                      <th scope="col" className="px-3 py-2">GeoGuessr</th>
                      <th scope="col" className="px-3 py-2">Status</th>
                      <th scope="col" className="px-3 py-2">Joined</th>
                      <th scope="col" className="px-3 py-2 text-right"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rosterEntries.map(({ p, e }) => (
                      <tr key={p.id} className="border-b border-line last:border-0">
                        <td className="sticky left-0 bg-surface px-3 py-2 whitespace-nowrap">
                          <Link href={`/admin/players/${p.id}`} className="font-medium hover:text-accent">
                            {p.displayName}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-muted">{p.geoguessrUsername ?? "–"}</td>
                        <td className="px-3 py-2">
                          <Badge tone={STATUS_TONE[e.status as keyof typeof STATUS_TONE] ?? "neutral"}>{e.status}</Badge>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-muted">{e.joinedAt.toISOString().slice(0, 10)}</td>
                        <td className="px-3 py-2">
                          <RosterRowActions
                            seasonId={season.id}
                            playerId={p.id}
                            status={e.status}
                            playerName={p.displayName}
                            seasonName={season.name}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {notOnRoster.length > 0 && (
            <Card title={`Add an existing player to ${season.name}`}>
              <ActionForm action={addToRoster} className="flex flex-wrap items-end gap-3" resetOnSuccess>
                <input type="hidden" name="seasonId" value={season.id} />
                <label className="block min-w-0 flex-1 text-sm">
                  <span className="mb-1 block font-medium">Player</span>
                  <select name="playerId" className={input} required defaultValue="">
                    <option value="" disabled>
                      Choose…
                    </option>
                    {notOnRoster.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName}
                        {p.geoguessrUsername ? ` (${p.geoguessrUsername})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <SubmitButton className={btn.primary}>Add to roster</SubmitButton>
              </ActionForm>
            </Card>
          )}
        </>
      ) : players.length === 0 ? (
        <EmptyState>{q ? "No players match." : "No players yet."}</EmptyState>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="sticky left-0 bg-surface px-3 py-2">Player</th>
                  <th scope="col" className="px-3 py-2">GeoGuessr</th>
                  <th scope="col" className="px-3 py-2">Discord ID</th>
                  <th scope="col" className="px-3 py-2">Seasons</th>
                  <th scope="col" className="px-3 py-2 text-right">Rounds</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                    <td className="sticky left-0 bg-surface px-3 py-2 whitespace-nowrap">
                      <Link href={`/admin/players/${p.id}`} className="font-medium hover:text-accent">
                        {p.displayName}
                      </Link>
                      {p.countryCode && <span className="ml-1 text-xs text-muted">{p.countryCode}</span>}
                    </td>
                    <td className="px-3 py-2 text-muted">{p.geoguessrUsername ?? "–"}</td>
                    <td className="px-3 py-2 text-muted tabular">{p.discordUserId ?? "–"}</td>
                    <td className="px-3 py-2">
                      <span className="flex flex-wrap gap-1">
                        {p.entries
                          .sort((a, b) => a.season.number - b.season.number)
                          .map((e) => (
                            <Badge key={e.id} tone={e.status === "active" ? "neutral" : "warn"}>
                              S{e.season.number}
                            </Badge>
                          ))}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular">{p._count.roundScores}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title="New player">
        <ActionForm action={savePlayer} className="space-y-4">
          <PlayerFields />
          {season && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="addToSeasonId" value={season.id} defaultChecked className="h-4 w-4" />
              Add to the {season.name} roster
            </label>
          )}
          <SubmitButton className={btn.primary}>Create player</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
