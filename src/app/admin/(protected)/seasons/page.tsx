import Link from "next/link";
import { prisma } from "@/lib/db";
import { Badge, btn, Card, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/time";
import { STATUS_LABEL, type SeasonStatus } from "@/lib/admin/season-status";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seasons" };

export default async function SeasonsAdminPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const sp = await searchParams;
  const seasons = await prisma.season.findMany({
    orderBy: { number: "desc" },
    include: { champion: true, _count: { select: { challenges: true, entries: true } } },
  });
  return (
    <div>
      <PageHeader
        title="Seasons"
        subtitle="Create seasons, edit their settings and content, and move them through their lifecycle."
        actions={
          <Link href="/admin/seasons/new" className={btn.primary}>
            New season
          </Link>
        }
      />
      {sp.deleted && (
        <p role="status" className="mb-4 text-sm text-accent">
          Season deleted.
        </p>
      )}
      {seasons.length === 0 ? (
        <EmptyState>No seasons yet.</EmptyState>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-4 py-2">#</th>
                  <th scope="col" className="px-4 py-2">Season</th>
                  <th scope="col" className="px-4 py-2">Status</th>
                  <th scope="col" className="px-4 py-2">Dates</th>
                  <th scope="col" className="px-4 py-2 text-right">Challenges</th>
                  <th scope="col" className="px-4 py-2 text-right">Roster</th>
                  <th scope="col" className="px-4 py-2">Champion</th>
                </tr>
              </thead>
              <tbody>
                {seasons.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                    <td className="px-4 py-2 tabular">{s.number}</td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <Link href={`/admin/seasons/${s.id}`} className="font-medium hover:text-accent">
                        {s.name}
                      </Link>{" "}
                      {s.isCurrent && <Badge tone="accent">current</Badge>}
                    </td>
                    <td className="px-4 py-2">
                      <Badge tone={s.status === "active" ? "accent" : s.status === "draft" ? "neutral" : "info"}>
                        {STATUS_LABEL[s.status as SeasonStatus] ?? s.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-muted">
                      {fmtDate(s.startDate)} – {fmtDate(s.endDate)}
                    </td>
                    <td className="px-4 py-2 text-right tabular">
                      <Link href={`/admin/challenges?season=${s.number}`} className="hover:text-accent">
                        {s._count.challenges}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular">{s._count.entries}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{s.champion?.displayName ?? <span className="text-muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
