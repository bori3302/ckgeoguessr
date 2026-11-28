import "server-only";
import { Suspense } from "react";
import type { Season } from "@prisma/client";
import { getPublicSeasons, resolvePublicSeason } from "@/lib/league";
import { SeasonSelect } from "@/components/season-select";

export type SeasonSearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** Resolve ?season= for a public page, plus the list of seasons for the selector. */
export async function getSeasonContext(searchParams: SeasonSearchParams) {
  const sp = await searchParams;
  const [season, seasons] = await Promise.all([resolvePublicSeason(sp.season), getPublicSeasons()]);
  return { season, seasons };
}

/** Season dropdown (renders nothing when there is only one season). */
export function SeasonPicker({ seasons, season }: { seasons: Pick<Season, "number" | "name">[]; season: Season }) {
  return (
    <Suspense fallback={null}>
      <SeasonSelect seasons={seasons.map((s) => ({ number: s.number, name: s.name }))} current={season.number} />
    </Suspense>
  );
}
