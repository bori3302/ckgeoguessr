import { Badge } from "@/components/ui";
import type { ChallengeStatus } from "@/lib/league";

const TONES = { scheduled: "neutral", open: "accent", closed: "warn", finalized: "info" } as const;
const LABELS = { scheduled: "Scheduled", open: "Open", closed: "Closed", finalized: "Finalized" } as const;

export function ChallengeStatusBadge({ status }: { status: ChallengeStatus }) {
  return <Badge tone={TONES[status]}>{LABELS[status]}</Badge>;
}
