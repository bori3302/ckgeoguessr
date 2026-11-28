/** Admin season export (SPEC §12 Backups): ?format=json (everything) | csv (&table=results|standings). */
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadSeasonData } from "@/lib/league";

export const dynamic = "force-dynamic";

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  // Neutralise spreadsheet formulas in text cells (names are user-supplied).
  const s = typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }
  const { id } = await params;
  const seasonId = Number(id);
  if (!Number.isInteger(seasonId) || seasonId <= 0) return new Response("Not found", { status: 404 });
  const data = await loadSeasonData(seasonId);
  if (!data) return new Response("Not found", { status: 404 });

  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
  const table = url.searchParams.get("table") === "standings" ? "standings" : "results";
  const { season, settings, challenges, players, standings, summaries } = data;
  const name = (pid: number) => players.get(pid)?.displayName ?? `#${pid}`;
  const slug = (pid: number) => players.get(pid)?.slug ?? "";
  const base = `season-${season.number}`;
  const headers = (filename: string, type: string) => ({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Cache-Control": "no-store",
  });

  if (format === "json") {
    const [entries, roundScores, participations] = await Promise.all([
      prisma.seasonEntry.findMany({ where: { seasonId }, include: { player: true }, orderBy: { playerId: "asc" } }),
      prisma.roundScore.findMany({
        where: { challenge: { seasonId } },
        orderBy: [{ challengeId: "asc" }, { playerId: "asc" }, { roundNumber: "asc" }],
      }),
      prisma.challengeParticipation.findMany({ where: { challenge: { seasonId } }, orderBy: { challengeId: "asc" } }),
    ]);
    const { settingsJson: _settingsJson, ...seasonRow } = season;
    void _settingsJson;
    const body = {
      exportedAt: new Date().toISOString(),
      season: seasonRow,
      settings,
      challenges: challenges.map((c) => ({ ...c, summary: summaries.get(c.id) ?? null })),
      roster: entries,
      roundScores,
      participations,
      standings: standings.map((s) => ({ ...s, playerName: name(s.playerId), playerSlug: slug(s.playerId) })),
    };
    return new Response(JSON.stringify(body, null, 2), { headers: headers(`${base}.json`, "application/json; charset=utf-8") });
  }

  if (table === "standings") {
    const rows: unknown[][] = [
      ["rank", "tied", "player", "slug", "points", "points_before_drops", "dropped_points", "raw_counted", "wins", "podiums", "top10s", "played", "dnfs", "bonus_total", "finale_rank"],
      ...standings.map((s) => [
        s.rank, s.tied ? "T" : "", name(s.playerId), slug(s.playerId), s.totalPoints, s.totalBeforeDrops, s.droppedPoints,
        s.rawCounted, s.wins, s.podiums, s.top10s, s.played, s.dnfs, s.bonusTotal, s.finaleRank,
      ]),
    ];
    return new Response("﻿" + toCsv(rows), { headers: headers(`${base}-standings.csv`, "text/csv; charset=utf-8") });
  }

  const maxRounds = Math.max(0, ...challenges.map((c) => c.roundsCount));
  const rows: unknown[][] = [
    ["challenge", "date", "status", "player", "slug", ...Array.from({ length: maxRounds }, (_, i) => `r${i + 1}`), "raw_total", "rank", "placement_pts", "bonus_pts", "league_pts", "dnf", "dq"],
  ];
  for (const c of challenges) {
    const results = [...(summaries.get(c.id)?.results ?? [])].sort(
      (a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || b.rawTotal - a.rawTotal,
    );
    for (const r of results) {
      rows.push([
        c.index, c.date, c.status, name(r.playerId), slug(r.playerId),
        ...Array.from({ length: maxRounds }, (_, i) => r.scores[i] ?? ""),
        r.rawTotal, r.rank, r.placementPoints, r.bonusTotal, r.leaguePoints, r.dnf ? "Y" : "", r.dq ? "Y" : "",
      ]);
    }
  }
  return new Response("﻿" + toCsv(rows), { headers: headers(`${base}-results.csv`, "text/csv; charset=utf-8") });
}
