import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { challengeStatus } from "@/lib/league";
import { parseSettings } from "@/lib/scoring/settings";
import { fmtDate, fmtLeagueTime } from "@/lib/time";
import { Badge, PageHeader, btn } from "@/components/ui";
import type { PlayerLite, Scores } from "@/lib/admin/scores";
import { ScoreEditor } from "./score-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit scores" };

export default async function ChallengeScoresPage({ params }: { params: Promise<{ challengeId: string }> }) {
  await requireAdminPage();
  const { challengeId } = await params;
  const id = Number(challengeId);
  if (!Number.isInteger(id)) notFound();

  const challenge = await prisma.challenge.findUnique({
    where: { id },
    include: {
      season: { include: { entries: { where: { status: "active" }, select: { playerId: true } } } },
      roundScores: true,
      participations: { where: { dq: true }, select: { playerId: true } },
    },
  });
  if (!challenge) notFound();

  const allPlayers = await prisma.player.findMany({
    orderBy: { displayName: "asc" },
    select: { id: true, displayName: true, slug: true, geoguessrUsername: true },
  });

  const settings = parseSettings(challenge.season.settingsJson);
  const rounds = challenge.roundsCount;
  const scores = new Map<number, Scores>();
  for (const rs of challenge.roundScores) {
    const arr = scores.get(rs.playerId) ?? Array(rounds).fill(null);
    if (rs.roundNumber >= 1 && rs.roundNumber <= rounds) arr[rs.roundNumber - 1] = rs.score;
    scores.set(rs.playerId, arr);
  }
  const rosterIds = challenge.season.entries.map((e) => e.playerId);
  const status = challengeStatus(challenge);
  const players: PlayerLite[] = allPlayers;

  // A version key: when the saved data changes, the editor re-initialises from the server.
  const version = challenge.roundScores
    .map((r) => `${r.playerId}:${r.roundNumber}:${r.score}`)
    .sort()
    .join("|");

  return (
    <div>
      <div className="mb-2 text-sm">
        <Link href={`/admin/scores?season=${challenge.season.number}`} className="text-muted hover:text-accent">
          ← All challenges
        </Link>
      </div>
      <PageHeader
        title={`#${challenge.index} ${challenge.title}`}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>
              {challenge.season.name} · {fmtDate(challenge.date)} · closes {fmtLeagueTime(challenge.deadlineAt)}
            </span>
            <Badge tone={status === "open" ? "accent" : status === "finalized" ? "gold" : status === "closed" ? "info" : "neutral"}>
              {status}
            </Badge>
            {challenge.isFinale && <Badge tone="gold">Finale ×{settings.finaleMultiplier}</Badge>}
          </span>
        }
        actions={
          <a href={`/admin/scores/${challenge.id}/export`} className={btn.secondary} download>
            Export CSV
          </a>
        }
      />
      <ScoreEditor
        version={version}
        challenge={{
          id: challenge.id,
          index: challenge.index,
          isFinale: challenge.isFinale,
          finalized: challenge.finalized,
          roundsCount: rounds,
          closed: status === "closed" || status === "finalized",
          seasonId: challenge.seasonId,
          seasonNumber: challenge.season.number,
        }}
        settings={settings}
        players={players}
        rosterIds={rosterIds}
        initialScores={[...scores.entries()].map(([playerId, s]) => ({ playerId, scores: s }))}
        dqIds={challenge.participations.map((p) => p.playerId)}
      />
    </div>
  );
}
