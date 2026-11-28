"use client";

import { useMemo, useState, useTransition } from "react";
import {
  diffGrids,
  matchPlayer,
  mergePaste,
  normalizeName,
  parseBulkPaste,
  type MatchResult,
  type PlayerLite,
  type Scores,
} from "@/lib/admin/scores";
import { Badge, Card, btn, input } from "@/components/ui";
import { createPlayersForPaste } from "../actions";

interface Props {
  rounds: number;
  max: number;
  seasonId: number;
  readOnly: boolean;
  players: PlayerLite[];
  rosterIds: number[];
  /** Current grid values (including unsaved grid edits). */
  current: Map<number, Scores>;
  saving: boolean;
  onPlayersCreated: (players: PlayerLite[]) => void;
  onError: (text: string) => void;
  onCommit: (rows: { playerId: number; scores: Scores }[], done: () => void) => void;
}

const EXAMPLE_WIDE = "player, r1, r2, r3, r4, r5, r6, r7, r8, r9, r10\nAlice, 4980, 3120, 5000, 2210, 4475, 3999, 4100, 1200, 4890, 3300";
const EXAMPLE_LONG = "player, round, score, distance\nAlice, 1, 4980, 12 m\nAlice, 2, 3120, 410 km";

/** "" = automatic match, "skip" = ignore this name, otherwise a player id. */
type Override = "" | "skip" | number;

export function BulkPaste(props: Props) {
  const { rounds, max, players, rosterIds, current, readOnly } = props;
  const [text, setText] = useState("");
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [creating, startCreating] = useTransition();

  const parsed = useMemo(() => (text.trim() ? parseBulkPaste(text, rounds, max) : null), [text, rounds, max]);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const sortedPlayers = useMemo(() => [...players].sort((a, b) => a.displayName.localeCompare(b.displayName)), [players]);

  const resolved = useMemo(() => {
    if (!parsed) return [];
    return parsed.rows.map((row) => {
      const key = normalizeName(row.name);
      const ov = overrides[key] ?? "";
      const match: MatchResult = matchPlayer(row.name, players, rosterIds);
      let playerId: number | null = null;
      if (ov === "skip") playerId = null;
      else if (typeof ov === "number") playerId = byId.has(ov) ? ov : null;
      else if (match.status === "matched") playerId = match.player.id;
      return { row, key, ov, match, playerId };
    });
  }, [parsed, overrides, players, rosterIds, byId]);

  const merged = useMemo(
    () =>
      mergePaste(
        current,
        resolved.filter((r) => r.playerId !== null).map((r) => ({ playerId: r.playerId!, cells: r.row.cells })),
        rounds,
      ),
    [resolved, current, rounds],
  );
  const changes = useMemo(() => diffGrids(current, merged, rounds), [current, merged, rounds]);
  const changedKeys = useMemo(() => new Set(changes.map((c) => `${c.playerId}:${c.round}`)), [changes]);

  const unmatched = resolved.filter((r) => r.ov === "" && r.match.status === "unmatched");
  const ambiguous = resolved.filter((r) => r.ov === "" && r.match.status === "ambiguous");
  const duplicateTargets = useMemo(() => {
    const seen = new Map<number, number>();
    for (const r of resolved) if (r.playerId !== null) seen.set(r.playerId, (seen.get(r.playerId) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([id]) => id));
  }, [resolved]);
  const hasDistances = parsed?.rows.some((r) => r.distances.some((d) => d !== undefined));

  const createUnmatched = () => {
    const names = unmatched.map((r) => r.row.name);
    if (!names.length) return;
    startCreating(async () => {
      try {
        const res = await createPlayersForPaste(props.seasonId, names);
        if (!res.ok) return props.onError(res.error);
        props.onPlayersCreated(res.players);
      } catch (e) {
        props.onError(e instanceof Error ? e.message : "Could not create players");
      }
    });
  };

  const commit = () => {
    const rows = [...merged.entries()]
      .filter(([id]) => changes.some((c) => c.playerId === id))
      .map(([playerId, scores]) => ({ playerId, scores }));
    if (!rows.length) return;
    props.onCommit(rows, () => {
      setText("");
      setOverrides({});
    });
  };

  return (
    <Card>
      <label htmlFor="bulk-paste" className="block text-sm font-medium mb-1">
        Paste scores
      </label>
      <p id="bulk-paste-help" className="mb-2 text-xs text-muted">
        One row per player (<code>player, r1, …, r{rounds}</code>) or one row per round (
        <code>player, round, score[, distance]</code>). Comma, tab or semicolon separated; a header row is optional. Players
        are matched by display name, slug or GeoGuessr username. Only cells in the paste change; blank cells are left as they
        are.
      </p>
      <textarea
        id="bulk-paste"
        aria-describedby="bulk-paste-help"
        className={`${input} font-mono min-h-40`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={EXAMPLE_WIDE}
        spellCheck={false}
        readOnly={readOnly}
      />
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <button type="button" className="text-accent hover:underline" onClick={() => setText(EXAMPLE_WIDE)} disabled={readOnly}>
          Insert wide example
        </button>
        <button type="button" className="text-accent hover:underline" onClick={() => setText(EXAMPLE_LONG)} disabled={readOnly}>
          Insert long example
        </button>
      </div>

      {parsed && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge tone="info">{parsed.format === "wide" ? "One row per player" : "One row per round"}</Badge>
            <Badge>
              Separator:{" "}
              {parsed.separator === "\t" ? "tab" : parsed.separator === "whitespace" ? "spaces" : `"${parsed.separator}"`}
            </Badge>
            {parsed.headerSkipped && <Badge>Header row skipped</Badge>}
            <Badge tone={changes.length ? "warn" : "neutral"}>
              {changes.length} cell change{changes.length === 1 ? "" : "s"}
            </Badge>
          </div>

          {(parsed.errors.length > 0 || parsed.warnings.length > 0) && (
            <ul className="space-y-1 text-sm" aria-label="Parse problems">
              {parsed.errors.map((e, i) => (
                <li key={`e${i}`} className="text-danger">
                  Line {e.line}: {e.message} (ignored)
                </li>
              ))}
              {parsed.warnings.map((w, i) => (
                <li key={`w${i}`} className="text-warn">
                  Line {w.line}: {w.message}
                </li>
              ))}
            </ul>
          )}

          {unmatched.length > 0 && (
            <div className="rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm">
              <p className="font-medium">
                {unmatched.length} unmatched name{unmatched.length === 1 ? "" : "s"}:{" "}
                {unmatched.map((r) => r.row.name).join(", ")}
              </p>
              <p className="mt-1 text-muted">
                Pick an existing player for each in the table below, or create them as new players (added to this
                season&apos;s roster). Unmatched rows are skipped.
              </p>
              <button
                type="button"
                className={`${btn.secondary} mt-2`}
                onClick={createUnmatched}
                disabled={creating || readOnly}
              >
                {creating ? "Creating…" : `Create ${unmatched.length} new player${unmatched.length === 1 ? "" : "s"}`}
              </button>
            </div>
          )}
          {ambiguous.length > 0 && (
            <p className="text-sm text-warn">
              {ambiguous.length} name{ambiguous.length === 1 ? " matches" : "s match"} several players. Choose one in the table.
            </p>
          )}
          {hasDistances && <p className="text-xs text-muted">Distances are shown for reference only and are not saved.</p>}

          <div className="-mx-4 sm:-mx-5 overflow-x-auto">
            <table className="w-full text-sm border-separate border-spacing-0">
              <caption className="sr-only">Bulk paste preview. Highlighted cells will change.</caption>
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 font-medium border-b border-line">
                    Pasted name
                  </th>
                  <th scope="col" className="px-3 py-2 font-medium border-b border-line">
                    Player
                  </th>
                  {Array.from({ length: rounds }, (_, r) => (
                    <th key={r} scope="col" className="px-2 py-2 text-right font-medium border-b border-line">
                      R{r + 1}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium border-b border-line">
                    Changes
                  </th>
                </tr>
              </thead>
              <tbody>
                {resolved.map(({ row, key, ov, match, playerId }) => {
                  const curr = playerId !== null ? current.get(playerId) : undefined;
                  const nChanges = playerId !== null ? changes.filter((c) => c.playerId === playerId).length : 0;
                  return (
                    <tr key={key}>
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-surface px-3 py-1.5 text-left font-medium whitespace-nowrap border-b border-line"
                      >
                        {row.name}
                        <div className="text-xs font-normal text-muted">line {row.lines.join(", ")}</div>
                      </th>
                      <td className="px-3 py-1.5 border-b border-line min-w-44">
                        <label className="sr-only" htmlFor={`map-${key}`}>
                          Player for {row.name}
                        </label>
                        <select
                          id={`map-${key}`}
                          className="w-full rounded-md border border-line bg-surface px-2 py-1 text-sm"
                          value={ov === "" ? (playerId ?? "") : String(ov)}
                          disabled={readOnly}
                          onChange={(e) => {
                            const v = e.target.value;
                            setOverrides((prev) => ({ ...prev, [key]: v === "skip" ? "skip" : v === "" ? "" : Number(v) }));
                          }}
                        >
                          <option value="">
                            {match.status === "matched" ? "" : match.status === "ambiguous" ? "— ambiguous, pick one —" : "— unmatched —"}
                          </option>
                          <option value="skip">Skip this row</option>
                          {(match.status === "ambiguous" ? match.candidates : []).map((p) => (
                            <option key={`c${p.id}`} value={p.id}>
                              {p.displayName} ({p.slug}) ★
                            </option>
                          ))}
                          {sortedPlayers.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.displayName} ({p.slug})
                            </option>
                          ))}
                        </select>
                        {match.status === "matched" && ov === "" && (
                          <div className="mt-0.5 text-xs text-muted">
                            matched by {match.via === "displayName" ? "name" : match.via === "slug" ? "slug" : "GeoGuessr username"}
                          </div>
                        )}
                        {playerId !== null && duplicateTargets.has(playerId) && (
                          <div className="mt-0.5 text-xs text-warn">Several pasted names map to this player</div>
                        )}
                        {playerId !== null && !rosterIds.includes(playerId) && (
                          <div className="mt-0.5 text-xs text-info">Not in the season roster</div>
                        )}
                      </td>
                      {Array.from({ length: rounds }, (_, r) => {
                        const v = row.cells[r];
                        const before = curr?.[r] ?? null;
                        const changed = playerId !== null && changedKeys.has(`${playerId}:${r + 1}`);
                        const d = row.distances[r];
                        return (
                          <td
                            key={r}
                            className={`px-2 py-1.5 text-right tabular border-b border-line whitespace-nowrap ${
                              changed ? "bg-warn/20 font-semibold" : v === undefined ? "text-muted" : ""
                            }`}
                            title={
                              changed
                                ? `${before ?? "blank"} → ${v}`
                                : v === undefined
                                  ? "Not in paste (unchanged)"
                                  : undefined
                            }
                          >
                            {v !== undefined ? v : before ?? ""}
                            {changed && before !== null && (
                              <div className="text-xs font-normal text-muted line-through">{before}</div>
                            )}
                            {d !== undefined && <div className="text-xs font-normal text-muted">{fmtDist(d)}</div>}
                          </td>
                        );
                      })}
                      <td className="px-3 py-1.5 text-right tabular border-b border-line">
                        {playerId === null ? <span className="text-muted">skipped</span> : nChanges}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-muted">
              Applies on top of the grid, including any unsaved grid edits for these players.
            </p>
            <button
              type="button"
              className={`${btn.primary} ml-auto`}
              disabled={readOnly || props.saving || changes.length === 0}
              onClick={commit}
            >
              {props.saving ? "Saving…" : `Save ${changes.length} change${changes.length === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

function fmtDist(m: number): string {
  return m >= 1000 ? `${(m / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })} km` : `${Math.round(m)} m`;
}
