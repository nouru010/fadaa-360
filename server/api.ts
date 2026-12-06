import { Hono } from "hono";
import { and, asc, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, checkIns, spaces } from "@/db/schema";
import { attendanceQuerySchema, createBookingSchema, createCheckInSchema, todayInLibya } from "./validation";
import { requireStaff, type Staff } from "./auth";
import { HttpError, isDbUnavailable } from "./errors";
import { z } from "zod";

type Env = { Variables: { requestId: string; staff: Staff } };

/** رمز الحجز المعروض للمشترك: أول 8 خانات من الـuuid بأحرف كبيرة */
const bookingCode = (id: string) => id.slice(0, 8).toUpperCase();

const validationError = (fieldErrors: Record<string, string[] | undefined>, requestId: string) => ({
  error: "VALIDATION_ERROR",
  message: "بعض الحقول غير صحيحة",
  fieldErrors,
  requestId,
});

export const api = new Hono<Env>().basePath("/api");

// معرّف لكل طلب: يُعاد للمستخدم ويُكتب في السجلات لربط الشكوى بالخطأ الفعلي
api.use("*", async (c, next) => {
  const requestId = `req_${crypto.randomUUID().slice(0, 12)}`;
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
});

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

// ---------- GET /api/spaces ----------
// المساحات النشطة لنموذج الحجز (السعة من قاعدة البيانات لا من الكود)
api.get("/spaces", async (c) => {
  const rows = await db
    .select({ id: spaces.id, name: spaces.name, type: spaces.type, capacity: spaces.capacity })
    .from(spaces)
    .where(eq(spaces.isActive, true))
    .orderBy(spaces.createdAt);
  return c.json({ spaces: rows }, 200);
});

// ---------- POST /api/bookings ----------
api.post("/bookings", async (c) => {
  const requestId = c.get("requestId");

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "INVALID_JSON", message: "جسم الطلب ليس JSON صالحًا", requestId }, 400);
  }

  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      validationError(z.flattenError(parsed.error).fieldErrors, requestId),
      400
    );
  }
  const input = parsed.data;

  // كل شيء داخل معاملة واحدة: قفل صف المساحة يجعل الطلبات المتزامنة على نفس المساحة
  // تنتظر بالدور، فلا يقرأ طلبان العدد نفسه ثم يحجزان آخر مقعد معًا.
  const booking = await db.transaction(async (tx) => {
    const [space] = await tx
      .select({ id: spaces.id, name: spaces.name, capacity: spaces.capacity, isActive: spaces.isActive })
      .from(spaces)
      .where(eq(spaces.id, input.spaceId))
      .for("update");

    if (!space || !space.isActive) {
      throw new HttpError(404, "SPACE_NOT_FOUND", "المساحة المطلوبة غير موجودة");
    }

    const [{ value: taken }] = await tx
      .select({ value: count() })
      .from(bookings)
      .where(
        and(
          eq(bookings.spaceId, space.id),
          eq(bookings.bookingDate, input.bookingDate),
          eq(bookings.status, "confirmed")
        )
      );

    if (taken >= space.capacity) {
      throw new HttpError(409, "SPACE_FULL", "المساحة ممتلئة في هذا التاريخ، اختر تاريخًا آخر", {
        capacity: space.capacity,
        booked: taken,
      });
    }

    const [created] = await tx.insert(bookings).values(input).returning();
    return { ...created, spaceName: space.name, remaining: space.capacity - taken - 1 };
  });

  return c.json({ booking }, 201);
});

// ---------- GET /api/staff/me ----------
// تتحقق الواجهة من رمز الموظف وتعرف دوره
api.get("/staff/me", requireStaff("reception", "admin"), (c) => c.json({ staff: c.get("staff") }, 200));

// ---------- POST /api/check-ins ----------
// الاستقبال فقط (design.md §3). الحماية من التكرار على مستويين:
// 1) قفل صف الحجز داخل المعاملة: الطلبات المتزامنة لنفس الحجز تنتظر بالدور.
// 2) قيد UNIQUE على check_ins.booking_id: خط الدفاع الأخير في قاعدة البيانات نفسها.
api.post("/check-ins", requireStaff("reception"), async (c) => {
  const requestId = c.get("requestId");
  const staff = c.get("staff");

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "INVALID_JSON", message: "جسم الطلب ليس JSON صالحًا", requestId }, 400);
  }
  const parsed = createCheckInSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(validationError(z.flattenError(parsed.error).fieldErrors, requestId), 400);
  }
  const { bookingId } = parsed.data;

  const checkIn = await db.transaction(async (tx) => {
    const [booking] = await tx
      .select({ id: bookings.id, customerName: bookings.customerName, bookingDate: bookings.bookingDate, status: bookings.status })
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .for("update");

    if (!booking) throw new HttpError(404, "BOOKING_NOT_FOUND", "الحجز غير موجود");
    if (booking.status !== "confirmed") {
      throw new HttpError(409, "BOOKING_CANCELLED", "هذا الحجز ملغى ولا يمكن تسجيل حضوره");
    }
    const today = todayInLibya();
    if (booking.bookingDate !== today) {
      throw new HttpError(409, "NOT_TODAY", "تسجيل الحضور متاح فقط في يوم الحجز نفسه", {
        bookingDate: booking.bookingDate,
        today,
      });
    }

    const [created] = await tx
      .insert(checkIns)
      .values({ bookingId, checkedInBy: staff.username })
      .onConflictDoNothing({ target: checkIns.bookingId })
      .returning();

    if (!created) {
      const [existing] = await tx
        .select({ checkedInAt: checkIns.checkedInAt, checkedInBy: checkIns.checkedInBy })
        .from(checkIns)
        .where(eq(checkIns.bookingId, bookingId));
      throw new HttpError(409, "ALREADY_CHECKED_IN", `${booking.customerName} مسجَّل حضوره مسبقًا`, {
        bookingId,
        checkedInAt: existing?.checkedInAt,
        checkedInBy: existing?.checkedInBy,
      });
    }
    return { ...created, code: bookingCode(bookingId), customerName: booking.customerName };
  });

  return c.json({ checkIn }, 201);
});

// ---------- GET /api/attendance?date=YYYY-MM-DD ----------
// حجوزات اليوم المؤكدة + حالة حضور كل منها. الاستقبال والإدارة فقط؛
// البريد الإلكتروني لا يُرسل إلا للإدارة (أقل قدر من البيانات لكل دور).
api.get("/attendance", requireStaff("reception", "admin"), async (c) => {
  const requestId = c.get("requestId");
  const staff = c.get("staff");
  const parsed = attendanceQuerySchema.safeParse({ date: c.req.query("date") || undefined });
  if (!parsed.success) {
    return c.json(validationError(z.flattenError(parsed.error).fieldErrors, requestId), 400);
  }
  const date = parsed.data.date ?? todayInLibya();

  const rows = await db
    .select({
      bookingId: bookings.id,
      customerName: bookings.customerName,
      customerPhone: bookings.customerPhone,
      customerEmail: bookings.customerEmail,
      spaceName: spaces.name,
      spaceType: spaces.type,
      checkedInAt: checkIns.checkedInAt,
      checkedInBy: checkIns.checkedInBy,
    })
    .from(bookings)
    .innerJoin(spaces, eq(spaces.id, bookings.spaceId))
    .leftJoin(checkIns, eq(checkIns.bookingId, bookings.id))
    .where(and(eq(bookings.bookingDate, date), eq(bookings.status, "confirmed")))
    .orderBy(asc(spaces.name), asc(bookings.customerName));

  const records = rows.map(({ customerEmail, ...r }) => ({
    ...r,
    code: bookingCode(r.bookingId),
    ...(staff.role === "admin" ? { customerEmail } : {}),
  }));
  const checkedIn = records.filter((r) => r.checkedInAt).length;

  return c.json(
    {
      date,
      isToday: date === todayInLibya(),
      viewerRole: staff.role,
      summary: { total: records.length, checkedIn, remaining: records.length - checkedIn },
      records,
    },
    200
  );
});

// ---------- معالجة موحّدة للأخطاء ----------
api.notFound((c) => c.json({ error: "NOT_FOUND", message: "المسار غير موجود" }, 404));

api.onError((err, c) => {
  const requestId = c.get("requestId");
  if (err instanceof HttpError) {
    return c.json({ error: err.code, message: err.message, ...err.extra, requestId }, err.status);
  }
  // التفاصيل في سجلات الخادم فقط — لا تُرسل رسائل قاعدة البيانات أو الـStack للمستخدم
  console.error(`[${requestId}] unhandled error:`, err);
  if (isDbUnavailable(err)) {
    return c.json(
      { error: "SERVICE_UNAVAILABLE", message: "الخدمة غير متاحة مؤقتًا، حاول بعد دقيقة", requestId },
      503
    );
  }
  return c.json({ error: "INTERNAL_ERROR", message: "حدث خطأ غير متوقع، حاول مرة أخرى", requestId }, 500);
});
