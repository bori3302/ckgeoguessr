import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { scoresToCsv, slugifyName, type Scores } from "@/lib/admin/scores";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ challengeId: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }
  const { challengeId } = await params;
  const id = Number(challengeId);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });

  const challenge = await prisma.challenge.findUnique({
    where: { id },
    include: { season: true, roundScores: { include: { player: true } } },
  });
  if (!challenge) return new Response("Not found", { status: 404 });

  const rounds = challenge.roundsCount;
  const rows = new Map<number, { name: string; slug: string; geoguessrUsername: string | null; scores: Scores }>();
  for (const rs of challenge.roundScores) {
    let row = rows.get(rs.playerId);
    if (!row) {
      row = {
        name: rs.player.displayName,
        slug: rs.player.slug,
        geoguessrUsername: rs.player.geoguessrUsername,
        scores: Array(rounds).fill(null),
      };
      rows.set(rs.playerId, row);
    }
    if (rs.roundNumber >= 1 && rs.roundNumber <= rounds) row.scores[rs.roundNumber - 1] = rs.score;
  }
  const total = (s: Scores) => s.reduce<number>((a, b) => a + (b ?? 0), 0);
  const sorted = [...rows.values()].sort((a, b) => total(b.scores) - total(a.scores) || a.name.localeCompare(b.name));

  const csv = scoresToCsv(rounds, sorted);
  const filename = `season-${challenge.season.number}-challenge-${challenge.index}-${slugifyName(challenge.title)}.csv`;
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
