import Link from "next/link";
import { getSeasons, resolveSeason } from "@/lib/league";
import { btn, Card, EmptyState, PageHeader } from "@/components/ui";
import { RosterImport } from "./roster-import";

export const dynamic = "force-dynamic";
export const metadata = { title: "Import roster" };

export default async function ImportRosterPage({ searchParams }: { searchParams: Promise<{ season?: string }> }) {
  const sp = await searchParams;
  const [season, seasons] = await Promise.all([resolveSeason(sp.season), getSeasons()]);
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Import roster"
        subtitle="Paste signups. You get a preview of new and existing players before anything is saved."
        actions={
          <Link href={`/admin/players${season ? `?season=${season.number}` : ""}`} className={btn.secondary}>
            Back to players
          </Link>
        }
      />
      {season ? (
        <Card>
          <RosterImport seasons={seasons.map((s) => ({ id: s.id, name: s.name }))} defaultSeasonId={season.id} />
        </Card>
      ) : (
        <EmptyState>Create a season first.</EmptyState>
      )}
    </div>
  );
}
