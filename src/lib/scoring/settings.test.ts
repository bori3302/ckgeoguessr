import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  leagueSettingsSchema,
  maxPointsPerChallenge,
  parseSettings,
} from "./settings";

describe("DEFAULT_SETTINGS (SPEC §4.2, §5.2)", () => {
  it("matches the Season 1 rules", () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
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
    });
    expect(leagueSettingsSchema.safeParse(DEFAULT_SETTINGS).success).toBe(true);
  });

  it("max points per challenge = 10 × 5000 = 50000", () => {
    expect(maxPointsPerChallenge(DEFAULT_SETTINGS)).toBe(50000);
    expect(maxPointsPerChallenge({ ...DEFAULT_SETTINGS, roundsPerChallenge: 5 })).toBe(25000);
  });
});

describe("parseSettings", () => {
  it("returns defaults for null / empty / '{}'", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("{}")).toEqual(DEFAULT_SETTINGS);
  });

  it("fills missing keys from defaults, including nested bonus keys", () => {
    const s = parseSettings(
      JSON.stringify({ dropLowest: 1, finaleDroppable: false, bonuses: { sniper: { points: 2 } } }),
    );
    expect(s.dropLowest).toBe(1);
    expect(s.finaleDroppable).toBe(false);
    expect(s.bonuses.sniper).toEqual({ enabled: true, points: 2 });
    expect(s.bonuses.fiveK).toEqual({ enabled: true, pointsEach: 1, maxPerChallenge: 2 });
    expect(s.bonuses.consistency).toEqual({ enabled: true, points: 1 });
    expect(s.placementTable).toEqual(DEFAULT_SETTINGS.placementTable);
    expect(s.roundsPerChallenge).toBe(10);
  });

  it("falls back to defaults on invalid JSON", () => {
    expect(parseSettings("not json {")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("42")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("null")).toEqual(DEFAULT_SETTINGS);
  });

  it("falls back to defaults on schema-invalid values", () => {
    expect(parseSettings(JSON.stringify({ dropLowest: -1 }))).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(JSON.stringify({ placementTable: [] }))).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(JSON.stringify({ tiebreakers: ["bogus"] }))).toEqual(DEFAULT_SETTINGS);
  });

  it("drops unknown keys", () => {
    const s = parseSettings(JSON.stringify({ somethingElse: 1 })) as unknown as Record<string, unknown>;
    expect(s.somethingElse).toBeUndefined();
  });

  it("never hands out the shared DEFAULT_SETTINGS object", () => {
    const snapshot = JSON.stringify(DEFAULT_SETTINGS);
    const a = parseSettings(JSON.stringify({ dropLowest: -1 })); // invalid → fallback path
    a.placementTable.push(99);
    a.bonuses.sniper.points = 7;
    a.dropLowest = 5;
    expect(JSON.stringify(DEFAULT_SETTINGS)).toBe(snapshot);
    expect(parseSettings("bad")).toEqual(DEFAULT_SETTINGS);
  });

  it("settings parsed for different seasons are independent", () => {
    const s1 = parseSettings(JSON.stringify({ finaleMultiplier: 2 }));
    const s3 = parseSettings(JSON.stringify({ finaleMultiplier: 3, placementTable: [25, 18] }));
    expect(s1.finaleMultiplier).toBe(2);
    expect(s1.placementTable).toHaveLength(15);
    expect(s3.finaleMultiplier).toBe(3);
    expect(s3.placementTable).toEqual([25, 18]);
    s3.placementTable.push(1);
    expect(s1.placementTable).toHaveLength(15);
  });
});
