/**
 * مخطط قاعدة البيانات — Cycle 1 (Better Auth + spaces + bookings + check_ins)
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
import { PAYMENT_PROVIDERS } from "../lib/payments";
import { bigint, boolean, check, date, index, integer, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/**
 * Migration 0003 — جداول Better Auth (user / session / account / verification).
 * الأسماء والأعمدة كما يتوقعها محوّل Drizzle في Better Auth (مولّدة بمولّده ثم مراجعة).
 * المعرّفات نصية يولّدها Better Auth. لا يكتب الكود في هذه الجداول مباشرة،
 * باستثناء user.role الذي يغيّره الأدمن فقط عبر /api/admin/users.
 */
export const USER_ROLES = ["member", "reception", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    // Migration 0007: الدخول باسم المستخدم (Better Auth username plugin) — يُخزَّن بأحرف صغيرة
    username: text("username").unique(),
    displayUsername: text("display_username"),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    // input: false في Better Auth: لا يستطيع المستخدم اختيار دوره عند التسجيل
    role: text("role", { enum: USER_ROLES }).notNull().default("member"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [check("user_role_valid", sql`${t.role} in ('member', 'reception', 'admin')`)]
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_userId_idx").on(t.userId)]
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("account_userId_idx").on(t.userId)]
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)]
);

/**
 * Migration 0009 — تحديد معدل طلبات Better Auth (/api/auth/*) في قاعدة البيانات بدل ذاكرة العملية،
 * حتى يتشارك العدّادَ كلُّ نسخ Vercel (الذاكرة لكل نسخة على حدة فكان الحد شكليًا).
 * الشكل كما يطلبه Better Auth (model "rateLimit"): key فريد، count، lastRequest بالمللي ثانية.
 * Better Auth يزيد العدّاد بتحديث شرطي ذري، ويحذف الصفوف المنتهية بنفسه.
 */
export const rateLimit = pgTable(
  "rate_limit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
  },
  (t) => [index("rate_limit_last_request_idx").on(t.lastRequest)]
);

/**
 * Migration 0009 — تحديد معدل مسارات الـAPI الحساسة (الحجز، الاشتراك، الدفع، OTP، إشعار البوابة).
 * جدول منفصل عن rate_limit: لـBetter Auth دلالة نافذة وحذف تلقائي خاصان به لا يناسبان نوافذنا.
 * نافذة ثابتة تُحدَّث بعبارة INSERT … ON CONFLICT واحدة (ذرية عبر كل النسخ) — server/rate-limit.ts.
 */
export const apiRateLimits = pgTable(
  "api_rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("api_rate_limits_window_start_idx").on(t.windowStart)]
);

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

/**
 * Migration 0006 — باقات الأسعار (مصدر واحد للأسعار يعدّله الأدمن من /admin/plans).
 * per_day: سعر لليوم يمر عبر نموذج الحجز (/book?plan=) ويمكن قصره على نوع مساحة.
 * monthly: اشتراك شهري (SUBSCRIPTION_DAYS يومًا) يصدر له QR خاص بعد تفعيله في الاستقبال.
 * السعر بالدينار الليبي numeric(10,2) — لا أعداد عشرية تقريبية للمال.
 */
export const PLAN_BILLING = ["per_day", "monthly"] as const;
export type PlanBilling = (typeof PLAN_BILLING)[number];
export const SUBSCRIPTION_DAYS = 30;

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description"),
    price: numeric("price", { precision: 10, scale: 2, mode: "number" }).notNull(),
    billing: text("billing", { enum: PLAN_BILLING }).notNull(),
    // per_day فقط: يحصر الحجز بنوع مساحة (null = أي مساحة)
    spaceType: text("space_type", { enum: ["desk", "seat", "meeting_room"] }),
    features: text("features").array().notNull().default(sql`'{}'::text[]`),
    sortOrder: integer("sort_order").notNull().default(0),
    highlighted: boolean("highlighted").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("plans_price_non_negative", sql`${t.price} >= 0`),
    check("plans_billing_valid", sql`${t.billing} in ('per_day', 'monthly')`),
    check("plans_space_type_valid", sql`${t.spaceType} in ('desk', 'seat', 'meeting_room')`),
  ]
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => spaces.id, { onDelete: "restrict" }),
    // Migration 0003: صاحب الحجز (حساب Better Auth). nullable لأن حجوزات ما قبل
    // تسجيل الدخول بلا مستخدم، و SET NULL حتى لا يمسح حذف حساب سجل الحضور
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    customerName: text("customer_name").notNull(),
    customerEmail: text("customer_email").notNull(),
    // Migration 0002: رقم هاتف ليبي اختياري بصيغة موحّدة 09XXXXXXXX ليبحث به الاستقبال
    // (nullable: الحجوزات القديمة بلا هاتف ولا نخترع لها قيمة)
    customerPhone: text("customer_phone"),
    bookingDate: date("booking_date", { mode: "string" }).notNull(),
    // Migration 0004: وقت البدء المتوقَّع HH:MM ضمن ساعات العمل (lib/hours.ts).
    // nullable: الحجوزات السابقة بلا وقت ولا نخترع لها قيمة. السعة تبقى يومية.
    startTime: text("start_time"),
    // Migration 0001: ملاحظات اختيارية من المشترك (عمود nullable فلا يمس الصفوف القائمة)
    notes: text("notes"),
    status: text("status", { enum: ["confirmed", "cancelled"] }).notNull().default("confirmed"),
    // Migration 0006: الباقة التي حُجز من خلالها والسعر وقت الحجز (يبقى ثابتًا لو تغيّر سعر الباقة لاحقًا)
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "set null" }),
    priceAtBooking: numeric("price_at_booking", { precision: 10, scale: 2, mode: "number" }),
    // Migration 0005: رمز التحقق السري الذي يحمله QR المشترك. 64 خانة hex من uuid عشوائيين
    // (244 بت عشوائية، دوال PostgreSQL المدمجة بلا امتدادات). الاستقبال يتحقق منه في الخادم فقط؛
    // لا يُرسل إلا لصاحب الحجز. الحجوزات القائمة تأخذ رمزًا فريدًا تلقائيًا عند الترحيل.
    qrToken: text("qr_token")
      .notNull()
      .default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("bookings_qr_token_unique").on(t.qrToken),
    // يسرّع عدّ حجوزات المساحة في يوم معيّن داخل معاملة الحجز
    index("bookings_space_date_idx").on(t.spaceId, t.bookingDate),
    index("bookings_user_idx").on(t.userId),
    // Migration 0009: حجز مؤكد واحد لكل مستخدم في نفس المساحة ونفس اليوم (خط الدفاع الأخير
    // بعد الفحص داخل معاملة الحجز). جزئي على confirmed: الإلغاء ثم الحجز من جديد مسموح،
    // والحجوزات القديمة بلا حساب (user_id = NULL) لا تتعارض لأن NULL لا يساوي NULL.
    uniqueIndex("bookings_user_space_date_confirmed_unique")
      .on(t.userId, t.spaceId, t.bookingDate)
      .where(sql`${t.status} = 'confirmed'`),
    check("bookings_status_valid", sql`${t.status} in ('confirmed', 'cancelled')`),
    check("bookings_notes_length", sql`char_length(${t.notes}) <= 500`),
    check("bookings_phone_format", sql`${t.customerPhone} ~ '^09[1-5][0-9]{7}$'`),
    check("bookings_start_time_format", sql`${t.startTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
  ]
);

/**
 * Migration 0006 — الاشتراكات الشهرية.
 * pending عند الطلب ← active حين يفعّله الاستقبال بعد الدفع (تُحدَّد فترة الاشتراك من يوم التفعيل)
 * ← cancelled. QR الاشتراك لا يُقبل في الاستقبال إلا إن كان active واليوم ضمن [start_date, end_date].
 * qr_token بنفس توليد وتفرّد رمز الحجوزات.
 */
export const SUBSCRIPTION_STATUS = ["pending", "active", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUS)[number];

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // SET NULL: حذف الحساب لا يمسح سجل الحضور، لكن الرمز يصبح مرفوضًا (لا مشترك)
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "restrict" }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    status: text("status", { enum: SUBSCRIPTION_STATUS }).notNull().default("pending"),
    price: numeric("price", { precision: 10, scale: 2, mode: "number" }).notNull(),
    startDate: date("start_date", { mode: "string" }),
    endDate: date("end_date", { mode: "string" }),
    qrToken: text("qr_token")
      .notNull()
      .default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    activatedBy: text("activated_by"),
    activatedById: text("activated_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("subscriptions_qr_token_unique").on(t.qrToken),
    index("subscriptions_user_idx").on(t.userId),
    check("subscriptions_status_valid", sql`${t.status} in ('pending', 'active', 'cancelled')`),
    check("subscriptions_phone_format", sql`${t.customerPhone} ~ '^09[1-5][0-9]{7}$'`),
    // الاشتراك المفعّل له فترة دائمًا
    check(
      "subscriptions_active_has_period",
      sql`${t.status} <> 'active' or (${t.startDate} is not null and ${t.endDate} >= ${t.startDate})`
    ),
  ]
);

/**
 * Migration 0008 — الدفع الإلكتروني عبر بوابة «دفع» (Dafa).
 * كل محاولة دفع لاشتراك صف هنا، و dafa_id معرّف المعاملة عند البوابة (فريد).
 * status: pending حتى يؤكد GET /payments/{id} عند البوابة استلام المبلغ ← paid.
 * لا نعتمد على رد الـwebhook أو رابط العودة؛ كلاهما يطلب التحقق من البوابة فقط.
 * is_test: معاملة بمفتاح dafa_test_ (لا تنقل مالًا) — تظهر للموظفين حتى لا تُحسب دخلًا.
 */
export const PAYMENT_STATUS = ["pending", "paid"] as const;

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "restrict" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    dafaId: text("dafa_id").notNull(),
    provider: text("provider", { enum: PAYMENT_PROVIDERS }).notNull(),
    // المبلغ المطلوب منّا (سعر الاشتراك)؛ يُقارن بمبلغ البوابة قبل التفعيل
    amount: numeric("amount", { precision: 10, scale: 3, mode: "number" }).notNull(),
    status: text("status", { enum: PAYMENT_STATUS }).notNull().default("pending"),
    isTest: boolean("is_test").notNull(),
    paymentPageUrl: text("payment_page_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (t) => [
    unique("payments_dafa_id_unique").on(t.dafaId),
    index("payments_subscription_idx").on(t.subscriptionId),
    check("payments_status_valid", sql`${t.status} in ('pending', 'paid')`),
    check("payments_amount_positive", sql`${t.amount} > 0`),
    check("payments_paid_has_time", sql`${t.status} <> 'paid' or ${t.paidAt} is not null`),
  ]
);

/**
 * Migration 0002 — تسجيل الحضور (FR-22)
 * booking_id فريد (UNIQUE): قاعدة البيانات نفسها ترفض الحضور الثاني لنفس الحجز،
 * حتى لو ضغط موظفان في نفس اللحظة أو تجاوز أحدهم الواجهة.
 * checked_in_by: اسم الموظف كما يظهر في التقارير (نص، يبقى حتى لو حُذف حسابه).
 * checked_in_by_id (Migration 0003): مرجع لحساب الموظف في جدول user؛ nullable لأن
 * سجلات ما قبل Better Auth سُجّلت برموز الدخول المؤقتة.
 */
export const checkIns = pgTable(
  "check_ins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Migration 0006: الحضور إما لحجز (مرة واحدة) أو لاشتراك (مرة في اليوم) — واحد منهما بالضبط
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "restrict" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, { onDelete: "restrict" }),
    // يوم الحضور بتوقيت ليبيا: أساس قيد «حضور واحد في اليوم» للمشترك الشهري
    checkInDate: date("check_in_date", { mode: "string" })
      .notNull()
      .default(sql`(now() at time zone 'Africa/Tripoli')::date`),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true }).notNull().defaultNow(),
    checkedInBy: text("checked_in_by").notNull(),
    checkedInById: text("checked_in_by_id").references(() => user.id, { onDelete: "set null" }),
    // طريقة التسجيل: مسح QR أو بحث يدوي (للتقارير)
    method: text("method", { enum: ["qr", "manual"] }).notNull().default("manual"),
  },
  (t) => [
    unique("check_ins_booking_id_unique").on(t.bookingId),
    unique("check_ins_subscription_day_unique").on(t.subscriptionId, t.checkInDate),
    check("check_ins_one_target", sql`num_nonnulls(${t.bookingId}, ${t.subscriptionId}) = 1`),
    check("check_ins_method_valid", sql`${t.method} in ('qr', 'manual')`),
  ]
);

export type Space = typeof spaces.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type CheckIn = typeof checkIns.$inferSelect;
export type User = typeof user.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type Payment = typeof payments.$inferSelect;
