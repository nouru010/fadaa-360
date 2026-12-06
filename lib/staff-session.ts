/**
 * جلسة الموظف في الواجهة (مؤقتة حتى Better Auth).
 * الرمز في sessionStorage لا localStorage: يُمسح عند إغلاق التبويب، وهذا أنسب
 * لحاسوب استقبال مشترك. أي رد 401 يمسح الرمز ويعيد الموظف لشاشة الدخول.
 */
import { ApiError, apiFetch } from "@/lib/api-client";

const KEY = "fadaa360.staffToken";
export const STAFF_LOGOUT_EVENT = "fadaa360:staff-logout";

export function getStaffToken(): string | null {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(KEY);
}

export function setStaffToken(token: string) {
  window.sessionStorage.setItem(KEY, token);
}

export function clearStaffToken() {
  window.sessionStorage.removeItem(KEY);
  window.dispatchEvent(new Event(STAFF_LOGOUT_EVENT));
}

export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function staffFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStaffToken();
  try {
    return await apiFetch<T>(path, { ...init, headers: { ...init?.headers, ...(token ? authHeader(token) : {}) } });
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) clearStaffToken();
    throw err;
  }
}

/** مفتاح موحّد: صفحة الحضور والتقرير تشتركان في نفس البيانات فيتحدث كلاهما معًا */
export const attendanceKey = (date: string) => ["attendance", date] as const;
