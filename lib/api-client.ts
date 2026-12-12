/** عميل HTTP صغير: يحوّل أي رد غير ناجح إلى ApiError يحمل الرمز وجسم الرد */
export type ApiErrorBody = {
  error: string;
  message: string;
  fieldErrors?: Record<string, string[] | undefined>;
  requestId?: string;
  capacity?: number;
  booked?: number;
  // أخطاء تسجيل الحضور تحمل تفاصيل الحجز ليعرف الموظف لمن هذا الرمز
  bookingId?: string;
  code?: string;
  customerName?: string;
  customerPhone?: string | null;
  spaceName?: string;
  bookingDate?: string;
  startTime?: string | null;
  today?: string;
  // ALREADY_CHECKED_IN
  checkedInAt?: string;
  checkedInBy?: string;
  // رموز الاشتراكات الشهرية
  subscriptionId?: string;
  planName?: string;
  endDate?: string | null;
  // الدفع الإلكتروني: رمز الرفض من البوابة (مثل PAYER_INSUFFICIENT_FUNDS)
  providerCode?: string | null;
  // 429 RATE_LIMITED: ثوانٍ حتى تُفتح نافذة جديدة (وأيضًا في ترويسة Retry-After)
  retryAfter?: number;
};

export class ApiError extends Error {
  constructor(public status: number, public body: ApiErrorBody) {
    super(body.message);
  }
}

const REQUEST_TIMEOUT_MS = 20_000;

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      // مهلة 20 ثانية: لا يبقى النموذج معلّقًا إلى الأبد إن توقّف الاتصال
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new ApiError(0, { error: "TIMEOUT", message: "استغرق الخادم وقتًا طويلًا ولم يرد، حاول مرة أخرى" });
    }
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
/** GET /api/spaces: مساحة نشطة مع إشغال التاريخ المطلوب */
export type PublicSpace = Space & { booked: number; remaining: number };
export type Booking = {
  id: string;
  code: string;
  spaceId: string;
  spaceName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  bookingDate: string;
  startTime: string | null;
  notes: string | null;
  /** رمز QR السري — يصل لصاحب الحجز فقط */
  qrToken: string;
  remaining: number;
  planName: string | null;
  priceAtBooking: number | null;
};

/** GET /api/plans: باقة نشطة كما تُعرض للزائر (المصدر: جدول plans) */
export type PlanBilling = "per_day" | "monthly";
export type PublicPlan = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  billing: PlanBilling;
  spaceType: Space["type"] | null;
  features: string[];
  highlighted: boolean;
};
export type AdminPlan = PublicPlan & { sortOrder: number; isActive: boolean; activeSubscriptions: number };

/** الحالة الظاهرة: expired محسوبة من تاريخ النهاية */
export type SubscriptionState = "pending" | "active" | "expired" | "cancelled";
export type MySubscription = {
  id: string;
  code: string;
  planName: string;
  price: number;
  customerName: string;
  state: SubscriptionState;
  startDate: string | null;
  endDate: string | null;
  qrToken: string;
  createdAt: string;
};
/** GET /api/me/subscriptions: null ⇒ الدفع عند الاستقبال فقط */
export type OnlinePayment = { test: boolean } | null;

export type StaffSubscription = {
  id: string;
  code: string;
  customerName: string;
  customerPhone: string | null;
  memberName: string | null;
  planName: string;
  price: number;
  state: SubscriptionState;
  startDate: string | null;
  endDate: string | null;
  activatedBy: string | null;
  createdAt: string;
};

export type UserRole = "member" | "reception" | "admin";
export type Viewer = { id: string; name: string; email: string; role: UserRole };
export type StaffRole = Exclude<UserRole, "member">;

export type MyBooking = {
  id: string;
  code: string;
  spaceName: string;
  spaceType: Space["type"];
  bookingDate: string;
  startTime: string | null;
  customerName: string;
  status: "confirmed" | "cancelled";
  notes: string | null;
  planName: string | null;
  priceAtBooking: number | null;
  qrToken: string;
  checkedInAt: string | null;
};

export type AdminSpace = Space & { isActive: boolean; createdAt: string; upcomingBookings: number };
export type AdminUser = { id: string; name: string; email: string; role: UserRole; createdAt: string };

export type AttendanceRecord = {
  bookingId: string;
  code: string;
  customerName: string;
  startTime: string | null;
  customerPhone: string | null;
  /** يُرسل للإدارة فقط */
  customerEmail?: string;
  spaceName: string;
  spaceType: Space["type"];
  checkedInAt: string | null;
  checkedInBy: string | null;
  method: "qr" | "manual" | null;
};

/** حضور مشترك شهري في اليوم (ليس حجزًا) */
export type SubscriberVisit = {
  checkInId: string;
  subscriptionId: string;
  code: string;
  customerName: string;
  customerPhone: string | null;
  planName: string;
  endDate: string | null;
  checkedInAt: string;
  checkedInBy: string;
  method: "qr" | "manual";
};

export type AttendanceResponse = {
  date: string;
  isToday: boolean;
  viewerRole: UserRole;
  summary: { total: number; checkedIn: number; remaining: number; viaQr: number; subscribers: number };
  records: AttendanceRecord[];
  subscriberVisits: SubscriberVisit[];
};

type CheckInBase = {
  id: string;
  code: string;
  customerName: string;
  customerPhone: string | null;
  memberName: string;
  memberSince: string;
  checkedInAt: string;
  checkedInBy: string;
  method: "qr" | "manual";
};
/** نتيجة المسح: حجز يومي أو اشتراك شهري */
export type CheckInResult =
  | (BookingCheckIn & { kind: "booking" })
  | (CheckInBase & { kind: "subscription"; subscriptionId: string; planName: string; startDate: string; endDate: string });

export type BookingCheckIn = {
  id: string;
  bookingId: string;
  code: string;
  customerName: string;
  customerPhone: string | null;
  /** اسم حساب المشترك (قد يختلف عن الاسم المكتوب في الحجز) */
  memberName: string;
  memberSince: string;
  spaceName: string;
  bookingDate: string;
  startTime: string | null;
  checkedInAt: string;
  checkedInBy: string;
  method: "qr" | "manual";
};
