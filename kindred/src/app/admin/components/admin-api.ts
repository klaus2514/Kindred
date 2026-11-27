
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

export type AdminRole =
  | "super_admin"
  | "admin"
  | "moderator"
  | "analyst"
  | "support";

export interface AdminSession {
  _id: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
}

export interface AdminSessionResponse {
  success: boolean;
  role: AdminRole | "user";
  admin?: AdminSession;
  user?: {
    id: string;
    name: string;
    email: string;
  };
}

export async function adminRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      payload.message || `Request failed (${response.status})`
    );
  }

  return payload as T;
}

export function getAdminSession(): Promise<AdminSessionResponse> {
  return adminRequest<AdminSessionResponse>("/api/auth/me");
}

export function formatDate(value?: string | Date | null): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getInitials(name?: string): string {
  if (!name?.trim()) return "K";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export function roleLabel(role?: string): string {
  if (!role) return "Admin";

  return role
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
