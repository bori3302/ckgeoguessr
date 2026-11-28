import { z } from "zod";

/** Per-season league settings. Stored as JSON on Season.settingsJson (SPEC §5.2). */
export const leagueSettingsSchema = z.object({
  roundsPerChallenge: z.number().int().min(1).max(50),
  maxPointsPerRound: z.number().int().min(1),
  dropLowest: z.number().int().min(0),
  finaleMultiplier: z.number().min(0),
  finaleDroppable: z.boolean(),
  consistencyThreshold: z.number().int().min(0),
  /** placementTable[i] = placement points for position i+1. */
  placementTable: z.array(z.number().min(0)).min(1),
  /** Points for any ranked position beyond the table. */
  participationPoints: z.number().min(0),
  bonuses: z.object({
    fiveK: z.object({
      enabled: z.boolean(),
      pointsEach: z.number().min(0),
      maxPerChallenge: z.number().min(0),
    }),
    sniper: z.object({ enabled: z.boolean(), points: z.number().min(0) }),
    consistency: z.object({ enabled: z.boolean(), points: z.number().min(0) }),
  }),
  tiebreakers: z.array(z.enum(["totalPoints", "rawCounted", "wins"])).min(1),
  /** Hide other players' scores on a challenge until its deadline passes. */
  hideScoresUntilDeadline: z.boolean(),
});

export type LeagueSettings = z.infer<typeof leagueSettingsSchema>;

export const DEFAULT_SETTINGS: LeagueSettings = {
  roundsPerChallenge: 10,
  maxPointsPerRound: 5000,
  dropLowest: 2,
  finaleMultiplier: 2,
  finaleDroppable: true,
  consistencyThreshold: 3500,
  placementTable: [30, 23, 18, 14, 11, 9, 7, 5, 4, 3, 2, 2, 2, 2, 2],
  participationPoints: 1,
  bonuses: {
    fiveK: { enabled: true, pointsEach: 1, maxPerChallenge: 2 },
    sniper: { enabled: true, points: 1 },
    consistency: { enabled: true, points: 1 },
  },
  tiebreakers: ["totalPoints", "rawCounted", "wins"],
  hideScoresUntilDeadline: true,
};

/** Parse settings JSON, filling any missing keys from defaults. */
export function parseSettings(json: string | null | undefined): LeagueSettings {
  let raw: unknown = {};
  try {
    raw = json ? JSON.parse(json) : {};
  } catch {
    raw = {};
  }
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawBonuses = (obj.bonuses ?? {}) as Record<string, object>;
  const merged = {
    ...DEFAULT_SETTINGS,
    ...obj,
    bonuses: {
      fiveK: { ...DEFAULT_SETTINGS.bonuses.fiveK, ...(rawBonuses.fiveK ?? {}) },
      sniper: { ...DEFAULT_SETTINGS.bonuses.sniper, ...(rawBonuses.sniper ?? {}) },
      consistency: { ...DEFAULT_SETTINGS.bonuses.consistency, ...(rawBonuses.consistency ?? {}) },
    },
  };
  const parsed = leagueSettingsSchema.safeParse(merged);
  // Never hand out the shared DEFAULT_SETTINGS object (callers may mutate their copy).
  return parsed.success ? parsed.data : structuredClone(DEFAULT_SETTINGS);
}

export function maxPointsPerChallenge(s: LeagueSettings): number {
  return s.roundsPerChallenge * s.maxPointsPerRound;
}
