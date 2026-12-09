import type { UserRole } from "@/lib/api-client";

export const roleLabel: Record<UserRole, string> = { member: "مشترك", reception: "استقبال", admin: "إدارة" };

/** الصفحة الافتراضية بعد الدخول حسب الدور */
export const homeFor = (role: UserRole) =>
  role === "admin" ? "/admin/spaces" : role === "reception" ? "/reception/check-in" : "/my-bookings";

/**
 * يقبل فقط مسارًا داخليًا (يمنع Open Redirect مثل //evil.com أو https://… أو "/\t/evil.com").
 * يحلّ القيمة على أصل ثابت ويرفضها إن تغيّر الأصل، ويرفض محارف التحكم والشرطة العكسية
 * لأن المتصفح يحذفها/يحوّلها فيصبح المسار رابطًا خارجيًا.
 */
const PLACEHOLDER_ORIGIN = "https://placeholder.invalid";
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || /[\x00-\x20\x7F]/.test(next) || next.includes("\\")) return null;
  let url: URL;
  try {
    url = new URL(next, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return null;
  if (url.pathname.startsWith("/login") || url.pathname.startsWith("/register")) return null;
  // نتحقق من الناتج بعد التطبيع أيضًا: "/.//evil.com" يصبح "//evil.com" (رابط خارجي نسبي البروتوكول)
  const out = url.pathname + url.search + url.hash;
  if (out.startsWith("//") || out.includes("\\")) return null;
  return out;
}
