"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <nav aria-label="Admin" className="-mx-1 flex gap-1 overflow-x-auto pb-1 text-sm">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active(i.href) ? "page" : undefined}
          className={`shrink-0 rounded-md px-2.5 py-1.5 ${
            active(i.href) ? "bg-accent/15 font-medium text-accent" : "text-muted hover:bg-surface-2 hover:text-text"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
