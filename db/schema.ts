/**
 * مخطط قاعدة البيانات — Cycle 1 (spaces + bookings)
 *
 * لماذا uuid بدل الأرقام المتسلسلة (serial)؟
 * 1. عدم قابلية التخمين: معرّف الحجز يظهر في الروابط والإيصالات؛ مع الأرقام المتسلسلة
 *    يستطيع أي شخص تجربة /bookings/101 ثم 102 والوصول لحجوزات غيره (IDOR).
 * 2. عدم كشف حجم العمل: الرقم 57 يخبر المنافس أن لدينا 57 حجزًا فقط.
 * 3. التوليد خارج قاعدة البيانات: يمكن إنشاء المعرّف في الخادم أو الواجهة قبل الإدراج،
 *    وتسهل الاستيراد والدمج بين البيئات (تطوير/إنتاج) دون تعارض في الأرقام.
 * الكلفة: 16 بايت بدل 4، وفهرسة أبطأ قليلًا — مقبولة تمامًا بحجم بياناتنا.
 * defaultRandom() تستخدم gen_random_uuid() المدمجة في PostgreSQL 13+ دون إضافات.
 */
import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const spaces = pgTable(
  "spaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    // desk = مكتب، seat = مقعد في مساحة مشتركة، meeting_room = غرفة اجتماعات
    type: text("type", { enum: ["desk", "seat", "meeting_room"] }).notNull(),
    // السعة يديرها الأدمن من قاعدة البيانات، وليست ثابتة في الكود
    capacity: integer("capacity").notNull(),
    panoramaUrl: text("panorama_url"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("spaces_capacity_positive", sql`${t.capacity} > 0`),
    check("spaces_type_valid", sql`${t.type} in ('desk', 'seat', 'meeting_room')`),
  ]
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "restrict" }),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    // Migration 0002: رقم هاتف ليبي اختياري بصيغة موحّدة 09XXXXXXXX ليبحث به الاستقبال
    // (nullable: الحجوزات القديمة بلا هاتف ولا نخترع لها قيمة)
    customerPhone: text("customer_phone"),
    bookingDate: date("booking_date", { mode: "string" }).notNull(),
    // Migration 0001: ملاحظات اختيارية من المشترك (عمود nullable فلا يمس الصفوف القائمة)
    notes: text("notes"),
    status: text("status", { enum: ["confirmed", "cancelled"] }).notNull().default("confirmed"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // يسرّع عدّ حجوزات المساحة في يوم معيّن داخل معاملة الحجز
    index("bookings_space_date_idx").on(t.spaceId, t.bookingDate),
    check("bookings_status_valid", sql`${t.status} in ('confirmed', 'cancelled')`),
    check("bookings_notes_length", sql`char_length(${t.notes}) <= 500`),
    check("bookings_phone_format", sql`${t.customerPhone} ~ '^09[1-5][0-9]{7}$'`),
  ]
);

/**
 * Migration 0002 — تسجيل الحضور (FR-22)
 * booking_id فريد (UNIQUE): قاعدة البيانات نفسها ترفض الحضور الثاني لنفس الحجز،
 * حتى لو ضغط موظفان في نفس اللحظة أو تجاوز أحدهم الواجهة.
 * checked_in_by: اسم حساب الموظف من رمز الدخول المؤقت؛ يصبح مرجعًا لجدول user
 * في Better Auth عند إضافته (انظر design.md).
 */
export const checkIns = pgTable(
  "check_ins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "restrict" }),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).notNull().defaultNow(),
    checkedInBy: text("checked_in_by").notNull(),
  },
  (t) => [unique("check_ins_booking_id_unique").on(t.bookingId)]
);

export type Space = typeof spaces.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type CheckIn = typeof checkIns.$inferSelect;
