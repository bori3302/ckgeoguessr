/**
 * Admin auth (SPEC §8.1). Signed JWT session cookie.
 * Logins: Discord OAuth (src/app/api/auth/discord/*) or the ADMIN_PASSWORD bootstrap owner login.
 * Every admin server action / route handler MUST call requireAdmin() (or requireOwner()) itself.
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";

export const SESSION_COOKIE = "ckgg_session";
const MAX_AGE_S = 60 * 60 * 24 * 7;

export type Role = "owner" | "admin";
export interface Session {
  /** "discord:<id>" or "password:owner" */
  sub: string;
  name: string;
  role: Role;
}

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

/** Short fingerprint of ADMIN_PASSWORD so rotating the password revokes password-owner sessions. */
function passwordFingerprint(): string | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw) return null;
  return createHmac("sha256", process.env.SESSION_SECRET ?? "").update(pw, "utf8").digest("hex").slice(0, 16);
}

export async function createSession(session: Session) {
  const claims: Record<string, string> = { name: session.name, role: session.role };
  if (session.sub === "password:owner") {
    const pwf = passwordFingerprint();
    if (pwf) claims.pwf = pwf;
  }
  const token = await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.sub)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Current session, re-validated against the AdminUser table for Discord logins. */
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    const sub = payload.sub ?? "";
    if (sub === "password:owner") {
      const expected = passwordFingerprint();
      const given = typeof payload.pwf === "string" ? payload.pwf : "";
      if (!expected || given.length !== expected.length) return null;
      if (!timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null; // password rotated
      return { sub, name: String(payload.name ?? "Owner"), role: "owner" };
    }
    if (sub.startsWith("discord:")) {
      const role = await discordRole(sub.slice("discord:".length));
      if (!role) return null; // admin was removed
      return { sub, name: String(payload.name ?? "Admin"), role };
    }
    return null;
  } catch {
    return null;
  }
}

/** Role for a Discord user, or null if they are not an admin. */
export async function discordRole(discordUserId: string): Promise<Role | null> {
  const owners = (process.env.OWNER_DISCORD_IDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (owners.includes(discordUserId)) return "owner";
  const row = await prisma.adminUser.findUnique({ where: { discordUserId } });
  return row ? (row.role === "owner" ? "owner" : "admin") : null;
}

/** For pages: redirect to login when not an admin. */
export async function requireAdminPage(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return s;
}

/** For server actions / route handlers: throw when not an admin. */
export async function requireAdmin(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new Error("Unauthorized");
  return s;
}

export async function requireOwner(): Promise<Session> {
  const s = await requireAdmin();
  if (s.role !== "owner") throw new Error("Forbidden: owner only");
  return s;
}
