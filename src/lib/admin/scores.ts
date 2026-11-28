/**
 * Pure helpers for admin score entry (SPEC §8.5): bulk paste parsing, player
 * matching, grid merging and diffing. No IO, safe to import on client and server.
 */

export type Scores = (number | null)[];

export interface PlayerLite {
  id: number;
  displayName: string;
  slug: string;
  geoguessrUsername: string | null;
}

export type Separator = "\t" | ";" | "," | "whitespace";
export type PasteFormat = "wide" | "long";

/** One player's parsed cells. `undefined` = cell not in the paste (leave unchanged). */
export interface ParsedPasteRow {
  name: string;
  /** 1-based source line numbers that contributed to this row. */
  lines: number[];
  cells: (number | undefined)[];
  /** Long format only: optional distance per round (metres). */
  distances: (number | undefined)[];
}

export interface PasteIssue {
  line: number;
  message: string;
}

export interface ParsedPaste {
  format: PasteFormat;
  separator: Separator;
  headerSkipped: boolean;
  rows: ParsedPasteRow[];
  errors: PasteIssue[];
  warnings: PasteIssue[];
}

// ---------------------------------------------------------------------------
// Low-level parsing
// ---------------------------------------------------------------------------

/** Pick the separator used by the text: tab > semicolon > comma > whitespace. */
export function detectSeparator(text: string): Separator {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.some((l) => l.includes("\t"))) return "\t";
  if (lines.some((l) => l.includes(";"))) return ";";
  if (lines.some((l) => l.includes(","))) return ",";
  return "whitespace";
}

export function splitLine(line: string, sep: Separator): string[] {
  if (sep === "whitespace") {
    // Name may contain spaces: trailing numeric tokens are values, the rest is the name.
    const tokens = line.trim().split(/\s+/).filter(Boolean);
    let k = tokens.length;
    while (k > 1 && isNumericToken(tokens[k - 1])) k--;
    if (k === 0) return tokens;
    return [tokens.slice(0, k).join(" "), ...tokens.slice(k)];
  }
  return line.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim());
}

function isNumericToken(s: string): boolean {
  return /^-?[\d.,_]+$/.test(s.trim()) && /\d/.test(s);
}

export type NumberParse = { ok: true; value: number | null } | { ok: false; message: string };

/**
 * Parse one score cell. Blank, "-", "x", "DNF" → null. Accepts thousands separators ("4,523",
 * "4 523", "4_523") when they are not the field separator.
 */
export function parseScoreCell(raw: string, max: number): NumberParse {
  const s = raw.trim();
  if (s === "" || BLANK_TOKENS.test(s)) return { ok: true, value: null };
  const cleaned = s.replace(/[\s_]/g, "").replace(/,(?=\d{3}(\D|$))/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return { ok: false, message: `"${s}" is not a number` };
  const n = Number(cleaned);
  if (!Number.isInteger(n)) return { ok: false, message: `"${s}" is not a whole number` };
  if (n < 0 || n > max) return { ok: false, message: `${n} is outside 0–${max}` };
  return { ok: true, value: n };
}

function parseDistance(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const s = raw.trim().toLowerCase();
  if (!s) return undefined;
  const m = s.replace(/,/g, "").match(/^(\d+(?:\.\d+)?)\s*(km|m)?$/);
  if (!m) return undefined;
  const n = Number(m[1]);
  return m[2] === "km" ? n * 1000 : n;
}

const BLANK_TOKENS = /^(-|–|—|x|dnf|n\/a|na)$/i;
const DISTANCE_TOKEN = /^\d[\d.,]*\s*(km|m)$/i;

/**
 * A row is a header when some cell after the first is a word (not a number,
 * distance or blank marker) and none of them is a plain number.
 */
export function isHeaderRow(cells: string[]): boolean {
  if (cells.length < 2) return false;
  const rest = cells.slice(1);
  if (rest.some((c) => isNumericToken(c))) return false;
  return rest.some((raw) => {
    const c = raw.trim();
    return c !== "" && /[a-z]/i.test(c) && !BLANK_TOKENS.test(c) && !DISTANCE_TOKEN.test(c);
  });
}

/**
 * Split clipboard text pasted into the grid into rows of cell strings
 * (tab, semicolon, comma or whitespace separated).
 */
export function parseRowValues(text: string): string[][] {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) =>
      l
        .trim()
        .split(l.includes("\t") ? /\t/ : /[;,\s]+/)
        .map((c) => c.trim()),
    );
}

// ---------------------------------------------------------------------------
// Bulk paste
// ---------------------------------------------------------------------------

function detectFormat(header: string[] | null, data: string[][], rounds: number): PasteFormat {
  if (header) {
    const h = header.map((c) => c.trim().toLowerCase());
    if (h.some((c) => /^(r|round\s*|rd\s*)\d+$/.test(c))) return "wide";
    if (h.some((c) => c === "round" || c === "rd")) return "long";
  }
  if (data.some((r) => r.length > 4)) return "wide";
  const isRound = (c: string | undefined) => {
    if (c === undefined) return false;
    const n = Number(c.trim());
    return /^\d+$/.test(c.trim()) && n >= 1 && n <= rounds;
  };
  // Long-like: 3-4 columns and (mostly) a round number in the second column.
  const roundish = data.filter((r) => r.length >= 3 && isRound(r[1])).length;
  const longLike = data.length > 0 && data.every((r) => r.length <= 4) && roundish * 2 >= data.length;
  if (!longLike) return "wide";
  const names = data.map((r) => r[0].trim().toLowerCase());
  if (new Set(names).size < names.length) return "long";
  // Distinct names, 3-4 columns, second column a round number: long unless the round has more than 4 columns.
  return rounds > 3 ? "long" : "wide";
}

/**
 * Parse a bulk paste. Accepts:
 *  - wide: `player, r1, …, rN` (blank cells are left unchanged)
 *  - long: `player, round, score[, distance]`
 * Comma, tab or semicolon separated (whitespace as a last resort). Optional header row.
 */
export function parseBulkPaste(text: string, rounds: number, maxPerRound: number): ParsedPaste {
  const sep = detectSeparator(text);
  const lines = text.replace(/\r/g, "").split("\n");
  const records: { line: number; cells: string[] }[] = [];
  lines.forEach((l, i) => {
    if (l.trim() === "" || l.trim().startsWith("#")) return;
    records.push({ line: i + 1, cells: splitLine(l, sep) });
  });

  let header: string[] | null = null;
  if (records.length && isHeaderRow(records[0].cells)) header = records.shift()!.cells;

  const format = detectFormat(header, records.map((r) => r.cells), rounds);
  const errors: PasteIssue[] = [];
  const warnings: PasteIssue[] = [];
  const byName = new Map<string, ParsedPasteRow>();
  const order: string[] = [];

  const rowFor = (name: string, line: number) => {
    const key = normalizeName(name);
    let row = byName.get(key);
    if (!row) {
      row = { name: name.trim(), lines: [], cells: Array(rounds).fill(undefined), distances: Array(rounds).fill(undefined) };
      byName.set(key, row);
      order.push(key);
    }
    if (!row.lines.includes(line)) row.lines.push(line);
    return row;
  };

  for (const { line, cells } of records) {
    const name = (cells[0] ?? "").trim();
    if (!name) {
      errors.push({ line, message: "Missing player name" });
      continue;
    }
    if (format === "wide") {
      const values = cells.slice(1);
      // Drop a trailing "total" column if present.
      if (values.length === rounds + 1) values.pop();
      if (values.length > rounds) {
        errors.push({ line, message: `${values.length} values but the challenge has ${rounds} rounds` });
        continue;
      }
      const row = rowFor(name, line);
      values.forEach((v, r) => {
        const p = parseScoreCell(v, maxPerRound);
        if (!p.ok) errors.push({ line, message: `${name} round ${r + 1}: ${p.message}` });
        else if (p.value !== null) {
          if (row.cells[r] !== undefined && row.cells[r] !== p.value)
            warnings.push({ line, message: `${name} round ${r + 1} appears twice; using ${p.value}` });
          row.cells[r] = p.value;
        }
      });
    } else {
      const roundRaw = (cells[1] ?? "").trim();
      const round = Number(roundRaw.replace(/^(r|round\s*)/i, ""));
      if (!Number.isInteger(round) || round < 1 || round > rounds) {
        errors.push({ line, message: `${name}: round "${roundRaw}" must be 1–${rounds}` });
        continue;
      }
      const p = parseScoreCell(cells[2] ?? "", maxPerRound);
      if (!p.ok) {
        errors.push({ line, message: `${name} round ${round}: ${p.message}` });
        continue;
      }
      if (p.value === null) {
        errors.push({ line, message: `${name} round ${round}: missing score` });
        continue;
      }
      const row = rowFor(name, line);
      if (row.cells[round - 1] !== undefined && row.cells[round - 1] !== p.value)
        warnings.push({ line, message: `${name} round ${round} appears twice; using ${p.value}` });
      row.cells[round - 1] = p.value;
      row.distances[round - 1] = parseDistance(cells[3]);
    }
  }

  const rows = order.map((k) => byName.get(k)!).filter((r) => r.cells.some((c) => c !== undefined));
  for (const k of order) {
    const r = byName.get(k)!;
    if (!r.cells.some((c) => c !== undefined)) warnings.push({ line: r.lines[0], message: `${r.name}: no scores found` });
  }
  return { format, separator: sep, headerSkipped: header !== null, rows, errors, warnings };
}

// ---------------------------------------------------------------------------
// Player matching
// ---------------------------------------------------------------------------

export function normalizeName(s: string): string {
  return s.trim().replace(/^@/, "").replace(/\s+/g, " ").toLowerCase();
}

/** Same rules as league.ts slugify (duplicated here because that module is server-only). */
export function slugifyName(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "player"
  );
}

export type MatchVia = "displayName" | "slug" | "geoguessrUsername";

export type MatchResult =
  | { status: "matched"; player: PlayerLite; via: MatchVia }
  | { status: "ambiguous"; candidates: PlayerLite[] }
  | { status: "unmatched" };

/**
 * Match a pasted name to a player by display name, slug or GeoGuessr username
 * (case-insensitive). When several players match, a unique roster player wins.
 */
export function matchPlayer(name: string, players: PlayerLite[], rosterIds?: Iterable<number>): MatchResult {
  const n = normalizeName(name);
  if (!n) return { status: "unmatched" };
  const roster = new Set(rosterIds ?? []);
  const slug = slugifyName(n);
  const tiers: [MatchVia, (p: PlayerLite) => boolean][] = [
    ["displayName", (p) => normalizeName(p.displayName) === n],
    ["geoguessrUsername", (p) => !!p.geoguessrUsername && normalizeName(p.geoguessrUsername) === n],
    ["slug", (p) => p.slug.toLowerCase() === n || p.slug.toLowerCase() === slug],
  ];
  for (const [via, test] of tiers) {
    const hits = players.filter(test);
    if (hits.length === 1) return { status: "matched", player: hits[0], via };
    if (hits.length > 1) {
      const inRoster = hits.filter((p) => roster.has(p.id));
      if (inRoster.length === 1) return { status: "matched", player: inRoster[0], via };
      return { status: "ambiguous", candidates: hits };
    }
  }
  return { status: "unmatched" };
}

// ---------------------------------------------------------------------------
// Merge + diff
// ---------------------------------------------------------------------------

export interface CellChange {
  playerId: number;
  /** 1-based round. */
  round: number;
  before: number | null;
  after: number | null;
}

/** Cell-level diff between two score grids keyed by playerId. Players missing from `after` are untouched. */
export function diffGrids(before: Map<number, Scores>, after: Map<number, Scores>, rounds: number): CellChange[] {
  const out: CellChange[] = [];
  for (const [playerId, next] of after) {
    const prev = before.get(playerId) ?? [];
    for (let r = 0; r < rounds; r++) {
      const b = prev[r] ?? null;
      const a = next[r] ?? null;
      if (b !== a) out.push({ playerId, round: r + 1, before: b, after: a });
    }
  }
  return out.sort((x, y) => x.playerId - y.playerId || x.round - y.round);
}

/**
 * Merge pasted cells over the current grid: only cells present in the paste change.
 * Returns full rows for every touched player.
 */
export function mergePaste(
  current: Map<number, Scores>,
  pasted: { playerId: number; cells: (number | undefined)[] }[],
  rounds: number,
): Map<number, Scores> {
  const out = new Map<number, Scores>();
  for (const { playerId, cells } of pasted) {
    const base = out.get(playerId) ?? [...(current.get(playerId) ?? [])];
    const row: Scores = Array.from({ length: rounds }, (_, r) => base[r] ?? null);
    cells.forEach((c, r) => {
      if (c !== undefined && r < rounds) row[r] = c;
    });
    out.set(playerId, row);
  }
  return out;
}

/** CSV-escape one field. */
export function csvField(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s;
}

/** Build the score export CSV. */
export function scoresToCsv(
  rounds: number,
  rows: { name: string; slug: string; geoguessrUsername: string | null; scores: Scores }[],
): string {
  const header = ["player", "slug", "geoguessr_username", ...Array.from({ length: rounds }, (_, i) => `r${i + 1}`), "total", "rounds_played"];
  const lines = [header.join(",")];
  for (const r of rows) {
    const played = r.scores.filter((s): s is number => s !== null);
    lines.push(
      [
        csvField(r.name),
        csvField(r.slug),
        csvField(r.geoguessrUsername),
        ...Array.from({ length: rounds }, (_, i) => csvField(r.scores[i] ?? null)),
        played.reduce((a, b) => a + b, 0),
        played.length,
      ].join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}
