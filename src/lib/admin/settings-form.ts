/** Converts the admin settings form (flat FormData) to/from LeagueSettings. */
import { leagueSettingsSchema, type LeagueSettings } from "@/lib/scoring/settings";

const num = (fd: FormData, name: string) => {
  const raw = String(fd.get(name) ?? "").trim();
  if (raw === "") throw new Error(`${name}: required`);
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${name}: not a number`);
  return n;
};
const checked = (fd: FormData, name: string) => fd.get(name) === "on";

/** "30, 23, 18" → [30, 23, 18]. */
export function parseNumberList(raw: string): number[] {
  const parts = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.map((p) => {
    const n = Number(p);
    if (!Number.isFinite(n)) throw new Error(`placementTable: "${p}" is not a number`);
    return n;
  });
}

export function settingsFromForm(fd: FormData): LeagueSettings {
  const tiebreakers = String(fd.get("tiebreakers") ?? "")
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return leagueSettingsSchema.parse({
    roundsPerChallenge: num(fd, "roundsPerChallenge"),
    maxPointsPerRound: num(fd, "maxPointsPerRound"),
    dropLowest: num(fd, "dropLowest"),
    finaleMultiplier: num(fd, "finaleMultiplier"),
    finaleDroppable: checked(fd, "finaleDroppable"),
    consistencyThreshold: num(fd, "consistencyThreshold"),
    placementTable: parseNumberList(String(fd.get("placementTable") ?? "")),
    participationPoints: num(fd, "participationPoints"),
    bonuses: {
      fiveK: {
        enabled: checked(fd, "fiveK_enabled"),
        pointsEach: num(fd, "fiveK_pointsEach"),
        maxPerChallenge: num(fd, "fiveK_max"),
      },
      sniper: { enabled: checked(fd, "sniper_enabled"), points: num(fd, "sniper_points") },
      consistency: { enabled: checked(fd, "consistency_enabled"), points: num(fd, "consistency_points") },
    },
    tiebreakers: [...new Set(tiebreakers)],
    hideScoresUntilDeadline: checked(fd, "hideScoresUntilDeadline"),
  });
}
