/** أدوات بحث وعرض مشتركة بين شاشات الاستقبال */

const TZ = "Africa/Tripoli";

/** توحيد النص العربي للبحث: الأرقام الهندية، الهمزات، التاء المربوطة، التشكيل والتطويل */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/** أرقام الهاتف دون مفتاح الدولة أو الصفر الأول: "+218 91…" و"091…" يتطابقان */
function phoneCore(s: string): string {
  return normalizeText(s).replace(/\D/g, "").replace(/^(00218|218)/, "").replace(/^0/, "");
}

/** بحث بالاسم أو رمز الحجز (بداية الرمز، مع # أو بدونها) أو جزء من رقم الهاتف */
export function matchesBooking(
  r: { customerName: string; code: string; customerPhone: string | null },
  query: string
): boolean {
  const q = normalizeText(query).replace(/^#/, "");
  if (!q) return true;
  if (normalizeText(r.customerName).includes(q)) return true;
  if (r.code.toLowerCase().startsWith(q.replace(/\s/g, ""))) return true;
  const digits = phoneCore(q);
  return digits.length >= 3 && !!r.customerPhone && phoneCore(r.customerPhone).includes(digits);
}

/** 0912345678 → 091 234 5678 */
export const formatPhone = (p: string) => p.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1 $2 $3");

const timeFmt = new Intl.DateTimeFormat("ar-LY", { hour: "numeric", minute: "2-digit", timeZone: TZ });
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));

const longDateFmt = new Intl.DateTimeFormat("ar-LY", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
export const formatLongDate = (isoDate: string) => longDateFmt.format(new Date(`${isoDate}T00:00:00Z`));

/** إزاحة تاريخ YYYY-MM-DD بعدد أيام (حساب بـUTC لتجنب مشاكل التوقيت الصيفي) */
export function shiftDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
