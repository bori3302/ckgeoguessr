/** Flat before/after diff of two JSON values, for the audit log. */
export interface DiffRow {
  path: string;
  before: string | undefined;
  after: string | undefined;
}

function flatten(v: unknown, prefix: string, out: Map<string, string>) {
  if (v !== null && typeof v === "object" && !Array.isArray(v)) {
    const entries = Object.entries(v as Record<string, unknown>);
    if (!entries.length && prefix) out.set(prefix, "{}");
    for (const [k, val] of entries) flatten(val, prefix ? `${prefix}.${k}` : k, out);
    return;
  }
  const s = typeof v === "string" ? (v.length > 300 ? `${JSON.stringify(v.slice(0, 300))}…` : JSON.stringify(v)) : JSON.stringify(v);
  out.set(prefix || "(value)", s ?? "undefined");
}

export function safeParse(json: string | null): unknown {
  if (json === null) return undefined;
  try {
    return JSON.parse(json);
  } catch {
    return json;
  }
}

export function jsonDiff(beforeJson: string | null, afterJson: string | null): DiffRow[] {
  const b = new Map<string, string>();
  const a = new Map<string, string>();
  const bv = safeParse(beforeJson);
  const av = safeParse(afterJson);
  if (bv !== undefined) flatten(bv, "", b);
  if (av !== undefined) flatten(av, "", a);
  const keys = [...new Set([...b.keys(), ...a.keys()])];
  return keys.filter((k) => b.get(k) !== a.get(k)).map((k) => ({ path: k, before: b.get(k), after: a.get(k) }));
}
