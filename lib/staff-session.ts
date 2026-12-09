/**
 * طلبات الواجهة المحمية. الجلسة كوكي httpOnly من Better Auth يرسله المتصفح تلقائيًا؛
 * أي رد 401 (انتهت الجلسة أو سُجّل الخروج من تبويب آخر) يعيد المستخدم لصفحة الدخول.
 */
import { ApiError, apiFetch } from "@/lib/api-client";

export async function staffFetch<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await apiFetch<T>(path, init);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401 && typeof window !== "undefined") {
      const next = window.location.pathname + window.location.search;
      window.location.assign(`/login?next=${encodeURIComponent(next)}`);
    }
    throw err;
  }
}

/** مفتاح موحّد: صفحة الحضور والتقرير تشتركان في نفس البيانات فيتحدث كلاهما معًا */
export const attendanceKey = (date: string) => ["attendance", date] as const;
