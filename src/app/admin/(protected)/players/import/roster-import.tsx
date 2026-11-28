"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { btn, input } from "@/components/ui";
import { Badge } from "@/components/ui";
import { commitRosterImport, previewRosterImport, type RosterPreview } from "@/lib/admin/player-actions";
import type { ActionState } from "@/lib/admin/actions-util";
import { ActionMessage } from "../../../_components/action-form";

const ACTION_LABEL = {
  new: { text: "New player", tone: "accent" },
  existing: { text: "Add existing", tone: "info" },
  on_roster: { text: "Already on roster", tone: "neutral" },
  duplicate: { text: "Duplicate line", tone: "warn" },
} as const;

export function RosterImport({ seasons, defaultSeasonId }: { seasons: { id: number; name: string }[]; defaultSeasonId: number }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [seasonId, setSeasonId] = useState(defaultSeasonId);
  const [preview, setPreview] = useState<RosterPreview | null>(null);
  const [previewKey, setPreviewKey] = useState("");
  const [result, setResult] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const key = `${seasonId}\n${text}`;
  const stale = preview !== null && previewKey !== key;

  const runPreview = () =>
    start(async () => {
      setResult({});
      const r = await previewRosterImport(text, seasonId);
      if ("error" in r) {
        setPreview(null);
        setResult({ error: r.error });
      } else {
        setPreview(r);
        setPreviewKey(key);
      }
    });

  const commit = () =>
    start(async () => {
      const r = await commitRosterImport(text, seasonId);
      setResult(r);
      if (r.ok) {
        setPreview(null);
        setText("");
        router.refresh();
      }
    });

  const counts = preview
    ? {
        new: preview.rows.filter((r) => r.action === "new").length,
        existing: preview.rows.filter((r) => r.action === "existing").length,
        skip: preview.rows.filter((r) => r.action === "on_roster" || r.action === "duplicate").length,
      }
    : null;

  return (
    <div className="space-y-4">
      <label className="block max-w-sm text-sm">
        <span className="mb-1 block font-medium">Season roster</span>
        <select className={input} value={seasonId} onChange={(e) => setSeasonId(Number(e.target.value))}>
          {seasons.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Paste names or CSV</span>
        <textarea
          className={`${input} font-mono text-xs`}
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Alice\nBob,bob_gg,123456789012345678\n\nor paste a Google Form CSV export with a header row"}
        />
        <span className="mt-1 block text-xs text-muted">
          One player per line, or <code>name,geoguessrUsername,discordId</code>. A header row (e.g. from a Google Form export) is
          detected and columns containing “name”, “GeoGuessr” and “Discord” are used. Players are matched by Discord ID, then
          GeoGuessr username, then name.
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn.secondary} onClick={runPreview} disabled={pending || !text.trim()}>
          {pending && !preview ? "Checking…" : "Preview"}
        </button>
        {preview && (
          <button
            type="button"
            className={btn.primary}
            onClick={commit}
            disabled={pending || stale || (counts!.new === 0 && counts!.existing === 0)}
          >
            {pending ? "Importing…" : `Import ${counts!.new} new + ${counts!.existing} existing`}
          </button>
        )}
      </div>
      <ActionMessage state={result} />
      {stale && <p className="text-sm text-warn">The paste or season changed. Preview again before importing.</p>}

      {preview && (
        <div className="space-y-3">
          <p className="text-sm text-muted">
            {preview.rows.length} line{preview.rows.length === 1 ? "" : "s"} for {preview.seasonName}
            {preview.headerDetected ? " (header row detected and skipped)" : ""}: {counts!.new} new, {counts!.existing} existing to
            add, {counts!.skip} skipped.
          </p>
          {preview.errors.length > 0 && (
            <ul className="text-sm text-danger">
              {preview.errors.map((e) => (
                <li key={e.line}>
                  Line {e.line}: {e.message}
                </li>
              ))}
            </ul>
          )}
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-3 py-2">Line</th>
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2">GeoGuessr</th>
                  <th scope="col" className="px-3 py-2">Discord ID</th>
                  <th scope="col" className="px-3 py-2">Result</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.line} className="border-b border-line last:border-0">
                    <td className="px-3 py-1.5 tabular text-muted">{r.line}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">{r.name}</td>
                    <td className="px-3 py-1.5 text-muted">{r.geoguessrUsername ?? "–"}</td>
                    <td className="px-3 py-1.5 text-muted tabular">{r.discordUserId ?? "–"}</td>
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <Badge tone={ACTION_LABEL[r.action].tone}>{ACTION_LABEL[r.action].text}</Badge>
                      {r.playerName && (
                        <span className="ml-2 text-xs text-muted">
                          = {r.playerName}
                          {r.matchedBy ? ` (by ${r.matchedBy})` : ""}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
