import { z } from "zod";
import { todayInLibya } from "@/lib/dates";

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

export const createBookingSchema = z.object({
  spaceId: z.uuid(msg("معرّف المساحة مطلوب", "معرّف المساحة غير صالح")),
  customerName: z
    .string(msg("الاسم مطلوب", "الاسم يجب أن يكون نصًا"))
    .trim()
    .min(2, { error: "الاسم يجب أن يكون حرفين على الأقل" })
    .max(100, { error: "الاسم طويل جدًا" }),
  customerEmail: z.email(msg("البريد الإلكتروني مطلوب", "البريد الإلكتروني غير صالح")).max(254).toLowerCase(),
  // Migration 0002: اختياري؛ النص الفارغ يُعامل كأنه غير موجود
  customerPhone: z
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
    }),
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
  // اختياري (Migration 0001): النص الفارغ يُعامل كأنه غير موجود
  notes: z
    .string({ error: "الملاحظات يجب أن تكون نصًا" })
    .trim()
    .max(500, { error: "الملاحظات يجب ألا تتجاوز 500 حرف" })
    .optional()
    .transform((s) => (s ? s : undefined)),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const createCheckInSchema = z.object({
  bookingId: z.uuid(msg("معرّف الحجز مطلوب", "معرّف الحجز غير صالح")),
});

/** ?date= اختياري؛ الافتراضي اليوم بتوقيت ليبيا. التواريخ الماضية مسموحة للتقارير */
export const attendanceQuerySchema = z.object({
  date: calendarDate("التاريخ مطلوب").optional(),
});
