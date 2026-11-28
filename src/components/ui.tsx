/** Small shared UI primitives. Server-safe (no hooks). */
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = "", title }: { children: ReactNode; className?: string; title?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {title && <h2 className="font-semibold mb-3">{title}</h2>}
      {children}
    </section>
  );
}

const BADGE_TONES = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent/15 text-accent",
  gold: "bg-gold/15 text-gold",
  danger: "bg-danger/15 text-danger",
  warn: "bg-warn/15 text-warn",
  info: "bg-info/15 text-info",
} as const;

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: keyof typeof BADGE_TONES }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-3">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular">{value}</div>
      {hint && <div className="text-xs text-muted mt-0.5">{hint}</div>}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line p-8 text-center text-muted">{children}</div>;
}

/** Rank with medal colour for the podium. */
export function RankCell({ rank, tied }: { rank: number | null; tied?: boolean }) {
  if (rank === null) return <span className="text-muted">–</span>;
  const color = rank === 1 ? "text-gold" : rank === 2 ? "text-silver" : rank === 3 ? "text-bronze" : "";
  return (
    <span className={`font-semibold tabular ${color}`}>
      {tied ? "T-" : ""}
      {rank}
    </span>
  );
}

export const btn = {
  primary:
    "inline-flex items-center justify-center rounded-md bg-accent text-accent-fg font-medium px-3.5 py-2 text-sm hover:bg-accent-strong disabled:opacity-50",
  secondary:
    "inline-flex items-center justify-center rounded-md border border-line bg-surface px-3.5 py-2 text-sm hover:bg-surface-2 disabled:opacity-50",
  danger:
    "inline-flex items-center justify-center rounded-md bg-danger text-white font-medium px-3.5 py-2 text-sm hover:opacity-90 disabled:opacity-50",
};

export const input =
  "w-full rounded-md border border-line bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50";
