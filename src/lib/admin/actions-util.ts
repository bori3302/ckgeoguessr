/** Shared helpers for admin server actions. */
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import type { Session } from "@/lib/auth";

/** Audit-log actor string: "Name (discord:123)". */
export function actorOf(session: Session): string {
  return `${session.name} (${session.sub})`;
}

/** Return value of form server actions used with useActionState. */
export interface ActionState {
  ok?: string;
  error?: string;
  /** Bumped on each result so the client can react to repeated identical messages. */
  at?: number;
}

export const initialActionState: ActionState = {};

/**
 * Runs an action body and converts thrown errors into `{ error }`.
 * Redirects / notFound are rethrown so Next can handle them.
 * The body MUST call requireAdmin()/requireOwner() itself, first.
 */
export async function runAction(fn: () => Promise<string | void>): Promise<ActionState> {
  try {
    const msg = await fn();
    return { ok: msg || "Saved.", at: Date.now() };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ZodError) {
      return {
        error: e.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; "),
        at: Date.now(),
      };
    }
    return { error: e instanceof Error ? e.message : "Something went wrong.", at: Date.now() };
  }
}

/** Convert FormData into a plain object (last value wins; empty strings kept). */
export function formObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

/** Trimmed string or null when blank. */
export function blankToNull(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
}

export const isChecked = (fd: FormData, name: string) => {
  const v = fd.get(name);
  return v === "on" || v === "true" || v === "1";
};

/** Error for a Prisma unique-constraint violation (P2002), else null. */
export function uniqueViolation(e: unknown): string | null {
  if (e && typeof e === "object" && "code" in e && (e as { code?: string }).code === "P2002") {
    const target = (e as { meta?: { target?: unknown } }).meta?.target;
    return `Already exists (${Array.isArray(target) ? target.join(", ") : String(target ?? "unique field")}).`;
  }
  return null;
}
