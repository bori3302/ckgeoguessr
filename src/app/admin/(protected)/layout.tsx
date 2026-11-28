import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requireAdminPage } from "@/lib/auth";
import { signOut } from "@/lib/admin/auth-actions";
import { Badge, btn } from "@/components/ui";
import { AdminNav } from "../_components/admin-nav";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await requireAdminPage();
  const items = [
    { href: "/admin", label: "Dashboard" },
    { href: "/admin/scores", label: "Scores" },
    { href: "/admin/challenges", label: "Challenges" },
    { href: "/admin/players", label: "Players" },
    { href: "/admin/seasons", label: "Seasons" },
    ...(session.role === "owner" ? [{ href: "/admin/admins", label: "Admins" }] : []),
    { href: "/admin/audit", label: "Audit log" },
  ];
  return (
    <div className="min-w-0">
      <div className="mb-6 rounded-xl border border-line bg-surface p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Admin</span>
          <span className="ml-auto flex min-w-0 items-center gap-2">
            <span className="truncate text-muted" title={session.sub}>
              {session.name}
            </span>
            <Badge tone={session.role === "owner" ? "gold" : "info"}>{session.role}</Badge>
            <form action={signOut}>
              <button type="submit" className={`${btn.secondary} !px-2.5 !py-1`}>
                Sign out
              </button>
            </form>
          </span>
        </div>
        <AdminNav items={items} />
      </div>
      {children}
    </div>
  );
}
