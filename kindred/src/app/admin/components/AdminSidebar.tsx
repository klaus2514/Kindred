
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  getInitials,
  roleLabel,
  type AdminRole,
  type AdminSession,
} from "./admin-api";

interface AdminSidebarProps {
  admin: AdminSession;
  signingOut: boolean;
  onLogout: () => void;
}

interface NavigationItem {
  href: string;
  label: string;
  icon: string;
  roles: AdminRole[];
}

const navigationItems: NavigationItem[] = [
  {
    href: "/admin",
    label: "Overview",
    icon: "◫",
    roles: ["super_admin", "admin", "analyst"],
  },
  {
    href: "/admin/users",
    label: "Members",
    icon: "♙",
    roles: ["super_admin", "admin", "support"],
  },
  {
    href: "/admin/posts",
    label: "Posts",
    icon: "▤",
    roles: ["super_admin", "admin", "moderator"],
  },
  {
    href: "/admin/reports",
    label: "Reports",
    icon: "⚑",
    roles: ["super_admin", "admin", "moderator"],
  },
  {
    href: "/admin/analytics",
    label: "Moderation analytics",
    icon: "▥",
    roles: ["super_admin", "admin", "analyst"],
  },
  {
    href: "/admin/management",
    label: "Admin management",
    icon: "♧",
    roles: ["super_admin"],
  },
  {
    href: "/admin/audit-logs",
    label: "Audit logs",
    icon: "≡",
    roles: ["super_admin", "admin"],
  },
];

export default function AdminSidebar({
  admin,
  signingOut,
  onLogout,
}: AdminSidebarProps) {
  const pathname = usePathname();

  const visibleItems = navigationItems.filter((item) =>
    item.roles.includes(admin.role)
  );

  return (
    <aside className="z-20 flex w-full flex-col border-b border-[#eae5e2] bg-white md:fixed md:inset-y-0 md:w-[250px] md:border-b-0 md:border-r">
      <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-[#eee9e6] px-6">
        <Link href="/admin" className="text-[25px] font-bold tracking-tight">
          kindred<span className="text-[#bd5682]">.</span>
        </Link>

        <span className="rounded-full bg-[#f8edf2] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#a4446e]">
          Admin
        </span>
      </div>

      <nav className="flex gap-2 overflow-x-auto p-3 md:flex-1 md:flex-col md:gap-1 md:overflow-y-auto md:overflow-x-hidden md:p-5">
        <p className="hidden px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#aaa1a0] md:block">
          Workspace
        </p>

        {visibleItems.map((item) => {
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname === item.href ||
                pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                active
                  ? "bg-[#f8edf2] text-[#a4446e]"
                  : "text-[#77716f] hover:bg-[#f8f6f4] hover:text-[#302a30]"
              }`}
            >
              <span className="w-5 text-center text-lg" aria-hidden="true">
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="hidden shrink-0 border-t border-[#eee9e6] p-5 md:block">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f2e7ed] text-sm font-semibold text-[#a4446e]">
            {getInitials(admin.name)}
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{admin.name}</p>
            <p className="text-xs text-[#928a88]">
              {roleLabel(admin.role)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          disabled={signingOut}
          className="w-full rounded-xl border border-[#e9e3e0] px-4 py-2.5 text-left text-sm font-medium text-[#77716f] transition hover:border-[#d9b8c8] hover:text-[#a4446e] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {signingOut ? "Signing out..." : "Sign out"}
        </button>
      </div>
    </aside>
  );
}
