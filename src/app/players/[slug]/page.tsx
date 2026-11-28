import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Player } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPublicSeasons, loadSeasonData, resolvePublicSeason, getPlayerCareer } from "@/lib/league";
import { SeasonSelect } from "@/components/season-select";
import { Avatar, flagEmoji } from "@/components/detail/player-bits";
import { PlayerSeasonView } from "@/components/detail/player-season";
import { PlayerCareerView } from "@/components/detail/player-career";
import { EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const player = await prisma.player.findUnique({ where: { slug: decodeURIComponent(slug) } });
  return player
    ? { title: player.displayName, description: `${player.displayName}'s league results and career stats.` }
    : { title: "Player not found" };
}

export default async function PlayerPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const player = await prisma.player.findUnique({ where: { slug: decodeURIComponent(slug) } });
  if (!player) notFound();

  const tab = sp.tab === "career" ? "career" : "season";
  const [seasons, season] = await Promise.all([getPublicSeasons(), resolvePublicSeason(sp.season)]);
  const seasonQ = season ? `season=${season.number}` : "";

  const tabCls = (active: boolean) =>
    `px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
      active ? "border-accent text-text" : "border-transparent text-muted hover:text-text"
    }`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar player={player} size="lg" />
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight break-words">{player.displayName}</h1>
          <p className="text-sm text-muted flex flex-wrap gap-x-3">
            {player.countryCode && (
              <span>
                <span aria-hidden="true">{flagEmoji(player.countryCode)} </span>
                {player.countryCode.toUpperCase()}
              </span>
            )}
            {player.geoguessrUsername && <span>GeoGuessr: {player.geoguessrUsername}</span>}
          </p>
        </div>
      </div>

      <nav className="flex border-b border-line" aria-label="Player views">
        <Link
          href={`/players/${player.slug}${seasonQ ? `?${seasonQ}` : ""}`}
          className={tabCls(tab === "season")}
          aria-current={tab === "season" ? "page" : undefined}
        >
          Season
        </Link>
        <Link
          href={`/players/${player.slug}?tab=career${seasonQ ? `&${seasonQ}` : ""}`}
          className={tabCls(tab === "career")}
          aria-current={tab === "career" ? "page" : undefined}
        >
          Career
        </Link>
        {tab === "season" && season && (
          <div className="ml-auto pb-2">
            <Suspense>
              <SeasonSelect
                seasons={seasons.map((s) => ({ number: s.number, name: s.name }))}
                current={season.number}
              />
            </Suspense>
          </div>
        )}
      </nav>

      {tab === "career" ? (
        <PlayerCareerView player={player} rows={await getPlayerCareer(player.id)} />
      ) : !season ? (
        <EmptyState>No seasons yet.</EmptyState>
      ) : (
        <SeasonTab player={player} seasonId={season.id} />
      )}
    </div>
  );
}

async function SeasonTab({ player, seasonId }: { player: Player; seasonId: number }) {
  const data = await loadSeasonData(seasonId);
  if (!data) return <EmptyState>Season not found.</EmptyState>;
  return <PlayerSeasonView player={player} data={data} />;
}
