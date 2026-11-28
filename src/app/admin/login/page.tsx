import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Card } from "@/components/ui";
import { PasswordForm } from "./password-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin sign in", robots: { index: false } };

const ERRORS: Record<string, string> = {
  not_admin: "That Discord account is not an admin of this league. Ask an owner to add your Discord user ID.",
  state: "Sign-in expired or could not be verified. Please try again.",
  discord: "Discord sign-in failed. Please try again.",
  config: "Discord sign-in is not configured on this server.",
  denied: "Discord sign-in was cancelled.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (await getSession()) redirect("/admin");
  const discord = Boolean(process.env.DISCORD_CLIENT_ID);
  const password = Boolean(process.env.ADMIN_PASSWORD);
  const error = sp.error ? (ERRORS[sp.error] ?? "Sign-in failed.") : null;

  return (
    <div className="mx-auto max-w-sm py-8">
      <h1 className="mb-2 text-2xl font-bold tracking-tight">Admin sign in</h1>
      <p className="mb-6 text-sm text-muted">League admins only. Everyone else can browse the site without signing in.</p>
      {error && (
        <p role="alert" className="mb-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <Card className="space-y-5">
        {discord && (
          <a
            href="/api/auth/discord"
            className="inline-flex w-full items-center justify-center rounded-md bg-[#5865F2] px-3.5 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            Sign in with Discord
          </a>
        )}
        {discord && password && (
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
        )}
        {password && <PasswordForm next={sp.next} />}
        {!discord && !password && (
          <p className="text-sm text-muted">
            No sign-in method is configured. Set <code>DISCORD_CLIENT_ID</code> and <code>DISCORD_CLIENT_SECRET</code>, or{" "}
            <code>ADMIN_PASSWORD</code>, in the server environment.
          </p>
        )}
      </Card>
    </div>
  );
}
