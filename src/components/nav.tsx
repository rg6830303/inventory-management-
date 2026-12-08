"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/format";

const LINKS = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/stock", label: "Stock matrix", icon: "▤" },
  { href: "/items", label: "Items", icon: "◫" },
  { href: "/systems", label: "Manufacturing systems", icon: "⛭" },
  { href: "/transactions/new", label: "Record movement", icon: "＋" },
  { href: "/transactions", label: "Stock ledger", icon: "☰" },
  { href: "/locations", label: "Locations / buckets", icon: "▣" },
  { href: "/settings", label: "Settings", icon: "⚙" },
  { href: "/users", label: "Users", icon: "👤", admin: true },
  { href: "/account", label: "My account", icon: "◉" },
];

export function Nav({ isAdmin = false, onNavigate }: { isAdmin?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const active = (href: string) =>
    href === "/"
      ? path === "/"
      : href === "/transactions"
        ? path === "/transactions" || /^\/transactions\/(?!new)/.test(path)
        : path === href || path.startsWith(href + "/");
  return (
    <nav className="space-y-0.5">
      {LINKS.filter((l) => !l.admin || isAdmin).map((l) => (
        <Link
          key={l.href}
          href={l.href}
          onClick={onNavigate}
          className={cx(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition",
            active(l.href)
              ? "bg-indigo-600 text-white"
              : "text-slate-300 hover:bg-slate-800 hover:text-white",
          )}
        >
          <span className="w-4 text-center opacity-80">{l.icon}</span>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function MobileNav({ isAdmin = false }: { isAdmin?: boolean }) {
  return (
    <details className="group lg:hidden">
      <summary className="btn-secondary btn-sm cursor-pointer list-none">Menu</summary>
      <div className="absolute inset-x-0 top-14 z-40 bg-slate-900 p-3 shadow-xl">
        <Nav isAdmin={isAdmin} />
      </div>
    </details>
  );
}
