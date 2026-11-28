/** Season status lifecycle (SPEC §8.2): draft → signups_open → active → completed → archived. */
export const SEASON_STATUSES = ["draft", "signups_open", "active", "completed", "archived"] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];

export const STATUS_LABEL: Record<SeasonStatus, string> = {
  draft: "Draft",
  signups_open: "Signups open",
  active: "Active",
  completed: "Completed",
  archived: "Archived",
};

/** Allowed moves: one step forward, or one step back to fix a mistake. */
export function nextStatuses(from: string): SeasonStatus[] {
  const i = SEASON_STATUSES.indexOf(from as SeasonStatus);
  if (i < 0) return ["draft"];
  const out: SeasonStatus[] = [];
  if (i + 1 < SEASON_STATUSES.length) out.push(SEASON_STATUSES[i + 1]);
  if (i - 1 >= 0) out.push(SEASON_STATUSES[i - 1]);
  return out;
}
