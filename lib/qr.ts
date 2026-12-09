/**
 * محتوى رمز QR للمشترك: FADAA360:QR:<token>
 * token = qr_token السري المحفوظ مع الحجز في قاعدة البيانات (64 خانة hex). لا يحمل الرمز
 * أي بيانات شخصية ولا معرّف الحجز؛ الاستقبال يرسله كما هو والخادم وحده يقرّر صلاحيته.
 */
const PREFIX = "FADAA360:QR:";
const TOKEN = /^[0-9a-f]{64}$/;

export const bookingQrPayload = (qrToken: string) => `${PREFIX}${qrToken}`;

/** يستخرج الرمز من نص QR (صيغتنا، أو الرمز مجردًا من ماسح USB/لصق). null إن لم يطابق الصيغة */
export function parseQrToken(text: string): string | null {
  const t = text.trim();
  const body = (t.toUpperCase().startsWith(PREFIX) ? t.slice(PREFIX.length) : t).toLowerCase();
  return TOKEN.test(body) ? body : null;
}
