import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fmtLeagueTime } from "@/lib/time";
import { Badge, btn, Card, EmptyState, input, PageHeader } from "@/components/ui";
import { revertAuditEntry } from "@/lib/admin/admin-actions";
import { jsonDiff } from "@/lib/admin/json-diff";
import { ActionForm, SubmitButton } from "../../_components/action-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ entity?: string; actor?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const entity = sp.entity ?? "";
  const actor = (sp.actor ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(entity ? { entity } : {}),
    ...(actor ? { actor: { contains: actor } } : {}),
  };
  const [total, entries, entities] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { id: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // Resolve names for RoundScore entity ids "<challengeId>:<playerId>:<round>".
  const scoreIds = entries
    .filter((e) => e.entity === "RoundScore" && e.entityId)
    .map((e) => e.entityId!.split(":").map(Number))
    .filter((x) => x.length === 3 && x.every(Number.isInteger));
  const [challenges, players] = await Promise.all([
    prisma.challenge.findMany({
      where: { id: { in: [...new Set(scoreIds.map((x) => x[0]))] } },
      select: { id: true, index: true, season: { select: { number: true } } },
    }),
    prisma.player.findMany({ where: { id: { in: [...new Set(scoreIds.map((x) => x[1]))] } }, select: { id: true, displayName: true } }),
  ]);
  const chName = new Map(challenges.map((c) => [c.id, `S${c.season.number} #${c.index}`]));
  const plName = new Map(players.map((p) => [p.id, p.displayName]));
  const describe = (e: (typeof entries)[number]) => {
    if (e.entity === "RoundScore" && e.entityId) {
      const [c, p, r] = e.entityId.split(":").map(Number);
      return `${plName.get(p) ?? `player ${p}`} · ${chName.get(c) ?? `challenge ${c}`} · R${r}`;
    }
    return e.entityId ? `${e.entity} ${e.entityId}` : e.entity;
  };

  const href = (p: number) => {
    const q = new URLSearchParams();
    if (entity) q.set("entity", entity);
    if (actor) q.set("actor", actor);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return `/admin/audit${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Audit log" subtitle={`${total} entr${total === 1 ? "y" : "ies"}. Every admin write is recorded here.`} />

      <form className="flex flex-wrap items-end gap-3" role="search">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Entity</span>
          <select name="entity" defaultValue={entity} className={`${input} !w-auto`}>
            <option value="">All</option>
            {entities.map((e) => (
              <option key={e.entity} value={e.entity}>
                {e.entity}
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-0 flex-1 text-sm sm:max-w-xs">
          <span className="mb-1 block font-medium">Actor</span>
          <input name="actor" defaultValue={actor} placeholder="Name or Discord ID" className={input} />
        </label>
        <button type="submit" className={btn.secondary}>
          Filter
        </button>
        {(entity || actor) && (
          <Link href="/admin/audit" className="text-sm text-muted hover:text-text">
            Clear
          </Link>
        )}
      </form>

      {entries.length === 0 ? (
        <EmptyState>No audit entries{entity || actor ? " match these filters" : " yet"}.</EmptyState>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-line">
            {entries.map((e) => {
              const diff = jsonDiff(e.beforeJson, e.afterJson);
              const revertable = e.entity === "RoundScore" && !!e.entityId;
              return (
                <li key={e.id} className="p-3 text-sm sm:p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="tabular text-xs text-muted">#{e.id}</span>
                    <span className="whitespace-nowrap text-xs text-muted">{fmtLeagueTime(e.at)}</span>
                    <Badge tone={e.action.startsWith("delete") ? "danger" : e.action.startsWith("revert") ? "warn" : "neutral"}>
                      {e.action}
                    </Badge>
                    <span className="min-w-0 font-medium">{describe(e)}</span>
                    <span className="min-w-0 truncate text-muted" title={e.actor}>
                      by {e.actor}
                    </span>
                    {revertable && (
                      <ActionForm action={revertAuditEntry} className="ml-auto" confirm="Restore the value from before this change?">
                        <input type="hidden" name="id" value={e.id} />
                        <SubmitButton className={`${btn.secondary} !px-2 !py-1`} pendingText="Reverting…">
                          Revert
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                  {diff.length > 0 && (
                    <details className="mt-2" open={diff.length <= 4}>
                      <summary className="cursor-pointer text-xs text-muted">
                        {diff.length} field{diff.length === 1 ? "" : "s"} changed
                      </summary>
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead className="text-left text-muted">
                            <tr>
                              <th scope="col" className="py-1 pr-3 font-medium">Field</th>
                              <th scope="col" className="py-1 pr-3 font-medium">Before</th>
                              <th scope="col" className="py-1 font-medium">After</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono">
                            {diff.slice(0, 60).map((d) => (
                              <tr key={d.path} className="align-top">
                                <td className="py-0.5 pr-3 whitespace-nowrap">{d.path}</td>
                                <td className="py-0.5 pr-3 break-all text-danger">{d.before ?? "—"}</td>
                                <td className="py-0.5 break-all text-accent">{d.after ?? "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {diff.length > 60 && <p className="mt-1 text-xs text-muted">…and {diff.length - 60} more.</p>}
                      </div>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {pages > 1 && (
        <nav aria-label="Audit log pages" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={href(page - 1)} className={btn.secondary}>
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={href(page + 1)} className={btn.secondary}>
              Older
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
