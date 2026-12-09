import type { UserRole } from "@/lib/api-client";

export const roleLabel: Record<UserRole, string> = { member: "مشترك", reception: "استقبال", admin: "إدارة" };

/** الصفحة الافتراضية بعد الدخول حسب الدور */
export const homeFor = (role: UserRole) =>
  role === "admin" ? "/admin/spaces" : role === "reception" ? "/reception/check-in" : "/my-bookings";

/** يقبل فقط مسارًا داخليًا (يمنع Open Redirect مثل //evil.com أو https://…) */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  if (next.startsWith("/login") || next.startsWith("/register")) return null;
  return next;
}
