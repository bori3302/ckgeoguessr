/** Tiny in-memory fixed-window rate limiter (per server instance). Good enough for a login form. */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryInS: number } {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryInS: 0 };
  }
  b.count++;
  if (b.count > limit) return { ok: false, retryInS: Math.ceil((b.resetAt - now) / 1000) };
  return { ok: true, retryInS: 0 };
}

export function resetRateLimit(key: string) {
  buckets.delete(key);
}

/** True when `key` is currently over `limit` (does not count an attempt). */
export function isRateLimited(key: string, limit: number): { limited: boolean; retryInS: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt <= now || b.count < limit) return { limited: false, retryInS: 0 };
  return { limited: true, retryInS: Math.ceil((b.resetAt - now) / 1000) };
}

/**
 * Client IP for rate limiting, taken only from sources we trust.
 * X-Forwarded-For is client-controlled unless a proxy we run appends to it, so it is
 * ignored unless TRUSTED_PROXY_HOPS (number of trusted proxies in front of the app) is
 * set; then the entry that many hops from the right is used. TRUST_X_REAL_IP=1 trusts
 * an x-real-ip header that the proxy overwrites. Otherwise every client shares one bucket.
 */
export function trustedClientIp(h: { get(name: string): string | null }): string {
  const hops = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "0", 10);
  if (Number.isInteger(hops) && hops > 0) {
    const chain = (h.get("x-forwarded-for") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const ip = chain[chain.length - hops];
    if (ip) return ip;
  }
  if (process.env.TRUST_X_REAL_IP === "1") {
    const ip = h.get("x-real-ip")?.trim();
    if (ip) return ip;
  }
  return "direct";
}
