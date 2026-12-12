import { Hono, type Context } from "hono";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookings, checkIns, plans, spaces, subscriptions, SUBSCRIPTION_DAYS, user } from "@/db/schema";
import {
  attendanceQuerySchema,
  createBookingSchema,
  createCheckInSchema,
  scanCheckInSchema,
  createSpaceSchema,
  createPlanSchema,
  createSubscriptionSchema,
  subscriptionsQuerySchema,
  togglePlanSchema,
  initiatePaymentSchema,
  confirmPaymentSchema,
  dafaWebhookSchema,
  todayInLibya,
  updateSpaceSchema,
  updateUserRoleSchema,
} from "./validation";
import { auth } from "./better-auth";
import { requireRole, type Viewer } from "./auth";
import { listPublicSpaces } from "./spaces";
import { listActivePlans } from "./plans";
import { shiftDate } from "@/lib/format";
import { parseQrToken } from "@/lib/qr";
import { HttpError, isDbUnavailable, isUniqueViolation } from "./errors";
import { dafaConfig, isDafaEnabled, isMockAllowed } from "./dafa";
import { rateLimit } from "./rate-limit";
import { MockHttpError, mockPayCard } from "./dafa-mock";
import { checkSubscriptionPayments, confirmOtp, settlePayment, startSubscriptionPayment } from "./payments";

type Env = { Variables: { requestId: string; viewer: Viewer } };

/** رمز الحجز المعروض للمشترك: أول 8 خانات من الـuuid بأحرف كبيرة */
const bookingCode = (id: string) => id.slice(0, 8).toUpperCase();

const validationError = (fieldErrors: Record<string, string[] | undefined>, requestId: string) => ({
  error: "VALIDATION_ERROR",
  message: "بعض الحقول غير صحيحة",
  fieldErrors,
  requestId,
});

/** يقرأ JSON ويتحقق منه بـZod؛ يرمي 400 بصيغة الخطأ الموحّدة */
async function parseBody<T extends z.ZodType>(c: Context<Env>, schema: T): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON", "جسم الطلب ليس JSON صالحًا");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "بعض الحقول غير صحيحة", {
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    });
  }
  return parsed.data;
}

const uuidParam = (c: Context<Env>, name: string) => {
  const value = c.req.param(name) ?? "";
  if (!z.uuid().safeParse(value).success) throw new HttpError(404, "NOT_FOUND", "العنصر غير موجود");
  return value;
};

export const api = new Hono<Env>().basePath("/api");

// معرّف لكل طلب: يُعاد للمستخدم ويُكتب في السجلات لربط الشكوى بالخطأ الفعلي
api.use("*", async (c, next) => {
  const requestId = `req_${crypto.randomUUID().slice(0, 12)}`;
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
});

// ---------- Better Auth: /api/auth/* (تسجيل، دخول، خروج، الجلسة) ----------
api.on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));

// ---------- GET /api/health ----------
api.get("/health", async (c) => {
  const started = Date.now();
  try {
    await db.execute(sql`select 1`);
    return c.json({ status: "ok", database: "up", latencyMs: Date.now() - started }, 200);
  } catch (err) {
    console.error(`[${c.get("requestId")}] health check failed:`, err);
    return c.json({ status: "error", database: "down", requestId: c.get("requestId") }, 503);
  }
});

// ---------- GET /api/me ----------
api.get("/me", requireRole(), (c) => c.json({ viewer: c.get("viewer") }, 200));

// ---------- GET /api/spaces?date=YYYY-MM-DD ----------
// عام: المساحات النشطة مع عدد المقاعد المحجوزة والمتبقية في التاريخ (اليوم افتراضيًا).
// أعداد فقط — لا أسماء ولا بيانات حجز.
api.get("/spaces", async (c) => {
  const parsed = attendanceQuerySchema.safeParse({ date: c.req.query("date") || undefined });
  if (!parsed.success) {
    return c.json(validationError(z.flattenError(parsed.error).fieldErrors, c.get("requestId")), 400);
  }
  const date = parsed.data.date ?? todayInLibya();
  return c.json({ date, spaces: await listPublicSpaces(date) }, 200);
});

// ---------- GET /api/plans ----------
// عام: الباقات النشطة وأسعارها (مصدرها جدول plans الذي يديره الأدمن)
api.get("/plans", async (c) => c.json({ plans: await listActivePlans() }, 200));

// ---------- POST /api/bookings ----------
// أي مستخدم مسجّل الدخول يحجز لنفسه؛ الحجز مربوط بحسابه (bookings.user_id)
// حجز مؤكد واحد فقط لكل مستخدم في نفس المساحة ونفس اليوم (حتى لا يملأ حساب واحد المساحة).
const DUPLICATE_BOOKING_CONSTRAINT = "bookings_user_space_date_confirmed_unique";
const duplicateBooking = (spaceName: string, bookingDate: string) =>
  new HttpError(
    409,
    "DUPLICATE_BOOKING",
    `لديك حجز مؤكد في «${spaceName}» بتاريخ ${bookingDate}. لا يمكن حجز المساحة نفسها مرتين في اليوم نفسه؛ ألغِ حجزك من «حجوزاتي» إن أردت تغييره`
  );

api.post("/bookings", requireRole(), rateLimit("booking"), async (c) => {
  const viewer = c.get("viewer");
  const input = await parseBody(c, createBookingSchema);

  // كل شيء داخل معاملة واحدة: قفل صف المساحة يجعل الطلبات المتزامنة على نفس المساحة
  // تنتظر بالدور، فلا يقرأ طلبان العدد نفسه ثم يحجزان آخر مقعد معًا.
  // الترتيب ثابت: القفل أولًا، ثم فحص التكرار، ثم عدّ السعة، ثم الإدراج.
  const booking = await db.transaction(async (tx) => {
    const [space] = await tx
      .select({ id: spaces.id, name: spaces.name, type: spaces.type, capacity: spaces.capacity, isActive: spaces.isActive })
      .from(spaces)
      .where(eq(spaces.id, input.spaceId))
      .for("update");

    if (!space || !space.isActive) {
      throw new HttpError(404, "SPACE_NOT_FOUND", "المساحة المطلوبة غير موجودة");
    }

    // الحجز من خلال باقة يومية: الباقة نشطة ويومية، ونوع المساحة يطابق نوع الباقة إن حُدّد
    let plan: { id: string; name: string; price: number } | null = null;
    if (input.planId) {
      const [p] = await tx
        .select({ id: plans.id, name: plans.name, price: plans.price, billing: plans.billing, spaceType: plans.spaceType, isActive: plans.isActive })
        .from(plans)
        .where(eq(plans.id, input.planId));
      if (!p || !p.isActive || p.billing !== "per_day") {
        throw new HttpError(400, "VALIDATION_ERROR", "بعض الحقول غير صحيحة", {
          fieldErrors: { planId: ["الباقة غير متاحة للحجز اليومي، اخترها من صفحة الأسعار من جديد"] },
        });
      }
      if (p.spaceType && p.spaceType !== space.type) {
        throw new HttpError(400, "VALIDATION_ERROR", "بعض الحقول غير صحيحة", {
          fieldErrors: { spaceId: [`باقة «${p.name}» لا تشمل هذه المساحة، اختر مساحة من النوع المناسب`] },
        });
      }
      plan = p;
    }

    // بعد قفل صف المساحة: أي طلب متزامن لنفس المستخدم والمساحة ينتظر هنا، ثم يرى حجز الأول
    // المؤكَّد (كل عبارة في READ COMMITTED تقرأ أحدث ما أُكّد). الفهرس الفريد الجزئي خط دفاع أخير.
    const [existing] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.userId, viewer.id),
          eq(bookings.spaceId, space.id),
          eq(bookings.bookingDate, input.bookingDate),
          eq(bookings.status, "confirmed")
        )
      )
      .limit(1);
    if (existing) throw duplicateBooking(space.name, input.bookingDate);

    const [{ value: taken }] = await tx
      .select({ value: count() })
      .from(bookings)
      .where(
        and(eq(bookings.spaceId, space.id), eq(bookings.bookingDate, input.bookingDate), eq(bookings.status, "confirmed"))
      );

    if (taken >= space.capacity) {
      throw new HttpError(409, "SPACE_FULL", "المساحة ممتلئة في هذا التاريخ، اختر تاريخًا آخر", {
        capacity: space.capacity,
        booked: taken,
      });
    }

    const created = await tx
      .insert(bookings)
      .values({ ...input, planId: plan?.id ?? null, priceAtBooking: plan?.price ?? null, userId: viewer.id, customerEmail: viewer.email })
      .returning()
      .then(([row]) => row)
      .catch((err: unknown) => {
        if (isUniqueViolation(err, DUPLICATE_BOOKING_CONSTRAINT)) throw duplicateBooking(space.name, input.bookingDate);
        throw err;
      });
    return {
      ...created,
      code: bookingCode(created.id),
      spaceName: space.name,
      planName: plan?.name ?? null,
      remaining: space.capacity - taken - 1,
    };
  });

  return c.json({ booking }, 201);
});

// ---------- GET /api/me/bookings ----------
// حجوزات المستخدم الحالي فقط (لا IDOR: الشرط على user_id من الجلسة لا من الطلب)
api.get("/me/bookings", requireRole(), async (c) => {
  const viewer = c.get("viewer");
  const rows = await db
    .select({
      id: bookings.id,
      spaceName: spaces.name,
      spaceType: spaces.type,
      bookingDate: bookings.bookingDate,
      startTime: bookings.startTime,
      customerName: bookings.customerName,
      status: bookings.status,
      notes: bookings.notes,
      planName: plans.name,
      priceAtBooking: bookings.priceAtBooking,
      // رمز QR السري: هنا فقط لأن الشرط userId = صاحب الجلسة
      qrToken: bookings.qrToken,
      checkedInAt: checkIns.checkedInAt,
    })
    .from(bookings)
    .innerJoin(spaces, eq(spaces.id, bookings.spaceId))
    .leftJoin(plans, eq(plans.id, bookings.planId))
    .leftJoin(checkIns, eq(checkIns.bookingId, bookings.id))
    .where(eq(bookings.userId, viewer.id))
    .orderBy(desc(bookings.bookingDate), desc(bookings.startTime), desc(bookings.createdAt))
    .limit(100);
  return c.json({ today: todayInLibya(), bookings: rows.map((r) => ({ ...r, code: bookingCode(r.id) })) }, 200);
});

// ---------- POST /api/me/bookings/:id/cancel ----------
api.post("/me/bookings/:id/cancel", requireRole(), async (c) => {
  const viewer = c.get("viewer");
  const id = uuidParam(c, "id");

  const result = await db.transaction(async (tx) => {
    const [b] = await tx
      .select({ id: bookings.id, userId: bookings.userId, status: bookings.status, bookingDate: bookings.bookingDate })
      .from(bookings)
      .where(eq(bookings.id, id))
      .for("update");
    // حجز غيرك = غير موجود (لا نكشف وجوده)
    if (!b || b.userId !== viewer.id) throw new HttpError(404, "BOOKING_NOT_FOUND", "الحجز غير موجود");
    if (b.status === "cancelled") throw new HttpError(409, "ALREADY_CANCELLED", "الحجز ملغى مسبقًا");
    if (b.bookingDate < todayInLibya()) throw new HttpError(409, "BOOKING_PAST", "لا يمكن إلغاء حجز مضى تاريخه");
    const [ci] = await tx.select({ id: checkIns.id }).from(checkIns).where(eq(checkIns.bookingId, id));
    if (ci) throw new HttpError(409, "ALREADY_CHECKED_IN", "لا يمكن إلغاء حجز سُجّل حضوره");
    const [updated] = await tx.update(bookings).set({ status: "cancelled" }).where(eq(bookings.id, id)).returning({
      id: bookings.id,
      status: bookings.status,
    });
    return updated;
  });

  return c.json({ booking: result }, 200);
});

// ---------- تسجيل الحضور (مشترك بين المسح والبحث اليدوي) ----------
// الحماية من التكرار على مستويين:
// 1) قفل صف الحجز داخل المعاملة: الطلبات المتزامنة لنفس الحجز تنتظر بالدور.
// 2) قيد UNIQUE على check_ins.booking_id: خط الدفاع الأخير في قاعدة البيانات نفسها.
// التحقق الصارم بالترتيب: الرمز موجود ← صاحبه حساب مشترك فعلي ← الحجز مؤكد ← لليوم ← لم يُسجَّل.
const INVALID_QR = "غير مشترك أو الكود غير صالح";

async function checkIn(
  where: SQL,
  viewer: Viewer,
  method: "qr" | "manual",
  notFound: { code: string; message: string }
) {
  return db.transaction(async (tx) => {
    const [booking] = await tx
      .select({
        id: bookings.id,
        customerName: bookings.customerName,
        customerPhone: bookings.customerPhone,
        bookingDate: bookings.bookingDate,
        startTime: bookings.startTime,
        status: bookings.status,
        spaceName: spaces.name,
        memberId: user.id,
        memberName: user.name,
        memberSince: user.createdAt,
      })
      .from(bookings)
      .innerJoin(spaces, eq(spaces.id, bookings.spaceId))
      // left join: حجز بلا حساب (قديم) أو حساب محذوف ⇒ ليس مشتركًا فعليًا
      .leftJoin(user, eq(user.id, bookings.userId))
      .where(where)
      .for("update", { of: bookings });

    if (!booking) throw new HttpError(404, notFound.code, notFound.message);
    if (!booking.memberId) {
      throw new HttpError(404, "NOT_A_MEMBER", `${INVALID_QR}: الحجز غير مرتبط بحساب مشترك`);
    }
    // بيانات المشترك والحجز مع كل رد: يرى الموظف لمن هذا الرمز حتى لو رُفض
    const who = {
      bookingId: booking.id,
      code: bookingCode(booking.id),
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      memberName: booking.memberName,
      memberSince: booking.memberSince,
      spaceName: booking.spaceName,
      bookingDate: booking.bookingDate,
      startTime: booking.startTime,
    };
    if (booking.status !== "confirmed") {
      throw new HttpError(409, "BOOKING_CANCELLED", "هذا الحجز ملغى ولا يمكن تسجيل حضوره", who);
    }
    const today = todayInLibya();
    if (booking.bookingDate !== today) {
      throw new HttpError(
        409,
        "NOT_TODAY",
        booking.bookingDate > today ? "هذا الحجز ليوم قادم، لا لليوم" : "هذا الحجز ليوم مضى",
        { ...who, today }
      );
    }

    const [created] = await tx
      .insert(checkIns)
      .values({ bookingId: booking.id, checkInDate: today, checkedInBy: viewer.name, checkedInById: viewer.id, method })
      .onConflictDoNothing({ target: checkIns.bookingId })
      .returning();

    if (!created) {
      const [existing] = await tx
        .select({ checkedInAt: checkIns.checkedInAt, checkedInBy: checkIns.checkedInBy })
        .from(checkIns)
        .where(eq(checkIns.bookingId, booking.id));
      throw new HttpError(409, "ALREADY_CHECKED_IN", `${booking.customerName} مسجَّل حضوره مسبقًا`, {
        ...who,
        checkedInAt: existing?.checkedInAt,
        checkedInBy: existing?.checkedInBy,
      });
    }
    return { ...created, kind: "booking" as const, ...who };
  });
}

/**
 * حضور مشترك شهري بمسح QR اشتراكه. الرفض الصارم: الرمز موجود ← مرتبط بحساب ← الاشتراك مفعّل
 * (لا بانتظار الدفع ولا ملغى) ← اليوم ضمن فترته ← لم يُسجَّل حضوره اليوم.
 * التكرار ممنوع بقفل صف الاشتراك + UNIQUE(subscription_id, check_in_date).
 */
async function checkInSubscription(token: string, viewer: Viewer, method: "qr" | "manual") {
  return db.transaction(async (tx) => {
    const [sub] = await tx
      .select({
        id: subscriptions.id,
        customerName: subscriptions.customerName,
        customerPhone: subscriptions.customerPhone,
        status: subscriptions.status,
        startDate: subscriptions.startDate,
        endDate: subscriptions.endDate,
        planName: plans.name,
        memberId: user.id,
        memberName: user.name,
        memberSince: user.createdAt,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .leftJoin(user, eq(user.id, subscriptions.userId))
      .where(eq(subscriptions.qrToken, token))
      .for("update", { of: subscriptions });

    if (!sub) throw new HttpError(404, "INVALID_QR", INVALID_QR);
    if (!sub.memberId) {
      throw new HttpError(404, "NOT_A_MEMBER", `${INVALID_QR}: الاشتراك غير مرتبط بحساب مشترك`);
    }
    const who = {
      subscriptionId: sub.id,
      code: bookingCode(sub.id),
      customerName: sub.customerName,
      customerPhone: sub.customerPhone,
      memberName: sub.memberName,
      memberSince: sub.memberSince,
      planName: sub.planName,
      startDate: sub.startDate,
      endDate: sub.endDate,
    };
    const today = todayInLibya();
    if (sub.status === "pending") {
      throw new HttpError(404, "SUBSCRIPTION_INACTIVE", `${INVALID_QR}: الاشتراك بانتظار التفعيل (لم يُدفع بعد)`, who);
    }
    if (sub.status === "cancelled") {
      throw new HttpError(404, "SUBSCRIPTION_CANCELLED", `${INVALID_QR}: الاشتراك ملغى`, who);
    }
    if (!sub.startDate || !sub.endDate || today < sub.startDate || today > sub.endDate) {
      throw new HttpError(404, "SUBSCRIPTION_EXPIRED", `${INVALID_QR}: الاشتراك منتهٍ منذ ${sub.endDate ?? "—"}`, who);
    }

    const [created] = await tx
      .insert(checkIns)
      .values({ subscriptionId: sub.id, checkInDate: today, checkedInBy: viewer.name, checkedInById: viewer.id, method })
      .onConflictDoNothing({ target: [checkIns.subscriptionId, checkIns.checkInDate] })
      .returning();
    if (!created) {
      const [existing] = await tx
        .select({ checkedInAt: checkIns.checkedInAt, checkedInBy: checkIns.checkedInBy })
        .from(checkIns)
        .where(and(eq(checkIns.subscriptionId, sub.id), eq(checkIns.checkInDate, today)));
      throw new HttpError(409, "ALREADY_CHECKED_IN", `${sub.customerName} مسجَّل حضوره اليوم مسبقًا`, {
        ...who,
        checkedInAt: existing?.checkedInAt,
        checkedInBy: existing?.checkedInBy,
      });
    }
    return { ...created, kind: "subscription" as const, ...who };
  });
}

// ---------- POST /api/check-ins/scan ----------
// مسح QR بالكاميرا أو إدخال الرمز (لصق / ماسح USB). يُرسل النص كما قُرئ؛ أي نص لا يطابق
// صيغة رموزنا أو غير موجود في قاعدة البيانات يُرفض بـ «الرمز غير صالح أو غير مشترك».
api.post("/check-ins/scan", requireRole("reception", "admin"), async (c) => {
  const { code, method } = await parseBody(c, scanCheckInSchema);
  const token = parseQrToken(code);
  if (!token) throw new HttpError(404, "INVALID_QR", INVALID_QR);
  // الرمز إما لحجز يومي أو لاشتراك شهري (كلاهما UNIQUE)؛ غير الموجود في الاثنين يُرفض
  const [isBooking] = await db.select({ id: bookings.id }).from(bookings).where(eq(bookings.qrToken, token));
  const result = isBooking
    ? await checkIn(eq(bookings.id, isBooking.id), c.get("viewer"), method, { code: "INVALID_QR", message: INVALID_QR })
    : await checkInSubscription(token, c.get("viewer"), method);
  return c.json({ checkIn: result }, 201);
});

// ---------- POST /api/check-ins ----------
// البحث اليدوي: الموظف يختار الحجز من قائمة حجوزات اليوم (بديل حين ينسى المشترك هاتفه).
api.post("/check-ins", requireRole("reception", "admin"), async (c) => {
  const { bookingId, method } = await parseBody(c, createCheckInSchema);
  const result = await checkIn(eq(bookings.id, bookingId), c.get("viewer"), method, {
    code: "BOOKING_NOT_FOUND",
    message: "الحجز غير موجود",
  });
  return c.json({ checkIn: result }, 201);
});

// =================== الاشتراكات الشهرية ===================

/** حالة الاشتراك كما يراها الناس: «منتهٍ» محسوبة من تاريخ النهاية لا مخزّنة */
const subscriptionState = (s: { status: string; endDate: string | null }, today: string) =>
  s.status === "active" && s.endDate && s.endDate < today ? ("expired" as const) : (s.status as "pending" | "active" | "cancelled");

// ---------- POST /api/subscriptions ----------
// المشترك يطلب باقة شهرية لنفسه؛ يُنشأ الاشتراك «بانتظار التفعيل» مع QR خاص به،
// ولا يُقبل الرمز في الاستقبال حتى يفعّله الموظف بعد الدفع.
api.post("/subscriptions", requireRole(), rateLimit("subscription"), async (c) => {
  const viewer = c.get("viewer");
  const input = await parseBody(c, createSubscriptionSchema);
  const today = todayInLibya();

  const created = await db.transaction(async (tx) => {
    // قفل لكل مستخدم: ضغطتان متزامنتان لا تنشئان اشتراكين
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`subscription:${viewer.id}`}))`);
    const [plan] = await tx
      .select({ id: plans.id, name: plans.name, price: plans.price, billing: plans.billing, isActive: plans.isActive })
      .from(plans)
      .where(eq(plans.id, input.planId));
    if (!plan || !plan.isActive || plan.billing !== "monthly") {
      throw new HttpError(404, "PLAN_NOT_FOUND", "الباقة غير متاحة للاشتراك");
    }
    const [open] = await tx
      .select({ id: subscriptions.id, status: subscriptions.status, endDate: subscriptions.endDate })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.userId, viewer.id),
          or(eq(subscriptions.status, "pending"), and(eq(subscriptions.status, "active"), gte(subscriptions.endDate, today)))
        )
      )
      .limit(1);
    if (open) {
      throw new HttpError(
        409,
        "SUBSCRIPTION_EXISTS",
        open.status === "pending"
          ? "لديك طلب اشتراك بانتظار الدفع؛ أكمله من «حجوزاتي» أو عند الاستقبال"
          : `لديك اشتراك مفعّل حتى ${open.endDate}`,
        { subscriptionId: open.id }
      );
    }
    const [row] = await tx
      .insert(subscriptions)
      .values({ userId: viewer.id, planId: plan.id, customerName: input.customerName, customerPhone: input.customerPhone, price: plan.price })
      .returning();
    return { ...row, code: bookingCode(row.id), planName: plan.name, state: subscriptionState(row, today) };
  });

  return c.json({ subscription: created }, 201);
});

// ---------- GET /api/me/subscriptions ----------
// اشتراكات المستخدم الحالي فقط، مع QR (الشرط userId من الجلسة)
api.get("/me/subscriptions", requireRole(), async (c) => {
  const viewer = c.get("viewer");
  const today = todayInLibya();
  const rows = await db
    .select({
      id: subscriptions.id,
      planName: plans.name,
      price: subscriptions.price,
      customerName: subscriptions.customerName,
      status: subscriptions.status,
      startDate: subscriptions.startDate,
      endDate: subscriptions.endDate,
      qrToken: subscriptions.qrToken,
      createdAt: subscriptions.createdAt,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(subscriptions.userId, viewer.id))
    .orderBy(desc(subscriptions.createdAt))
    .limit(50);
  return c.json(
    {
      today,
      // الدفع الإلكتروني متاح؟ (مفتاح Dafa مضبوط) وهل هو تجريبي (لا ينقل مالًا)
      onlinePayment: isDafaEnabled() ? { test: dafaConfig()?.environment === "test" } : null,
      subscriptions: rows.map((r) => ({ ...r, code: bookingCode(r.id), state: subscriptionState(r, today) })),
    },
    200
  );
});

// ---------- GET /api/subscriptions?status=pending|active|cancelled|all ----------
// الاستقبال والإدارة: طلبات الاشتراك لتفعيلها بعد الدفع. لا يُرسل qr_token للموظفين.
api.get("/subscriptions", requireRole("reception", "admin"), async (c) => {
  const parsed = subscriptionsQuerySchema.safeParse({ status: c.req.query("status") || undefined });
  if (!parsed.success) {
    return c.json(validationError(z.flattenError(parsed.error).fieldErrors, c.get("requestId")), 400);
  }
  const { status } = parsed.data;
  const today = todayInLibya();
  const rows = await db
    .select({
      id: subscriptions.id,
      customerName: subscriptions.customerName,
      customerPhone: subscriptions.customerPhone,
      memberName: user.name,
      planName: plans.name,
      price: subscriptions.price,
      status: subscriptions.status,
      startDate: subscriptions.startDate,
      endDate: subscriptions.endDate,
      activatedBy: subscriptions.activatedBy,
      createdAt: subscriptions.createdAt,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .leftJoin(user, eq(user.id, subscriptions.userId))
    .where(status === "all" ? undefined : eq(subscriptions.status, status))
    .orderBy(desc(subscriptions.createdAt))
    .limit(200);
  return c.json(
    { today, subscriptions: rows.map((r) => ({ ...r, code: bookingCode(r.id), state: subscriptionState(r, today) })) },
    200
  );
});

// ---------- POST /api/subscriptions/:id/activate ----------
// بعد استلام الدفع في الاستقبال: الفترة SUBSCRIPTION_DAYS يومًا تبدأ من اليوم
api.post("/subscriptions/:id/activate", requireRole("reception", "admin"), async (c) => {
  const viewer = c.get("viewer");
  const id = uuidParam(c, "id");
  const today = todayInLibya();
  const row = await db.transaction(async (tx) => {
    const [sub] = await tx
      .select({ id: subscriptions.id, status: subscriptions.status, userId: subscriptions.userId })
      .from(subscriptions)
      .where(eq(subscriptions.id, id))
      .for("update");
    if (!sub) throw new HttpError(404, "SUBSCRIPTION_NOT_FOUND", "الاشتراك غير موجود");
    if (!sub.userId) throw new HttpError(409, "NOT_A_MEMBER", "حساب صاحب الاشتراك محذوف؛ لا يمكن تفعيله");
    if (sub.status !== "pending") {
      throw new HttpError(409, "NOT_PENDING", sub.status === "active" ? "الاشتراك مفعّل مسبقًا" : "الاشتراك ملغى ولا يمكن تفعيله");
    }
    const [updated] = await tx
      .update(subscriptions)
      .set({
        status: "active",
        startDate: today,
        endDate: shiftDate(today, SUBSCRIPTION_DAYS - 1),
        activatedAt: new Date(),
        activatedBy: viewer.name,
        activatedById: viewer.id,
      })
      .where(eq(subscriptions.id, id))
      .returning({ id: subscriptions.id, status: subscriptions.status, startDate: subscriptions.startDate, endDate: subscriptions.endDate });
    return updated;
  });
  return c.json({ subscription: row }, 200);
});

// ---------- POST /api/subscriptions/:id/cancel ----------
// الاستقبال/الإدارة يلغون اشتراكًا (طلب لم يُدفع، أو استرداد): يُرفض رمزه فورًا في المسح
api.post("/subscriptions/:id/cancel", requireRole("reception", "admin"), async (c) => {
  const id = uuidParam(c, "id");
  const [row] = await db
    .update(subscriptions)
    .set({ status: "cancelled" })
    .where(and(eq(subscriptions.id, id), inArray(subscriptions.status, ["pending", "active"])))
    .returning({ id: subscriptions.id, status: subscriptions.status });
  if (!row) {
    const [exists] = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.id, id));
    if (!exists) throw new HttpError(404, "SUBSCRIPTION_NOT_FOUND", "الاشتراك غير موجود");
    throw new HttpError(409, "ALREADY_CANCELLED", "الاشتراك ملغى مسبقًا");
  }
  return c.json({ subscription: row }, 200);
});

// =================== الدفع الإلكتروني (Dafa) ===================
// المنطق كله في server/payments.ts؛ هنا التحقق من المدخلات والصلاحيات فقط.

// ---------- POST /api/subscriptions/:id/payments ----------
// صاحب الاشتراك يبدأ الدفع: { provider, userIdentifier?, birthyear? }
// الرد: needsOtp ⇒ اطلب الرمز من العميل؛ paymentPageUrl ⇒ وجّهه إلى صفحة البطاقات.
api.post("/subscriptions/:id/payments", requireRole(), rateLimit("paymentStart"), async (c) => {
  const id = uuidParam(c, "id");
  const input = await parseBody(c, initiatePaymentSchema);
  const payment = await startSubscriptionPayment(c.get("viewer"), id, input);
  return c.json({ payment }, 201);
});

// ---------- POST /api/payments/:id/confirm ----------
// تأكيد OTP: { otp }. النجاح يعني أن البوابة أكدت الاستلام وفُعّل الاشتراك.
api.post("/payments/:id/confirm", requireRole(), rateLimit("paymentOtp"), async (c) => {
  const id = uuidParam(c, "id");
  const { otp } = await parseBody(c, confirmPaymentSchema);
  const outcome = await confirmOtp(c.get("viewer"), id, otp);
  return c.json({ payment: outcome }, 200);
});

// ---------- POST /api/subscriptions/:id/payments/check ----------
// بعد صفحة البطاقات أو إن تأخر الإشعار: يسأل البوابة عن محاولات الدفع المعلّقة
api.post("/subscriptions/:id/payments/check", requireRole(), rateLimit("paymentCheck"), async (c) => {
  const id = uuidParam(c, "id");
  const outcome = await checkSubscriptionPayments(c.get("viewer"), id);
  return c.json({ payment: outcome }, 200);
});

// ---------- POST /api/payments/dafa/webhook ----------
// إشعار البوابة (callback_url). غير موقّع، فلا نثق بجسمه: نأخذ transaction_id فقط
// ونسأل البوابة عن الحالة. نرد 200 لكل ما عالجناه أو لا يخصنا، و503 إن تعذّر
// سؤال البوابة أو قاعدة البيانات حتى تعيد الإرسال (بعد ~30 ثانية ثم ~دقيقتين).
api.post("/payments/dafa/webhook", rateLimit("webhook", "ip"), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = dafaWebhookSchema.safeParse(body);
  if (!parsed.success) return c.json({ ok: false, error: "INVALID_WEBHOOK" }, 400);

  const sent = c.req.header("X-Dafa-Environment");
  const ours = dafaConfig()?.environment;
  if (sent && ours && sent !== ours) {
    console.warn(`[dafa] webhook from ${sent} environment ignored (this server uses ${ours})`);
    return c.json({ ok: true, ignored: true }, 200);
  }
  const outcome = await settlePayment(parsed.data.transaction_id);
  return c.json({ ok: true, status: outcome?.status ?? "unknown" }, 200);
});

// ---------- POST /api/payments/mock/:id/pay ----------
// صفحة البطاقات المحاكاة فقط (DAFA_MOCK=true في التطوير المحلي فقط): تدفع ثم تحاكي إشعار البوابة.
// فحصان مستقلان: البيئة نفسها (isMockAllowed) ثم الإعداد — أي نشر على Vercel أو بناء إنتاج يرد 404.
api.post("/payments/mock/:id/pay", async (c) => {
  if (!isMockAllowed() || !dafaConfig()?.mock) throw new HttpError(404, "NOT_FOUND", "العنصر غير موجود");
  const { otp } = await parseBody(c, confirmPaymentSchema);
  try {
    mockPayCard(c.req.param("id"), otp);
  } catch (err) {
    if (!(err instanceof MockHttpError)) throw err;
    const b = err.body as { message?: string; data?: { code?: string } };
    throw new HttpError(err.status === 404 ? 404 : 400, b.data?.code ?? "PAYMENT_DECLINED", b.message ?? "تعذّر الدفع");
  }
  await settlePayment(c.req.param("id"));
  return c.json({ ok: true }, 200);
});

// ---------- GET /api/attendance?date=YYYY-MM-DD ----------
// حجوزات اليوم المؤكدة + حالة حضور كل منها. الاستقبال والإدارة فقط؛
// البريد الإلكتروني لا يُرسل إلا للإدارة (أقل قدر من البيانات لكل دور).
api.get("/attendance", requireRole("reception", "admin"), async (c) => {
  const requestId = c.get("requestId");
  const viewer = c.get("viewer");
  const parsed = attendanceQuerySchema.safeParse({ date: c.req.query("date") || undefined });
  if (!parsed.success) {
    return c.json(validationError(z.flattenError(parsed.error).fieldErrors, requestId), 400);
  }
  const date = parsed.data.date ?? todayInLibya();

  const rows = await db
    .select({
      bookingId: bookings.id,
      customerName: bookings.customerName,
      startTime: bookings.startTime,
      customerPhone: bookings.customerPhone,
      customerEmail: bookings.customerEmail,
      spaceName: spaces.name,
      spaceType: spaces.type,
      checkedInAt: checkIns.checkedInAt,
      checkedInBy: checkIns.checkedInBy,
      method: checkIns.method,
    })
    .from(bookings)
    .innerJoin(spaces, eq(spaces.id, bookings.spaceId))
    .leftJoin(checkIns, eq(checkIns.bookingId, bookings.id))
    .where(and(eq(bookings.bookingDate, date), eq(bookings.status, "confirmed")))
    // حسب وقت الوصول المتوقَّع (الحجوزات القديمة بلا وقت في الآخر)
    .orderBy(sql`${bookings.startTime} asc nulls last`, asc(spaces.name), asc(bookings.customerName));

  const records = rows.map(({ customerEmail, ...r }) => ({
    ...r,
    code: bookingCode(r.bookingId),
    ...(viewer.role === "admin" ? { customerEmail } : {}),
  }));
  const checkedIn = records.filter((r) => r.checkedInAt).length;
  const viaQr = records.filter((r) => r.method === "qr").length;

  // حضور المشتركين الشهريين في هذا اليوم (ليسوا حجوزات، فيُعرضون منفصلين)
  const visits = await db
    .select({
      checkInId: checkIns.id,
      subscriptionId: subscriptions.id,
      customerName: subscriptions.customerName,
      customerPhone: subscriptions.customerPhone,
      planName: plans.name,
      endDate: subscriptions.endDate,
      checkedInAt: checkIns.checkedInAt,
      checkedInBy: checkIns.checkedInBy,
      method: checkIns.method,
    })
    .from(checkIns)
    .innerJoin(subscriptions, eq(subscriptions.id, checkIns.subscriptionId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(and(isNotNull(checkIns.subscriptionId), eq(checkIns.checkInDate, date)))
    .orderBy(asc(checkIns.checkedInAt));

  return c.json(
    {
      date,
      isToday: date === todayInLibya(),
      viewerRole: viewer.role,
      summary: { total: records.length, checkedIn, remaining: records.length - checkedIn, viaQr, subscribers: visits.length },
      records,
      subscriberVisits: visits.map((v) => ({ ...v, code: bookingCode(v.subscriptionId) })),
    },
    200
  );
});

// =================== الإدارة (admin فقط) ===================
const admin = new Hono<Env>();
admin.use("*", requireRole("admin"));

// ---------- GET /api/admin/spaces ----------
// كل المساحات (النشطة والمعطّلة) مع عدد الحجوزات القادمة لكل منها
admin.get("/spaces", async (c) => {
  const today = todayInLibya();
  const upcoming = db
    .select({ spaceId: bookings.spaceId, n: count().as("n") })
    .from(bookings)
    .where(and(gte(bookings.bookingDate, today), eq(bookings.status, "confirmed")))
    .groupBy(bookings.spaceId)
    .as("upcoming");
  const rows = await db
    .select({
      id: spaces.id,
      name: spaces.name,
      type: spaces.type,
      capacity: spaces.capacity,
      isActive: spaces.isActive,
      createdAt: spaces.createdAt,
      upcomingBookings: sql<number>`coalesce(${upcoming.n}, 0)::int`,
    })
    .from(spaces)
    .leftJoin(upcoming, eq(upcoming.spaceId, spaces.id))
    .orderBy(desc(spaces.isActive), asc(spaces.createdAt));
  return c.json({ spaces: rows }, 200);
});

// ---------- POST /api/admin/spaces ----------
admin.post("/spaces", async (c) => {
  const input = await parseBody(c, createSpaceSchema);
  const [created] = await db.insert(spaces).values(input).returning();
  return c.json({ space: created }, 201);
});

// ---------- PATCH /api/admin/spaces/:id ----------
// تقليل السعة تحت عدد حجوزات يوم قادم مرفوض (409) حتى لا تصبح حجوزات مؤكدة «زائدة»
admin.patch("/spaces/:id", async (c) => {
  const id = uuidParam(c, "id");
  const input = await parseBody(c, updateSpaceSchema);

  const updated = await db.transaction(async (tx) => {
    // نفس قفل صف المساحة الذي يستخدمه الحجز: لا يتسلل حجز أثناء تعديل السعة
    const [space] = await tx.select().from(spaces).where(eq(spaces.id, id)).for("update");
    if (!space) throw new HttpError(404, "SPACE_NOT_FOUND", "المساحة غير موجودة");

    if (input.capacity !== undefined && input.capacity < space.capacity) {
      const [peak] = await tx
        .select({ day: bookings.bookingDate, n: count() })
        .from(bookings)
        .where(and(eq(bookings.spaceId, id), gte(bookings.bookingDate, todayInLibya()), eq(bookings.status, "confirmed")))
        .groupBy(bookings.bookingDate)
        .orderBy(desc(count()))
        .limit(1);
      if (peak && peak.n > input.capacity) {
        throw new HttpError(
          409,
          "CAPACITY_BELOW_BOOKINGS",
          `لا يمكن تقليل السعة إلى ${input.capacity}: يوجد ${peak.n} حجوزات مؤكدة يوم ${peak.day}`,
          { fieldErrors: { capacity: [`الحد الأدنى الآن ${peak.n} (حجوزات يوم ${peak.day})`] } }
        );
      }
    }
    const [row] = await tx.update(spaces).set(input).where(eq(spaces.id, id)).returning();
    return row;
  });

  return c.json({ space: updated }, 200);
});

// ---------- GET /api/admin/plans ----------
// كل الباقات (النشطة والمعطّلة) مع عدد الاشتراكات المفعّلة لكل باقة
admin.get("/plans", async (c) => {
  const today = todayInLibya();
  const activeSubs = db
    .select({ planId: subscriptions.planId, n: count().as("n") })
    .from(subscriptions)
    .where(and(eq(subscriptions.status, "active"), gte(subscriptions.endDate, today)))
    .groupBy(subscriptions.planId)
    .as("active_subs");
  const rows = await db
    .select({
      id: plans.id,
      name: plans.name,
      description: plans.description,
      price: plans.price,
      billing: plans.billing,
      spaceType: plans.spaceType,
      features: plans.features,
      sortOrder: plans.sortOrder,
      highlighted: plans.highlighted,
      isActive: plans.isActive,
      activeSubscriptions: sql<number>`coalesce(${activeSubs.n}, 0)::int`,
    })
    .from(plans)
    .leftJoin(activeSubs, eq(activeSubs.planId, plans.id))
    .orderBy(desc(plans.isActive), asc(plans.sortOrder), asc(plans.createdAt));
  return c.json({ plans: rows }, 200);
});

/** نوع المساحة يخص الباقات اليومية فقط */
const normalizePlan = <T extends { billing: string; spaceType: string | null }>(p: T): T =>
  p.billing === "monthly" ? { ...p, spaceType: null } : p;

// ---------- POST /api/admin/plans ----------
admin.post("/plans", async (c) => {
  const input = normalizePlan(await parseBody(c, createPlanSchema));
  const [created] = await db.insert(plans).values(input).returning();
  return c.json({ plan: created }, 201);
});

// ---------- PUT /api/admin/plans/:id ----------
// تعديل كامل للباقة. الحجوزات والاشتراكات السابقة تحتفظ بسعرها وقت الشراء.
admin.put("/plans/:id", async (c) => {
  const id = uuidParam(c, "id");
  const input = normalizePlan(await parseBody(c, createPlanSchema));
  const [row] = await db.update(plans).set(input).where(eq(plans.id, id)).returning();
  if (!row) throw new HttpError(404, "PLAN_NOT_FOUND", "الباقة غير موجودة");
  return c.json({ plan: row }, 200);
});

// ---------- PATCH /api/admin/plans/:id ----------
// تفعيل/تعطيل فقط (التعطيل يخفي الباقة؛ الاشتراكات القائمة تبقى سارية)
admin.patch("/plans/:id", async (c) => {
  const id = uuidParam(c, "id");
  const { isActive } = await parseBody(c, togglePlanSchema);
  const [row] = await db.update(plans).set({ isActive }).where(eq(plans.id, id)).returning();
  if (!row) throw new HttpError(404, "PLAN_NOT_FOUND", "الباقة غير موجودة");
  return c.json({ plan: row }, 200);
});

// ---------- GET /api/admin/users?q= ----------
admin.get("/users", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  const pattern = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const rows = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt })
    .from(user)
    .where(q ? or(ilike(user.name, pattern), ilike(user.email, pattern)) : undefined)
    .orderBy(sql`case ${user.role} when 'admin' then 0 when 'reception' then 1 else 2 end`, asc(user.name))
    .limit(200);
  return c.json({ users: rows }, 200);
});

// ---------- PATCH /api/admin/users/:id ----------
admin.patch("/users/:id", async (c) => {
  const viewer = c.get("viewer");
  const id = c.req.param("id");
  const { role } = await parseBody(c, updateUserRoleSchema);
  // يمنع الأدمن من سحب صلاحيته بنفسه فيبقى النظام بلا مدير
  if (id === viewer.id && role !== "admin") {
    throw new HttpError(409, "CANNOT_DEMOTE_SELF", "لا يمكنك إزالة صلاحية الإدارة عن حسابك");
  }
  const [row] = await db
    .update(user)
    .set({ role })
    .where(eq(user.id, id))
    .returning({ id: user.id, name: user.name, email: user.email, role: user.role });
  if (!row) throw new HttpError(404, "USER_NOT_FOUND", "المستخدم غير موجود");
  return c.json({ user: row }, 200);
});

api.route("/admin", admin);

// ---------- معالجة موحّدة للأخطاء ----------
api.notFound((c) => c.json({ error: "NOT_FOUND", message: "المسار غير موجود" }, 404));

api.onError((err, c) => {
  const requestId = c.get("requestId");
  if (err instanceof HttpError) {
    if (err.status === 429 && typeof err.extra.retryAfter === "number") c.header("Retry-After", String(err.extra.retryAfter));
    return c.json({ error: err.code, message: err.message, ...err.extra, requestId }, err.status);
  }
  // التفاصيل في سجلات الخادم فقط — لا تُرسل رسائل قاعدة البيانات أو الـStack للمستخدم
  console.error(`[${requestId}] unhandled error:`, err);
  if (isDbUnavailable(err)) {
    return c.json({ error: "SERVICE_UNAVAILABLE", message: "الخدمة غير متاحة مؤقتًا، حاول بعد دقيقة", requestId }, 503);
  }
  return c.json({ error: "INTERNAL_ERROR", message: "حدث خطأ غير متوقع، حاول مرة أخرى", requestId }, 500);
});
