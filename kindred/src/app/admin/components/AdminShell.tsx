
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AdminSidebar from "./AdminSidebar";
import {
  adminRequest,
  getAdminSession,
  getInitials,
  roleLabel,
  type AdminRole,
  type AdminSession,
} from "./admin-api";

const dashboardRoles: AdminRole[] = [
  "super_admin",
  "admin",
  "analyst",
];

const directoryRoles: AdminRole[] = [
  "super_admin",
  "admin",
  "support",
];

const detailRoles: AdminRole[] = [
  "super_admin",
  "admin",
  "moderator",
];

const moderationRoles: AdminRole[] = [
  "super_admin",
  "admin",
  "moderator",
];

const analyticsRoles: AdminRole[] = [
  "super_admin",
  "admin",
  "analyst",
];

const auditRoles: AdminRole[] = [
  "super_admin",
  "admin",
];

function canAccessPath(pathname: string, role: AdminRole): boolean {
  if (pathname === "/admin") {
    return dashboardRoles.includes(role);
  }

  if (pathname === "/admin/users") {
    return directoryRoles.includes(role);
  }

  if (pathname.startsWith("/admin/users/")) {
    return detailRoles.includes(role);
  }

  if (
    pathname === "/admin/posts" ||
    pathname.startsWith("/admin/posts/")
  ) {
    return moderationRoles.includes(role);
  }

  if (
    pathname === "/admin/reports" ||
    pathname.startsWith("/admin/reports/")
  ) {
    return moderationRoles.includes(role);
  }

  if (
    pathname === "/admin/analytics" ||
    pathname.startsWith("/admin/analytics/")
  ) {
    return analyticsRoles.includes(role);
  }

  if (
    pathname === "/admin/management" ||
    pathname.startsWith("/admin/management/")
  ) {
    return role === "super_admin";
  }

  if (
    pathname === "/admin/audit-logs" ||
    pathname.startsWith("/admin/audit-logs/")
  ) {
    return auditRoles.includes(role);
  }

  return false;
}

function getFallbackPath(role: AdminRole): string {
  if (dashboardRoles.includes(role)) return "/admin";
  if (directoryRoles.includes(role)) return "/admin/users";
  if (moderationRoles.includes(role)) return "/admin/reports";

  return "/login";
}

function getPageTitle(pathname: string): string {
  if (pathname === "/admin") return "Overview";
  if (pathname.startsWith("/admin/users/")) return "Member details";
  if (pathname === "/admin/users") return "Member management";
  if (pathname.startsWith("/admin/posts")) return "Post moderation";
  if (pathname.startsWith("/admin/reports")) return "Reports management";
  if (pathname.startsWith("/admin/analytics")) return "Moderation analytics";
  if (pathname.startsWith("/admin/management")) return "Admin management";
  if (pathname.startsWith("/admin/audit-logs")) return "Audit logs";

  return "Administration";
}

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const checkAccess = useCallback(async () => {
    setLoading(true);

    try {
      const session = await getAdminSession();

      if (
        !session.success ||
        session.role === "user" ||
        !session.admin ||
        !session.admin.isActive
      ) {
        router.replace("/login");
        return;
      }

      const currentRole = session.role as AdminRole;

      if (!canAccessPath(pathname, currentRole)) {
        router.replace(getFallbackPath(currentRole));
        return;
      }

      setAdmin({
        _id: session.admin._id,
        name: session.admin.name,
        email: session.admin.email,
        role: currentRole,
        isActive: session.admin.isActive,
      });
    } catch {
      setAdmin(null);
      router.replace("/login");
    } finally {
      setLoading(false);
    }
  }, [pathname, router]);

  useEffect(() => {
    checkAccess();
  }, [checkAccess]);

  async function handleLogout() {
    if (signingOut) return;

    setSigningOut(true);

    try {
      await adminRequest("/api/auth/logout", {
        method: "POST",
      });
    } catch {
      // Always redirect after attempting to sign out.
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  if (loading || !admin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f7f5f2]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#e7dce4] border-t-[#b64c79]" />
          <p className="text-sm text-[#77716f]">
            Verifying administrator access...
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f5f2] text-[#242126] md:flex">
      <AdminSidebar
        admin={admin}
        signingOut={signingOut}
        onLogout={handleLogout}
      />

      <div className="min-w-0 flex-1 md:ml-[250px]">
        <header className="flex h-[76px] items-center justify-between border-b border-[#eae5e2] bg-white px-5 md:px-9">
          <div>
            <p className="text-xs text-[#a39a98]">
              Kindred / Administration
            </p>
            <p className="text-sm font-semibold">
              {getPageTitle(pathname)}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-[#f3f0ed] px-3 py-1.5 text-xs font-medium text-[#77716f] sm:inline-flex">
              {roleLabel(admin.role)}
            </span>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f2e7ed] text-xs font-semibold text-[#a4446e] md:hidden">
              {getInitials(admin.name)}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] p-5 md:p-9">
          {children}
        </main>

        <div className="border-t border-[#eae5e2] px-5 py-5 text-center text-xs text-[#a39a98] md:hidden">
          <span>
            Signed in as {admin.name} · {roleLabel(admin.role)}
          </span>

          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="ml-3 font-semibold text-[#a4446e] disabled:opacity-50"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>
    </div>
  );
}
