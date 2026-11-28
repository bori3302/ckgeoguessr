"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { computeChallenge, fmtPts } from "@/lib/scoring/engine";
import type { LeagueSettings } from "@/lib/scoring/settings";
import { diffGrids, parseRowValues, type PlayerLite, type Scores } from "@/lib/admin/scores";
import { Badge, Card, RankCell, btn, input } from "@/components/ui";
import { saveChallengeScores } from "../actions";
import { BulkPaste } from "./bulk-paste";

export interface EditorChallenge {
  id: number;
  index: number;
  isFinale: boolean;
  finalized: boolean;
  roundsCount: number;
  closed: boolean;
  seasonId: number;
  seasonNumber: number;
}

interface Props {
  version: string;
  challenge: EditorChallenge;
  settings: LeagueSettings;
  players: PlayerLite[];
  rosterIds: number[];
  initialScores: { playerId: number; scores: Scores }[];
  dqIds: number[];
}

type Cell = { ok: true; value: number | null } | { ok: false };

function parseCell(s: string, max: number): Cell {
  const t = s.trim();
  if (t === "") return { ok: true, value: null };
  if (!/^\d+$/.test(t)) return { ok: false };
  const n = Number(t);
  return n <= max ? { ok: true, value: n } : { ok: false };
}

const toStrings = (s: Scores | undefined, rounds: number) =>
  Array.from({ length: rounds }, (_, i) => (s?.[i] ?? null) === null ? "" : String(s![i]));

function buildInitial(props: Props) {
  const rounds = props.challenge.roundsCount;
  const baseline = new Map<number, Scores>(props.initialScores.map((r) => [r.playerId, r.scores]));
  const byId = new Map(props.players.map((p) => [p.id, p]));
  const ids = [...new Set([...props.rosterIds, ...baseline.keys()])].filter((id) => byId.has(id));
  ids.sort((a, b) => byId.get(a)!.displayName.localeCompare(byId.get(b)!.displayName));
  const values: Record<number, string[]> = {};
  for (const id of ids) values[id] = toStrings(baseline.get(id), rounds);
  return { baseline, rowIds: ids, values };
}

export function ScoreEditor(props: Props) {
  const { challenge, settings, rosterIds, dqIds } = props;
  const rounds = challenge.roundsCount;
  const max = settings.maxPointsPerRound;
  const readOnly = challenge.finalized;
  const router = useRouter();

  const [init] = useState(() => buildInitial(props));
  const [baseline, setBaseline] = useState(init.baseline);
  const [rowIds, setRowIds] = useState(init.rowIds);
  const [values, setValues] = useState(init.values);
  const [extraPlayers, setExtraPlayers] = useState<PlayerLite[]>([]);
  const [tab, setTab] = useState<"grid" | "bulk">("grid");
  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const gridRef = useRef<HTMLDivElement>(null);

  const allPlayers = useMemo(() => {
    const m = new Map<number, PlayerLite>();
    for (const p of [...props.players, ...extraPlayers]) m.set(p.id, p);
    return m;
  }, [props.players, extraPlayers]);
  const dqSet = useMemo(() => new Set(dqIds), [dqIds]);
  const rosterSet = useMemo(() => new Set(rosterIds), [rosterIds]);

  // --- Derived grid state ----------------------------------------------------
  const parsed = useMemo(() => {
    const out = new Map<number, Cell[]>();
    for (const id of rowIds) out.set(id, (values[id] ?? []).map((s) => parseCell(s, max)));
    return out;
  }, [rowIds, values, max]);

  const invalidCount = useMemo(
    () => [...parsed.values()].reduce((n, cells) => n + cells.filter((c) => !c.ok).length, 0),
    [parsed],
  );

  /** Current grid as score arrays (invalid cells treated as unchanged from baseline). */
  const current = useMemo(() => {
    const m = new Map<number, Scores>();
    for (const [id, cells] of parsed) {
      const base = baseline.get(id);
      m.set(
        id,
        cells.map((c, r) => (c.ok ? c.value : (base?.[r] ?? null))),
      );
    }
    return m;
  }, [parsed, baseline]);

  const changes = useMemo(() => diffGrids(baseline, current, rounds), [baseline, current, rounds]);
  const changedKeys = useMemo(() => new Set(changes.map((c) => `${c.playerId}:${c.round}`)), [changes]);
  const dirty = changes.length > 0 || invalidCount > 0;

  // Re-sync with the server when saved data changes and there are no local edits.
  const [seenVersion, setSeenVersion] = useState(props.version);
  if (props.version !== seenVersion) {
    setSeenVersion(props.version);
    if (!dirty) {
      const next = buildInitial(props);
      setBaseline(next.baseline);
      setRowIds((prev) => [...next.rowIds, ...prev.filter((id) => !next.rowIds.includes(id))]);
      setValues((prev) => ({ ...prev, ...next.values }));
    }
  }

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.kind === "ok" ? 4000 : 8000);
    return () => clearTimeout(t);
  }, [toast]);

  // --- Live preview ------------------------------------------------------------
  const preview = useMemo(
    () =>
      computeChallenge(
        settings,
        { id: challenge.id, index: challenge.index, isFinale: challenge.isFinale, roundsCount: rounds, closed: true },
        [...current.entries()].map(([playerId, scores]) => ({ playerId, scores, dq: dqSet.has(playerId) })),
      ),
    [settings, challenge.id, challenge.index, challenge.isFinale, rounds, current, dqSet],
  );
  const resultById = useMemo(() => new Map(preview.results.map((r) => [r.playerId, r])), [preview]);

  // --- Editing -------------------------------------------------------------------
  const setCell = (id: number, r: number, v: string) =>
    setValues((prev) => {
      const row = [...(prev[id] ?? Array(rounds).fill(""))];
      row[r] = v.replace(/[^\d]/g, "").slice(0, 6);
      return { ...prev, [id]: row };
    });

  const focusCell = useCallback((row: number, col: number) => {
    const el = gridRef.current?.querySelector<HTMLInputElement>(`input[data-row="${row}"][data-col="${col}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  }, []);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, row: number, col: number) => {
    const el = e.currentTarget;
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0;
    const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length;
    let target: [number, number] | null = null;
    if (e.key === "Enter") target = e.shiftKey ? [row - 1, col] : [row + 1, col];
    else if (e.key === "ArrowDown") target = [row + 1, col];
    else if (e.key === "ArrowUp") target = [row - 1, col];
    else if (e.key === "ArrowLeft" && (atStart || el.selectionStart !== el.selectionEnd)) target = [row, col - 1];
    else if (e.key === "ArrowRight" && (atEnd || el.selectionStart !== el.selectionEnd)) target = [row, col + 1];
    else if (e.key === "Escape") {
      const id = rowIds[row];
      const base = baseline.get(id)?.[col] ?? null;
      setCell(id, col, base === null ? "" : String(base));
      return;
    }
    if (!target) return;
    e.preventDefault();
    let [r, c] = target;
    if (e.key === "Enter" && r >= rowIds.length) [r, c] = [0, col + 1 < rounds ? col + 1 : 0];
    if (r < 0 || r >= rowIds.length || c < 0 || c >= rounds) return;
    focusCell(r, c);
  };

  const onPaste = (e: React.ClipboardEvent<HTMLInputElement>, row: number, col: number) => {
    const text = e.clipboardData.getData("text");
    let lines = parseRowValues(text);
    if (lines.length === 0 || (lines.length === 1 && lines[0].length <= 1)) return; // single value: default paste
    e.preventDefault();
    // Drop a leading name column if the pasted row starts with text.
    lines = lines.map((cells) => (cells.length && /[a-z]/i.test(cells[0]) ? cells.slice(1) : cells));
    setValues((prev) => {
      const next = { ...prev };
      lines.forEach((cells, i) => {
        const id = rowIds[row + i];
        if (id === undefined) return;
        const r = [...(next[id] ?? Array(rounds).fill(""))];
        cells.forEach((v, j) => {
          if (col + j < rounds) r[col + j] = v.replace(/[^\d]/g, "");
        });
        next[id] = r;
      });
      return next;
    });
  };

  const addPlayer = (p: PlayerLite) => {
    if (!allPlayers.has(p.id)) setExtraPlayers((prev) => [...prev, p]);
    setRowIds((prev) => (prev.includes(p.id) ? prev : [...prev, p.id]));
    setValues((prev) => (prev[p.id] ? prev : { ...prev, [p.id]: Array(rounds).fill("") }));
  };

  const removeRow = (id: number) => {
    setRowIds((prev) => prev.filter((x) => x !== id));
    setValues((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const resetAll = () => {
    const v: Record<number, string[]> = {};
    for (const id of rowIds) v[id] = toStrings(baseline.get(id), rounds);
    setValues(v);
  };

  // --- Saving ------------------------------------------------------------------
  const commit = (rows: { playerId: number; scores: Scores }[], onDone?: () => void) => {
    startSaving(async () => {
      try {
        const res = await saveChallengeScores(challenge.id, rows);
        if (!res.ok) {
          setToast({ kind: "error", text: res.error });
          return;
        }
        setBaseline((prev) => {
          const next = new Map(prev);
          for (const r of rows) next.set(r.playerId, r.scores);
          return next;
        });
        setValues((prev) => {
          const next = { ...prev };
          for (const r of rows) next[r.playerId] = toStrings(r.scores, rounds);
          return next;
        });
        setRowIds((prev) => [...prev, ...rows.map((r) => r.playerId).filter((id) => !prev.includes(id))]);
        setToast({
          kind: "ok",
          text: res.changed ? `Saved ${res.changed} cell${res.changed === 1 ? "" : "s"}. Standings updated.` : "No changes to save.",
        });
        onDone?.();
        router.refresh();
      } catch (err) {
        setToast({ kind: "error", text: err instanceof Error ? err.message : "Save failed" });
      }
    });
  };

  const saveGrid = () => {
    if (invalidCount > 0) {
      setToast({ kind: "error", text: `Fix ${invalidCount} invalid cell${invalidCount === 1 ? "" : "s"} first (0–${max}).` });
      return;
    }
    const touched = [...new Set(changes.map((c) => c.playerId))];
    commit(touched.map((id) => ({ playerId: id, scores: current.get(id)! })));
  };

  // --- Add player search ---------------------------------------------------------
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return [...allPlayers.values()]
      .filter((p) => !rowIds.includes(p.id))
      .filter(
        (p) =>
          p.displayName.toLowerCase().includes(q) ||
          p.slug.includes(q) ||
          (p.geoguessrUsername ?? "").toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query, allPlayers, rowIds]);

  const name = (id: number) => allPlayers.get(id)?.displayName ?? `#${id}`;
  const sniperRound = preview.sniperRound;

  return (
    <div className="space-y-6">
      {readOnly && (
        <div className="rounded-lg border border-warn/40 bg-warn/10 p-3 text-sm" role="note">
          This challenge is <strong>finalized</strong>, so scores are read-only. To make changes, unlock it on the{" "}
          <Link href={`/admin/challenges?season=${challenge.seasonNumber}`} className="text-accent underline">
            challenge admin page
          </Link>
          .
        </div>
      )}
      {!challenge.closed && (
        <p className="text-sm text-muted">
          This challenge is still open. The preview below shows provisional results as if it had closed.
        </p>
      )}

      <div role="tablist" aria-label="Score entry mode" className="flex gap-1 border-b border-line">
        {(["grid", "bulk"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
              tab === t ? "border-accent text-accent" : "border-transparent text-muted hover:text-text"
            }`}
          >
            {t === "grid" ? "Grid editor" : "Bulk paste"}
          </button>
        ))}
      </div>

      {tab === "grid" ? (
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="text-sm" aria-live="polite">
              {invalidCount > 0 ? (
                <Badge tone="danger">{invalidCount} invalid</Badge>
              ) : changes.length > 0 ? (
                <Badge tone="warn">
                  {changes.length} unsaved change{changes.length === 1 ? "" : "s"}
                </Badge>
              ) : (
                <Badge>All changes saved</Badge>
              )}
            </div>
            <div className="ml-auto flex gap-2">
              <button type="button" className={btn.secondary} onClick={resetAll} disabled={!dirty || saving || readOnly}>
                Discard
              </button>
              <button type="button" className={btn.primary} onClick={saveGrid} disabled={!dirty || saving || readOnly}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>

          <div ref={gridRef} className="-mx-4 sm:-mx-5 overflow-x-auto">
            <table className="w-full text-sm border-separate border-spacing-0">
              <caption className="sr-only">
                Round scores. Blank means the round was not played. Enter or arrow keys move between cells; paste a row of
                numbers to fill it.
              </caption>
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 font-medium border-b border-line">
                    Player
                  </th>
                  {Array.from({ length: rounds }, (_, r) => (
                    <th
                      key={r}
                      scope="col"
                      className={`px-1 py-2 text-center font-medium border-b border-line ${
                        sniperRound === r + 1 ? "text-accent" : ""
                      }`}
                      title={sniperRound === r + 1 ? "Sniper (hardest) round" : undefined}
                    >
                      R{r + 1}
                      {sniperRound === r + 1 && <span aria-label="sniper round"> ◎</span>}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-right font-medium border-b border-line">
                    Total
                  </th>
                  <th scope="col" className="px-2 py-2 border-b border-line">
                    <span className="sr-only">Row actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rowIds.map((id, row) => {
                  const cells = parsed.get(id) ?? [];
                  const total = (current.get(id) ?? []).reduce<number>((a, b) => a + (b ?? 0), 0);
                  const played = (current.get(id) ?? []).filter((v) => v !== null).length;
                  const canRemove = !rosterSet.has(id) && !baseline.has(id);
                  return (
                    <tr key={id} className="hover:bg-surface-2/50">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-surface px-3 py-1 text-left font-medium whitespace-nowrap border-b border-line max-w-40 truncate"
                      >
                        <span className="truncate">{name(id)}</span>
                        {!rosterSet.has(id) && (
                          <span className="ml-1">
                            <Badge tone="info">not in roster</Badge>
                          </span>
                        )}
                        {dqSet.has(id) && (
                          <span className="ml-1">
                            <Badge tone="danger">DQ</Badge>
                          </span>
                        )}
                      </th>
                      {Array.from({ length: rounds }, (_, r) => {
                        const c = cells[r];
                        const invalid = c && !c.ok;
                        const changed = changedKeys.has(`${id}:${r + 1}`);
                        const base = baseline.get(id)?.[r] ?? null;
                        return (
                          <td key={r} className="px-0.5 py-1 border-b border-line">
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="off"
                              aria-label={`${name(id)} round ${r + 1}`}
                              aria-invalid={invalid || undefined}
                              title={changed ? `Was ${base ?? "blank"}` : invalid ? `Must be 0–${max}` : undefined}
                              data-row={row}
                              data-col={r}
                              readOnly={readOnly}
                              value={values[id]?.[r] ?? ""}
                              onChange={(e) => setCell(id, r, e.target.value)}
                              onKeyDown={(e) => onKeyDown(e, row, r)}
                              onPaste={readOnly ? undefined : (e) => onPaste(e, row, r)}
                              onFocus={(e) => e.currentTarget.select()}
                              className={`w-16 rounded border px-1.5 py-1 text-right tabular focus:outline-none focus:ring-2 focus:ring-accent/50 ${
                                invalid
                                  ? "border-danger bg-danger/10"
                                  : changed
                                    ? "border-warn bg-warn/15"
                                    : "border-line bg-surface"
                              } ${readOnly ? "opacity-70" : ""}`}
                            />
                          </td>
                        );
                      })}
                      <td className="px-3 py-1 text-right tabular font-semibold border-b border-line whitespace-nowrap">
                        {played ? total.toLocaleString("en-US") : <span className="text-muted">–</span>}
                      </td>
                      <td className="px-2 py-1 border-b border-line">
                        {canRemove && !readOnly && (
                          <button
                            type="button"
                            className="text-muted hover:text-danger"
                            onClick={() => removeRow(id)}
                            aria-label={`Remove ${name(id)} from the grid`}
                          >
                            ×
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {rowIds.length === 0 && (
                  <tr>
                    <td colSpan={rounds + 3} className="px-3 py-6 text-center text-muted">
                      No roster players yet. Add a player below.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {!readOnly && (
            <div className="mt-4 max-w-sm">
              <label htmlFor="add-player" className="block text-sm font-medium mb-1">
                Add a player not in the roster
              </label>
              <input
                id="add-player"
                type="search"
                className={input}
                placeholder="Search by name, slug or GeoGuessr username"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoComplete="off"
              />
              {query.trim() && (
                <ul className="mt-1 rounded-md border border-line bg-surface divide-y divide-line" aria-label="Matching players">
                  {matches.length === 0 && <li className="px-3 py-2 text-sm text-muted">No matching players.</li>}
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm hover:bg-surface-2"
                        onClick={() => {
                          addPlayer(p);
                          setQuery("");
                        }}
                      >
                        {p.displayName}
                        <span className="ml-2 text-muted">
                          {p.slug}
                          {p.geoguessrUsername ? ` · ${p.geoguessrUsername}` : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p className="mt-3 text-xs text-muted">
            Tab / Enter / arrow keys move between cells. Esc reverts a cell. Paste tab- or space-separated numbers into a cell
            to fill the row (multiple lines fill the rows below). Blank = not played.
          </p>
        </Card>
      ) : (
        <BulkPaste
          rounds={rounds}
          max={max}
          seasonId={challenge.seasonId}
          readOnly={readOnly}
          players={[...allPlayers.values()]}
          rosterIds={rosterIds}
          current={current}
          saving={saving}
          onPlayersCreated={(ps) => {
            setExtraPlayers((prev) => [...prev, ...ps]);
            setToast({ kind: "ok", text: `Created ${ps.length} player${ps.length === 1 ? "" : "s"} and added to the roster.` });
            router.refresh();
          }}
          onError={(text) => setToast({ kind: "error", text })}
          onCommit={(rows, done) => commit(rows, done)}
        />
      )}

      <Card title="Live preview">
        <p className="mb-3 text-sm text-muted">
          Computed from the grid{dirty ? " (including unsaved changes)" : ""}.{" "}
          {challenge.isFinale && <>Finale: placement points ×{settings.finaleMultiplier}. </>}
          {sniperRound !== null ? (
            <>
              Sniper round: <strong>R{sniperRound}</strong> (avg{" "}
              {Math.round(preview.roundAverages[sniperRound - 1] ?? 0).toLocaleString("en-US")}) — top score{" "}
              {preview.sniperTopScore?.toLocaleString("en-US")} by{" "}
              {preview.sniperWinnerIds.map(name).join(", ")}.
            </>
          ) : (
            "No rounds played yet."
          )}
        </p>
        <div className="-mx-4 sm:-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="px-3 py-2 font-medium">Rank</th>
                <th scope="col" className="sticky left-0 bg-surface px-3 py-2 font-medium">Player</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">Total</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">Rds</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">Place</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">5K</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">Sniper</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">Cons.</th>
                <th scope="col" className="px-3 py-2 font-medium text-right">League pts</th>
              </tr>
            </thead>
            <tbody>
              {rowIds
                .map((id) => resultById.get(id))
                .filter((r): r is NonNullable<typeof r> => !!r)
                .sort(
                  (a, b) =>
                    (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
                    b.rawTotal - a.rawTotal ||
                    name(a.playerId).localeCompare(name(b.playerId)),
                )
                .map((r) => (
                  <tr key={r.playerId} className={`border-b border-line last:border-0 ${r.dnf || r.dq ? "text-muted" : ""}`}>
                    <td className="px-3 py-1.5">
                      {r.dq ? <Badge tone="danger">DQ</Badge> : r.dnf ? <Badge>DNF</Badge> : <RankCell rank={r.rank} tied={r.tied} />}
                    </td>
                    <th scope="row" className="sticky left-0 bg-surface px-3 py-1.5 text-left font-medium whitespace-nowrap">
                      {name(r.playerId)}
                    </th>
                    <td className="px-3 py-1.5 text-right tabular">{r.roundsPlayed ? r.rawTotal.toLocaleString("en-US") : "–"}</td>
                    <td className="px-3 py-1.5 text-right tabular">{r.roundsPlayed}</td>
                    <td className="px-3 py-1.5 text-right tabular">{fmtPts(r.placementPoints)}</td>
                    <td className="px-3 py-1.5 text-right tabular">{r.bonus5k ? `+${fmtPts(r.bonus5k)}` : "–"}</td>
                    <td className="px-3 py-1.5 text-right tabular">{r.bonusSniper ? `+${fmtPts(r.bonusSniper)}` : "–"}</td>
                    <td className="px-3 py-1.5 text-right tabular">{r.bonusConsistency ? `+${fmtPts(r.bonusConsistency)}` : "–"}</td>
                    <td className="px-3 py-1.5 text-right tabular font-semibold">{fmtPts(r.leaguePoints)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>

      {toast && (
        <div
          role={toast.kind === "error" ? "alert" : "status"}
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:max-w-sm z-50 rounded-lg border px-4 py-3 text-sm shadow-lg ${
            toast.kind === "ok" ? "border-accent/40 bg-surface text-text" : "border-danger/40 bg-surface text-danger"
          }`}
        >
          <div className="flex items-start gap-3">
            <span className="flex-1">{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="text-muted hover:text-text">
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
