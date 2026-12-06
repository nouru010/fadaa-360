/** عميل HTTP صغير: يحوّل أي رد غير ناجح إلى ApiError يحمل الرمز وجسم الرد */
export type ApiErrorBody = {
  error: string;
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
  requestId?: string;
  capacity?: number;
  booked?: number;
  // ALREADY_CHECKED_IN
  checkedInAt?: string;
  checkedInBy?: string;
};

export class ApiError extends Error {
  constructor(public status: number, public body: ApiErrorBody) {
    super(body.message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  } catch {
    // انقطاع الشبكة: لا رد من الخادم أصلًا
    throw new ApiError(0, { error: "NETWORK_ERROR", message: "تعذّر الاتصال بالخادم، تحقّق من اتصالك بالإنترنت" });
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, body?.error ? body : { error: "UNKNOWN", message: "حدث خطأ غير متوقع" });
  }
  return body as T;
}

export type Space = { id: string; name: string; type: "desk" | "seat" | "meeting_room"; capacity: number };
export type Booking = {
  id: string;
  spaceId: string;
  spaceName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  bookingDate: string;
  notes: string | null;
  remaining: number;
};

export type StaffRole = "reception" | "admin";
export type Staff = { username: string; role: StaffRole };

export type AttendanceRecord = {
  bookingId: string;
  code: string;
  customerName: string;
  customerPhone: string | null;
  /** يُرسل للإدارة فقط */
  customerEmail?: string;
  spaceName: string;
  spaceType: Space["type"];
  checkedInAt: string | null;
  checkedInBy: string | null;
};

export type AttendanceResponse = {
  date: string;
  isToday: boolean;
  viewerRole: StaffRole;
  summary: { total: number; checkedIn: number; remaining: number };
  records: AttendanceRecord[];
};

export type CheckInResult = {
  id: string;
  bookingId: string;
  code: string;
  customerName: string;
  checkedInAt: string;
  checkedInBy: string;
};
