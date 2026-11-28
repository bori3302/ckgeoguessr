/** Player avatar, flag and status badges for detail pages. Server-safe. */
import Link from "next/link";
import type { Player } from "@prisma/client";
import { Badge } from "@/components/ui";
import type { ChallengeStatus } from "@/lib/league";

export function initials(name: string): string {
  const parts = name.trim().split(/[\s_-]+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Regional-indicator flag for a 2-letter ISO country code. */
export function flagEmoji(code: string | null | undefined): string {
  if (!code || !/^[a-zA-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const SIZES = { sm: "h-7 w-7 text-xs", md: "h-10 w-10 text-sm", lg: "h-16 w-16 text-xl" } as const;

export function Avatar({
  player,
  size = "sm",
}: {
  player: Pick<Player, "displayName" | "avatarUrl">;
  size?: keyof typeof SIZES;
}) {
  const cls = `${SIZES[size]} shrink-0 rounded-full`;
  if (player.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={player.avatarUrl} alt="" className={`${cls} object-cover bg-surface-2`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${cls} inline-flex items-center justify-center bg-accent/15 text-accent font-semibold`}
    >
      {initials(player.displayName)}
    </span>
  );
}

/** Avatar + linked name. */
export function PlayerLink({
  player,
  season,
}: {
  player: Pick<Player, "displayName" | "avatarUrl" | "slug">;
  season?: number;
}) {
  const href = `/players/${player.slug}${season !== undefined ? `?season=${season}` : ""}`;
  return (
    <Link href={href} className="inline-flex items-center gap-2 min-w-0 hover:underline">
      <Avatar player={player} />
      <span className="truncate font-medium">{player.displayName}</span>
    </Link>
  );
}

export function ChallengeStatusBadge({ status }: { status: ChallengeStatus }) {
  switch (status) {
    case "open":
      return <Badge tone="accent">Open</Badge>;
    case "closed":
      return <Badge tone="info">Closed</Badge>;
    case "finalized":
      return <Badge tone="neutral">Final</Badge>;
    default:
      return <Badge tone="neutral">Scheduled</Badge>;
  }
}

const SEASON_STATUS: Record<string, { label: string; tone: "neutral" | "accent" | "gold" | "info" | "warn" }> = {
  draft: { label: "Draft", tone: "neutral" },
  signups_open: { label: "Signups open", tone: "info" },
  active: { label: "Active", tone: "accent" },
  completed: { label: "Completed", tone: "gold" },
  archived: { label: "Archived", tone: "neutral" },
};

export function SeasonStatusBadge({ status }: { status: string }) {
  const s = SEASON_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const isSeasonComplete = (status: string) => status === "completed" || status === "archived";
