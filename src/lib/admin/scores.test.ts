import { describe, expect, it } from "vitest";
import {
  csvField,
  detectSeparator,
  diffGrids,
  isHeaderRow,
  matchPlayer,
  mergePaste,
  parseBulkPaste,
  parseRowValues,
  parseScoreCell,
  scoresToCsv,
  type PlayerLite,
  type Scores,
} from "./scores";

const players: PlayerLite[] = [
  { id: 1, displayName: "Alice Smith", slug: "alice-smith", geoguessrUsername: "AliceGG" },
  { id: 2, displayName: "Bob", slug: "bob", geoguessrUsername: null },
  { id: 3, displayName: "Chloé", slug: "chloe", geoguessrUsername: "plonkqueen" },
  { id: 4, displayName: "Sam", slug: "sam", geoguessrUsername: null },
  { id: 5, displayName: "Sam", slug: "sam-2", geoguessrUsername: null },
];

const W = "Alice Smith, 5000, 4000, 3000, 2000, 1000, 0, 100, 200, 300, 400";

describe("separators", () => {
  it("detects tab, semicolon, comma, whitespace", () => {
    expect(detectSeparator("a\t1\t2")).toBe("\t");
    expect(detectSeparator("a;1;2")).toBe(";");
    expect(detectSeparator("a,1,2")).toBe(",");
    expect(detectSeparator("a 1 2")).toBe("whitespace");
  });

  it("parses the same wide row with every separator", () => {
    const nums = [5000, 4000, 3000, 2000, 1000, 0, 100, 200, 300, 400];
    for (const text of [W, W.replace(/, /g, "\t"), W.replace(/, /g, ";"), W.replace(/, /g, " ")]) {
      const p = parseBulkPaste(text, 10, 5000);
      expect(p.format).toBe("wide");
      expect(p.errors).toEqual([]);
      expect(p.rows).toHaveLength(1);
      expect(p.rows[0].name).toBe("Alice Smith");
      expect(p.rows[0].cells).toEqual(nums);
    }
  });

  it("accepts thousands separators when comma is not the field separator", () => {
    const p = parseBulkPaste("Bob\t4,523\t5,000", 10, 5000);
    expect(p.rows[0].cells.slice(0, 2)).toEqual([4523, 5000]);
  });
});

describe("header detection", () => {
  it("recognises header rows", () => {
    expect(isHeaderRow(["player", "r1", "r2"])).toBe(true);
    expect(isHeaderRow(["Name", "Round", "Score", "Distance"])).toBe(true);
    expect(isHeaderRow(["Alice", "5000", "4000"])).toBe(false);
    expect(isHeaderRow(["Alice", "3", "4500", "12 km"])).toBe(false);
    expect(isHeaderRow(["Alice", "5000", "-", "DNF"])).toBe(false);
  });

  it("skips a wide header and uses it to pick the format", () => {
    const p = parseBulkPaste("player,r1,r2,r3\nBob,1,2,3", 10, 5000);
    expect(p.headerSkipped).toBe(true);
    expect(p.format).toBe("wide");
    expect(p.rows[0].cells.slice(0, 4)).toEqual([1, 2, 3, undefined]);
  });

  it("works without a header", () => {
    const p = parseBulkPaste("Bob,1,2,3,4,5", 10, 5000);
    expect(p.headerSkipped).toBe(false);
    expect(p.format).toBe("wide");
  });
});

describe("long format", () => {
  it("parses player, round, score[, distance]", () => {
    const text = "player;round;score;distance\nBob;1;4800;12 km\nBob;2;5000\nAlice Smith;10;123;450";
    const p = parseBulkPaste(text, 10, 5000);
    expect(p.format).toBe("long");
    expect(p.headerSkipped).toBe(true);
    expect(p.errors).toEqual([]);
    const bob = p.rows.find((r) => r.name === "Bob")!;
    expect(bob.cells.slice(0, 3)).toEqual([4800, 5000, undefined]);
    expect(bob.distances[0]).toBe(12000);
    expect(bob.lines).toEqual([2, 3]);
    const alice = p.rows.find((r) => r.name === "Alice Smith")!;
    expect(alice.cells[9]).toBe(123);
    expect(alice.distances[9]).toBe(450);
  });

  it("auto-detects long format without a header (repeated names)", () => {
    const p = parseBulkPaste("Bob,1,4800\nBob,2,3000", 10, 5000);
    expect(p.format).toBe("long");
    expect(p.rows).toHaveLength(1);
    expect(p.rows[0].cells.slice(0, 2)).toEqual([4800, 3000]);
  });

  it("rejects bad round numbers and warns on duplicates", () => {
    const p = parseBulkPaste("Bob,1,4800\nBob,11,3000\nBob,1,4700", 10, 5000);
    expect(p.format).toBe("long");
    expect(p.errors.map((e) => e.line)).toEqual([2]);
    expect(p.warnings).toHaveLength(1);
    expect(p.rows[0].cells[0]).toBe(4700);
  });
});

describe("invalid values", () => {
  it("parseScoreCell validates range and integers", () => {
    expect(parseScoreCell("", 5000)).toEqual({ ok: true, value: null });
    expect(parseScoreCell("-", 5000)).toEqual({ ok: true, value: null });
    expect(parseScoreCell("4500", 5000)).toEqual({ ok: true, value: 4500 });
    expect(parseScoreCell("5001", 5000).ok).toBe(false);
    expect(parseScoreCell("-5", 5000).ok).toBe(false);
    expect(parseScoreCell("12.5", 5000).ok).toBe(false);
    expect(parseScoreCell("abc", 5000).ok).toBe(false);
  });

  it("reports invalid cells with line numbers but keeps valid ones", () => {
    const p = parseBulkPaste("Bob,5000,6000,abc,4000", 10, 5000);
    expect(p.errors).toHaveLength(2);
    expect(p.errors.every((e) => e.line === 1)).toBe(true);
    expect(p.rows[0].cells.slice(0, 4)).toEqual([5000, undefined, undefined, 4000]);
  });

  it("rejects rows with too many values and rows without a name", () => {
    const p = parseBulkPaste("Bob" + ",1".repeat(12) + "\n,1,2,3", 10, 5000);
    expect(p.errors).toHaveLength(2);
    expect(p.rows).toHaveLength(0);
  });

  it("drops a trailing total column", () => {
    const p = parseBulkPaste("Bob" + ",100".repeat(10) + ",1000", 10, 5000);
    expect(p.errors).toEqual([]);
    expect(p.rows[0].cells).toEqual(Array(10).fill(100));
  });
});

describe("matchPlayer", () => {
  it("matches display name, username and slug case-insensitively", () => {
    expect(matchPlayer("alice smith", players)).toMatchObject({ status: "matched", player: { id: 1 }, via: "displayName" });
    expect(matchPlayer("ALICEGG", players)).toMatchObject({ status: "matched", player: { id: 1 }, via: "geoguessrUsername" });
    expect(matchPlayer("alice-smith", players)).toMatchObject({ status: "matched", player: { id: 1 }, via: "slug" });
    expect(matchPlayer("  chloe ", players)).toMatchObject({ status: "matched", player: { id: 3 } });
    expect(matchPlayer("@PlonkQueen", players)).toMatchObject({ status: "matched", player: { id: 3 } });
  });

  it("reports unmatched and ambiguous names, preferring a unique roster player", () => {
    expect(matchPlayer("Zed", players).status).toBe("unmatched");
    expect(matchPlayer("sam", players).status).toBe("ambiguous");
    expect(matchPlayer("sam", players, [5])).toMatchObject({ status: "matched", player: { id: 5 } });
  });
});

describe("merge and diff", () => {
  it("only changes cells present in the paste", () => {
    const current = new Map<number, Scores>([[2, [100, 200, null]]]);
    const merged = mergePaste(current, [{ playerId: 2, cells: [undefined, 999, 300] }, { playerId: 4, cells: [1] }], 3);
    expect(merged.get(2)).toEqual([100, 999, 300]);
    expect(merged.get(4)).toEqual([1, null, null]);
    const diff = diffGrids(current, merged, 3);
    expect(diff).toEqual([
      { playerId: 2, round: 2, before: 200, after: 999 },
      { playerId: 2, round: 3, before: null, after: 300 },
      { playerId: 4, round: 1, before: null, after: 1 },
    ]);
  });

  it("diff detects cleared cells and ignores untouched players", () => {
    const before = new Map<number, Scores>([[1, [5, 6]], [2, [1, 1]]]);
    const after = new Map<number, Scores>([[1, [5, null]]]);
    expect(diffGrids(before, after, 2)).toEqual([{ playerId: 1, round: 2, before: 6, after: null }]);
  });
});

describe("grid paste + csv", () => {
  it("splits pasted rows", () => {
    expect(parseRowValues("1\t2\t\t4\n5 6")).toEqual([["1", "2", "", "4"], ["5", "6"]]);
    expect(parseRowValues("1, 2, 3")).toEqual([["1", "2", "3"]]);
  });

  it("escapes csv fields and builds export", () => {
    expect(csvField('a "b", c')).toBe('"a ""b"", c"');
    expect(csvField("=cmd")).toBe(`"'=cmd"`);
    const csv = scoresToCsv(2, [{ name: "Bob", slug: "bob", geoguessrUsername: null, scores: [10, null] }]);
    expect(csv).toBe("player,slug,geoguessr_username,r1,r2,total,rounds_played\r\nBob,bob,,10,,10,1\r\n");
  });
});
