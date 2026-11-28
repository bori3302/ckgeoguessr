/**
 * Pure roster-import parsing (SPEC §8.4). Accepts:
 *  - one name per line
 *  - "name,geoguessrUsername,discordId" lines (comma, tab or semicolon separated)
 *  - a Google Form CSV export with a header row (columns matched by header keywords)
 */
export interface RosterLine {
  line: number;
  name: string;
  geoguessrUsername: string | null;
  discordUserId: string | null;
}

export interface ParsedRoster {
  rows: RosterLine[];
  errors: { line: number; message: string }[];
  headerDetected: boolean;
}

/** Split one CSV line, honouring double quotes. */
export function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function detectSep(lines: string[]): string {
  if (lines.some((l) => l.includes("\t"))) return "\t";
  if (lines.some((l) => l.includes(";")) && !lines.some((l) => l.includes(","))) return ";";
  return ",";
}

const blank = (s: string | undefined) => {
  const t = (s ?? "").trim();
  return t === "" ? null : t;
};

/** Strip a leading "@" and a "#0" discriminator from usernames. */
const cleanHandle = (s: string | null) => (s ? s.replace(/^@/, "").trim() || null : null);

export function parseRoster(text: string): ParsedRoster {
  const raw = text.replace(/^﻿/, "").split(/\r?\n/);
  const nonEmpty = raw.map((l, i) => ({ l, n: i + 1 })).filter((x) => x.l.trim() !== "");
  const errors: ParsedRoster["errors"] = [];
  if (!nonEmpty.length) return { rows: [], errors, headerDetected: false };
  const sep = detectSep(nonEmpty.map((x) => x.l));

  let col = { name: 0, geo: 1, discord: 2 };
  let headerDetected = false;
  const first = splitCsvLine(nonEmpty[0].l, sep).map((c) => c.toLowerCase());
  const find = (re: RegExp) => first.findIndex((c) => re.test(c));
  const geoIdx = find(/geo\s*guessr|geoguesser|\bgg\b/);
  const discordIdx = find(/discord/);
  const nameIdx = first.findIndex((c, i) => /\bname\b|^player\b/.test(c) && i !== geoIdx && i !== discordIdx);
  if (nameIdx >= 0 || (geoIdx >= 0 && discordIdx >= 0)) {
    headerDetected = true;
    col = { name: nameIdx >= 0 ? nameIdx : geoIdx, geo: geoIdx, discord: discordIdx };
  }

  const rows: RosterLine[] = [];
  for (const { l, n } of headerDetected ? nonEmpty.slice(1) : nonEmpty) {
    const cells = splitCsvLine(l, sep);
    const name = blank(cells[col.name]);
    const geo = col.geo >= 0 ? cleanHandle(blank(cells[col.geo])) : null;
    const discord = col.discord >= 0 ? blank(cells[col.discord]) : null;
    const displayName = name ?? geo;
    if (!displayName) {
      errors.push({ line: n, message: "No name on this line" });
      continue;
    }
    if (displayName.length > 60) {
      errors.push({ line: n, message: "Name is longer than 60 characters" });
      continue;
    }
    // Only numeric snowflakes are Discord user IDs; anything else (a handle) is ignored.
    const discordUserId = discord && /^\d{15,22}$/.test(discord) ? discord : null;
    rows.push({ line: n, name: displayName, geoguessrUsername: geo, discordUserId });
  }
  return { rows, errors, headerDetected };
}
