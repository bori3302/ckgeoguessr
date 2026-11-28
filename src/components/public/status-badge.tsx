import { Badge } from "@/components/ui";
import type { ChallengeStatus } from "@/lib/league";

const LABEL: Record<ChallengeStatus, string> = {
  scheduled: "Scheduled",
  open: "Open now",
  closed: "Closed",
  finalized: "Final",
};
const TONE = { scheduled: "neutral", open: "accent", closed: "info", finalized: "gold" } as const;

export function ChallengeStatusBadge({ status }: { status: ChallengeStatus }) {
  return <Badge tone={TONE[status]}>{LABEL[status]}</Badge>;
}

const SEASON_LABEL: Record<string, string> = {
  draft: "Draft",
  signups_open: "Signups open",
  active: "In progress",
  completed: "Completed",
  archived: "Archived",
};

export function SeasonStatusBadge({ status }: { status: string }) {
  const tone = status === "active" ? "accent" : status === "signups_open" ? "info" : status === "completed" ? "gold" : "neutral";
  return <Badge tone={tone}>{SEASON_LABEL[status] ?? status}</Badge>;
}
