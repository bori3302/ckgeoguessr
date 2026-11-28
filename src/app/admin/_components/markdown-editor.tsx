"use client";
import { useState } from "react";
import { Markdown } from "@/components/markdown";
import { input } from "@/components/ui";

/** Markdown textarea with a live preview (side by side on wide screens, tabs on phones). */
export function MarkdownEditor({ name, defaultValue, label }: { name: string; defaultValue: string; label: string }) {
  const [value, setValue] = useState(defaultValue);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const id = `md-${name}-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 lg:hidden" role="tablist" aria-label={`${label} editor`}>
        {(["write", "preview"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-md px-2.5 py-1 text-sm ${tab === t ? "bg-surface-2 font-medium" : "text-muted"}`}
          >
            {t === "write" ? "Write" : "Preview"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={tab === "write" ? "" : "hidden lg:block"}>
          <label htmlFor={id} className="mb-1 block text-sm font-medium">
            {label} (Markdown)
          </label>
          <textarea
            id={id}
            name={name}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            rows={22}
            className={`${input} font-mono text-xs leading-relaxed`}
            spellCheck
          />
        </div>
        <div className={tab === "preview" ? "" : "hidden lg:block"}>
          <div className="mb-1 text-sm font-medium">Preview</div>
          <div className="max-h-[34rem] min-h-40 overflow-auto rounded-md border border-line bg-bg p-3">
            {value.trim() ? <Markdown>{value}</Markdown> : <p className="text-sm text-muted">Nothing to preview.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
