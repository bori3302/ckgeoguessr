import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Strip inline markdown so headings in the source match the rendered heading text. */
function plain(md: string): string {
  return md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .trim();
}

export function headingId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "section"
  );
}

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "object" && "props" in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return "";
}

/** All `## ` headings of a markdown document, for an in-page section nav. */
export function extractSections(md: string): { id: string; title: string }[] {
  const out: { id: string; title: string }[] = [];
  let inFence = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence) continue;
    const m = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) {
      const title = plain(m[1]);
      out.push({ id: headingId(title), title });
    }
  }
  return out;
}

/** Markdown renderer whose h2/h3 headings get ids, so jump links work. Raw HTML is not rendered. */
export function SectionMarkdown({ children }: { children: string }) {
  return (
    <div className="prose-league">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children: c }) => (
            <h2 id={headingId(textOf(c))} className="scroll-mt-20">
              {c}
            </h2>
          ),
          h3: ({ children: c }) => (
            <h3 id={headingId(textOf(c))} className="scroll-mt-20">
              {c}
            </h3>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Jump-link list for the sections of a page. */
export function SectionNav({ sections, label = "On this page" }: { sections: { id: string; title: string }[]; label?: string }) {
  if (sections.length < 2) return null;
  return (
    <nav aria-label={label} className="rounded-xl border border-line bg-surface p-4">
      <h2 className="text-xs uppercase tracking-wide text-muted mb-2">{label}</h2>
      <ol className="space-y-1.5 text-sm">
        {sections.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className="text-muted hover:text-text hover:underline">
              {s.title}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
