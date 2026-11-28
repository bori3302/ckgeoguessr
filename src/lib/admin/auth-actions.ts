"use server";
import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, destroySession } from "@/lib/auth";
import { logAudit } from "@/lib/league";
import type { ActionState } from "./actions-util";
import { isRateLimited, rateLimit, resetRateLimit, trustedClientIp } from "./rate-limit";

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest();

async function clientIp(): Promise<string> {
  return trustedClientIp(await headers());
}

const WINDOW_MS = 15 * 60 * 1000;
/** Failed attempts allowed across all clients per window, so IP spoofing cannot bypass the limit. */
const GLOBAL_FAIL_KEY = "pw:global-fail";
const GLOBAL_FAIL_LIMIT = 20;

/** Owner password login (bootstrap). Rate limited per (trusted) IP and globally on failures. */
export async function passwordLogin(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return { error: "Password login is disabled.", at: Date.now() };
  const key = `pw:${await clientIp()}`;
  const global = isRateLimited(GLOBAL_FAIL_KEY, GLOBAL_FAIL_LIMIT);
  if (global.limited) {
    return { error: `Too many failed attempts. Try again in ${Math.ceil(global.retryInS / 60)} min.`, at: Date.now() };
  }
  const rl = rateLimit(key, 5, WINDOW_MS);
  if (!rl.ok) return { error: `Too many attempts. Try again in ${Math.ceil(rl.retryInS / 60)} min.`, at: Date.now() };

  const given = String(fd.get("password") ?? "");
  // Hash both so the buffers are equal length, then compare in constant time.
  if (!timingSafeEqual(sha256(given), sha256(expected))) {
    rateLimit(GLOBAL_FAIL_KEY, GLOBAL_FAIL_LIMIT, WINDOW_MS);
    return { error: "Wrong password.", at: Date.now() };
  }

  resetRateLimit(key);
  await createSession({ sub: "password:owner", name: "Owner", role: "owner" });
  await logAudit("Owner (password:owner)", "login", "Session", null, null, { method: "password" });
  const next = String(fd.get("next") ?? "");
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function signOut() {
  await destroySession();
  redirect("/admin/login");
}
