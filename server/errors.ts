/** رموز أخطاء الاتصال بقاعدة البيانات (Node + PostgreSQL) التي تعني «الخدمة غير متاحة» */
const UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN",
  "08000", "08001", "08003", "08006", // connection_exception
  "57P01", "57P02", "57P03", // admin_shutdown / crash_shutdown / cannot_connect_now
  "53300", // too_many_connections
]);

/** يتتبّع سلسلة cause (Drizzle يغلّف خطأ pg) بحثًا عن عطل اتصال */
export function isDbUnavailable(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; current && depth < 5; depth++) {
    const e = current as { code?: string; message?: string; cause?: unknown };
    if (e.code && UNAVAILABLE_CODES.has(e.code)) return true;
    if (e.message && /timeout exceeded when trying to connect|Connection terminated/i.test(e.message)) return true;
    current = e.cause;
  }
  return false;
}

/**
 * خرق قيد فريد بعينه (PostgreSQL 23505)، يتتبّع سلسلة cause لأن Drizzle يغلّف خطأ pg.
 * يُستخدم لتحويل سباق نادر تجاوز الفحص المسبق إلى رد 409 مفهوم بدل 500.
 */
export function isUniqueViolation(err: unknown, constraint: string): boolean {
  let current: unknown = err;
  for (let depth = 0; current && depth < 5; depth++) {
    const e = current as { code?: string; constraint?: string; cause?: unknown };
    if (e.code === "23505" && e.constraint === constraint) return true;
    current = e.cause;
  }
  return false;
}

export class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 429 | 503,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {}
  ) {
    super(message);
  }
}
