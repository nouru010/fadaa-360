import { z } from "zod";
import { todayInLibya } from "@/lib/dates";
import { CLOSING_HOUR, OPENING_HOUR, TIME_SLOTS, nowInLibyaHHMM } from "@/lib/hours";
import { PAYMENT_PROVIDERS, providerInfo } from "@/lib/payments";

export { todayInLibya };

function isRealCalendarDate(value: string) {
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const MAX_DAYS_AHEAD = 90;

/** رسالة "مطلوب" عند غياب الحقل، ورسالة "غير صالح" عند وجوده بقيمة خاطئة */
const msg = (required: string, invalid: string) => ({
  error: (iss: { input: unknown }) => (iss.input === undefined || iss.input === null ? required : invalid),
});

/** صيغة YYYY-MM-DD لتاريخ موجود فعلًا في التقويم (يُعيد أول خطأ فقط) */
const calendarDate = (required: string) =>
  z.string(msg(required, "التاريخ يجب أن يكون نصًا")).superRefine((v, ctx) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "صيغة التاريخ يجب أن تكون YYYY-MM-DD" });
    } else if (!isRealCalendarDate(v)) {
      ctx.addIssue({ code: "custom", message: "هذا التاريخ غير موجود في التقويم" });
    }
  });

/**
 * هاتف ليبي محمول (091–095). يقبل 0912345678 أو +218912345678 أو 00218 912 345 678
 * ويُخزَّن دائمًا بصيغة واحدة 09XXXXXXXX حتى يعمل البحث بأي صيغة يكتبها الموظف.
 */
const LIBYAN_MOBILE = /^(?:\+218|00218|218|0)?(9[1-5]\d{7})$/;
export function normalizeLibyanPhone(raw: string): string | null {
  const m = raw.replace(/[\s\-().]/g, "").match(LIBYAN_MOBILE);
  return m ? `0${m[1]}` : null;
}

const customerNameField = z
  .string(msg("الاسم مطلوب", "الاسم يجب أن يكون نصًا"))
  .trim()
  .min(2, { error: "الاسم يجب أن يكون حرفين على الأقل" })
  .max(100, { error: "الاسم طويل جدًا" });

/** Migration 0002: هاتف اختياري؛ النص الفارغ يُعامل كأنه غير موجود */
const customerPhoneField = z
  .string({ error: "رقم الهاتف يجب أن يكون نصًا" })
  .optional()
  .transform((v, ctx) => {
    if (!v?.trim()) return undefined;
    const phone = normalizeLibyanPhone(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "رقم الهاتف غير صالح، مثال: 0912345678" });
      return z.NEVER;
    }
    return phone;
  });

export const createBookingSchema = z.object({
  // Migration 0006: اختياري — الحجز من خلال باقة يومية (/book?plan=)
  planId: z.uuid({ error: "الباقة غير صالحة" }).optional(),
  spaceId: z.uuid(msg("معرّف المساحة مطلوب", "معرّف المساحة غير صالح")),
  customerName: customerNameField,
  // البريد يُؤخذ من حساب Better Auth على الخادم؛ أي قيمة مرسلة هنا تُتجاهل
  // Migration 0002: اختياري؛ النص الفارغ يُعامل كأنه غير موجود
  customerPhone: customerPhoneField,
  // فحوص التاريخ بالتسلسل: أول خطأ فقط يُعاد، حتى لا يرى المستخدم رسائل متناقضة
  bookingDate: calendarDate("تاريخ الحجز مطلوب").superRefine((v, ctx) => {
    if (!isRealCalendarDate(v)) return; // الخطأ أُضيف أعلاه
    const today = todayInLibya();
    if (v < today) return ctx.addIssue({ code: "custom", message: "لا يمكن الحجز في تاريخ مضى" });
    const max = new Date(`${today}T00:00:00Z`);
    max.setUTCDate(max.getUTCDate() + MAX_DAYS_AHEAD);
    if (v > max.toISOString().slice(0, 10)) {
      ctx.addIssue({ code: "custom", message: `لا يمكن الحجز لأكثر من ${MAX_DAYS_AHEAD} يومًا مقدمًا` });
    }
  }),
  // Migration 0004: وقت البدء — إحدى فترات ساعات العمل
  startTime: z
    .string(msg("وقت الحجز مطلوب", "وقت الحجز يجب أن يكون نصًا"))
    .refine((v) => TIME_SLOTS.includes(v), {
      error: `اختر وقتًا بين ${String(OPENING_HOUR).padStart(2, "0")}:00 و${CLOSING_HOUR}:00`,
    }),
  // اختياري (Migration 0001): النص الفارغ يُعامل كأنه غير موجود
  notes: z
    .string({ error: "الملاحظات يجب أن تكون نصًا" })
    .trim()
    .max(500, { error: "الملاحظات يجب ألا تتجاوز 500 حرف" })
    .optional()
    .transform((s) => (s ? s : undefined)),
}).superRefine((v, ctx) => {
  // حجز اليوم: لا يُقبل وقت مضى بتوقيت ليبيا
  if (v.bookingDate === todayInLibya() && v.startTime <= nowInLibyaHHMM()) {
    ctx.addIssue({ code: "custom", path: ["startTime"], message: "هذا الوقت مضى اليوم، اختر وقتًا لاحقًا" });
  }
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const createCheckInSchema = z.object({
  bookingId: z.uuid(msg("معرّف الحجز مطلوب", "معرّف الحجز غير صالح")),
  // qr = مسح بالكاميرا، manual = بحث يدوي ثم ضغطة زر
  method: z.enum(["qr", "manual"], { error: "طريقة التسجيل غير صالحة" }).default("manual"),
});

/** مسح QR أو إدخال الرمز في الاستقبال: النص كما قُرئ، والخادم يتحقق منه (صيغة ثم قاعدة البيانات) */
export const scanCheckInSchema = z.object({
  code: z
    .string(msg("الرمز مطلوب", "الرمز غير صالح"))
    .trim()
    .min(1, "الرمز مطلوب")
    .max(200, "الرمز غير صالح أو غير مشترك"),
  method: z.enum(["qr", "manual"], { error: "طريقة التسجيل غير صالحة" }).default("qr"),
});

const SPACE_TYPES = ["desk", "seat", "meeting_room"] as const;

export const createSpaceSchema = z.object({
  name: z
    .string(msg("اسم المساحة مطلوب", "اسم المساحة يجب أن يكون نصًا"))
    .trim()
    .min(2, { error: "اسم المساحة حرفان على الأقل" })
    .max(100, { error: "اسم المساحة طويل جدًا" }),
  type: z.enum(SPACE_TYPES, { error: "نوع المساحة غير صالح" }),
  capacity: z
    .number(msg("السعة مطلوبة", "السعة يجب أن تكون رقمًا"))
    .int({ error: "السعة عدد صحيح" })
    .min(1, { error: "السعة 1 على الأقل" })
    .max(500, { error: "السعة كبيرة جدًا" }),
  isActive: z.boolean({ error: "قيمة التفعيل غير صالحة" }).optional(),
});

export const updateSpaceSchema = createSpaceSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: "لا توجد حقول للتعديل" });

export const updateUserRoleSchema = z.object({
  role: z.enum(["member", "reception", "admin"], { error: "الدور غير صالح" }),
});

/** ?date= اختياري؛ الافتراضي اليوم بتوقيت ليبيا. التواريخ الماضية مسموحة للتقارير */
export const attendanceQuerySchema = z.object({
  date: calendarDate("التاريخ مطلوب").optional(),
});

// ---------- Migration 0006: الباقات والاشتراكات ----------

/** طلب اشتراك شهري: يُنشأ «بانتظار التفعيل» حتى يدفع المشترك في الاستقبال */
export const createSubscriptionSchema = z.object({
  planId: z.uuid(msg("الباقة مطلوبة", "الباقة غير صالحة")),
  customerName: customerNameField,
  customerPhone: customerPhoneField,
});

export const createPlanSchema = z.object({
  name: z
    .string(msg("اسم الباقة مطلوب", "اسم الباقة يجب أن يكون نصًا"))
    .trim()
    .min(2, { error: "اسم الباقة حرفان على الأقل" })
    .max(60, { error: "اسم الباقة طويل جدًا" }),
  description: z
    .string({ error: "الوصف يجب أن يكون نصًا" })
    .trim()
    .max(200, { error: "الوصف يجب ألا يتجاوز 200 حرف" })
    .nullish()
    .transform((s) => (s ? s : null)),
  price: z
    .number(msg("السعر مطلوب", "السعر يجب أن يكون رقمًا"))
    .min(0, { error: "السعر لا يكون سالبًا" })
    .max(100000, { error: "السعر كبير جدًا" })
    .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, { error: "السعر بخانتين عشريتين على الأكثر" }),
  billing: z.enum(["per_day", "monthly"], { error: "نوع الباقة غير صالح" }),
  spaceType: z.enum(SPACE_TYPES, { error: "نوع المساحة غير صالح" }).nullish().transform((v) => v ?? null),
  features: z
    .array(z.string({ error: "الميزة يجب أن تكون نصًا" }).trim().min(1).max(80, { error: "الميزة طويلة جدًا (80 حرفًا)" }), {
      error: "المزايا يجب أن تكون قائمة",
    })
    .max(8, { error: "ثماني مزايا على الأكثر" })
    .default([]),
  sortOrder: z.number({ error: "الترتيب يجب أن يكون رقمًا" }).int({ error: "الترتيب عدد صحيح" }).min(0).max(1000).default(0),
  highlighted: z.boolean({ error: "قيمة التمييز غير صالحة" }).default(false),
  isActive: z.boolean({ error: "قيمة التفعيل غير صالحة" }).default(true),
});

/** PATCH: التفعيل/التعطيل فقط. التعديل الكامل عبر PUT بنفس createPlanSchema
 * (partial() في Zod 4 يطبّق القيم الافتراضية على الحقول الغائبة فيمسحها) */
export const togglePlanSchema = z.object({ isActive: z.boolean({ error: "قيمة التفعيل غير صالحة" }) });

export const subscriptionsQuerySchema = z.object({
  status: z.enum(["pending", "active", "cancelled", "all"]).default("pending"),
});

// ---------- Migration 0008: الدفع الإلكتروني عبر «دفع» (Dafa) ----------

/**
 * بدء الدفع لاشتراك. user_identifier حسب الطريقة (lib/payments.ts):
 * هاتف ليبي يُرسل بصيغة 9XXXXXXXX كما في توثيق البوابة، ورقم بطاقة أرقامًا فقط،
 * ولا شيء للبطاقات المصرفية. سنة الميلاد لسداد فقط.
 */
export const initiatePaymentSchema = z
  .object({
    provider: z.enum(PAYMENT_PROVIDERS, { error: "اختر طريقة الدفع" }),
    userIdentifier: z.string({ error: "القيمة يجب أن تكون نصًا" }).trim().max(40).optional(),
    birthyear: z.coerce.number({ error: "سنة الميلاد غير صالحة" }).int({ error: "سنة الميلاد غير صالحة" }).optional(),
  })
  .transform((v, ctx) => {
    const info = providerInfo[v.provider];
    let userIdentifier: string | undefined;
    if (info.identifier === "phone") {
      const phone = v.userIdentifier ? normalizeLibyanPhone(v.userIdentifier) : null;
      if (!phone) {
        ctx.addIssue({ code: "custom", path: ["userIdentifier"], message: "أدخل رقم هاتف صحيحًا، مثال: 0912345678" });
        return z.NEVER;
      }
      userIdentifier = phone.slice(1);
    } else if (info.identifier === "card") {
      const card = v.userIdentifier?.replace(/[\s-]/g, "") ?? "";
      if (!/^\d{6,20}$/.test(card)) {
        ctx.addIssue({ code: "custom", path: ["userIdentifier"], message: "أدخل رقم البطاقة أرقامًا فقط" });
        return z.NEVER;
      }
      userIdentifier = card;
    }
    let birthyear: number | undefined;
    if (info.needsBirthyear) {
      const maxYear = Number(todayInLibya().slice(0, 4)) - 10;
      if (!v.birthyear || v.birthyear < 1900 || v.birthyear > maxYear) {
        ctx.addIssue({ code: "custom", path: ["birthyear"], message: "أدخل سنة الميلاد بأربعة أرقام، مثال: 1995" });
        return z.NEVER;
      }
      birthyear = v.birthyear;
    }
    return { provider: v.provider, userIdentifier, birthyear };
  });

export const confirmPaymentSchema = z.object({
  otp: z
    .string(msg("رمز التحقق مطلوب", "رمز التحقق يجب أن يكون نصًا"))
    .trim()
    .regex(/^\d{4,8}$/, { error: "رمز التحقق أرقام فقط (4 إلى 8 أرقام)" }),
});

/** إشعار البوابة: مجرد تنبيه بوجود تحديث، لا يُعتمد عليه في الحالة (غير موقّع) */
export const dafaWebhookSchema = z.object({
  transaction_id: z.string().min(1).max(100),
  is_confirmed: z.boolean().optional(),
});
