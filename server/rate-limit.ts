/**
 * تحديد معدل الطلبات لمسارات الـAPI الحساسة، مخزَّن في PostgreSQL (جدول api_rate_limits).
 *
 * لماذا القاعدة لا الذاكرة؟ على Vercel تعمل نسخ serverless كثيرة، لكل منها ذاكرتها؛ عدّاد في الذاكرة
 * يُصفَّر مع كل نسخة جديدة فيصبح الحد شكليًا. صف واحد لكل مفتاح في القاعدة يتشاركه الجميع.
 *
 * الخوارزمية: نافذة ثابتة. عبارة INSERT … ON CONFLICT DO UPDATE واحدة تزيد العدّاد أو تبدأ نافذة
 * جديدة وتعيد العدد بعد الزيادة؛ PostgreSQL يقفل الصف أثناءها، فالطلبات المتزامنة من نسخ مختلفة
 * لا تقرأ العدد نفسه (ذرية بلا معاملة صريحة).
 *
 * مسارات /api/auth/* لا تمر من هنا: Better Auth يحدّها بجدوله rate_limit (server/better-auth.ts).
 */
import { sql } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { db } from "@/db";
import type { Viewer } from "./auth";
import { HttpError } from "./errors";

/** window بالثواني، max أقصى عدد طلبات في النافذة */
export type RateRule = { window: number; max: number };

/**
 * الحدود لكل مسار. سخية للاستخدام الطبيعي، ضيقة على الإساءة:
 * - booking: حجز لكل مستخدم (20 في 10 دقائق) — مع قيد «حجز واحد لكل مساحة ويوم» يمنع ملء المساحات.
 * - subscription: طلبات الاشتراك.
 * - paymentStart: كل محاولة ترسل OTP (رسالة SMS) من البوابة — كلفة وإزعاج للعميل.
 * - paymentOtp: تخمين رمز التحقق.
 * - paymentCheck: كل طلب يسأل البوابة عن حتى 5 معاملات.
 * - webhook: غير موقّع ويسأل البوابة عن المعاملة؛ لكل IP.
 */
export const API_RATE_LIMITS = {
  booking: { window: 600, max: 20 },
  subscription: { window: 3600, max: 10 },
  paymentStart: { window: 600, max: 5 },
  paymentOtp: { window: 600, max: 5 },
  paymentCheck: { window: 600, max: 30 },
  webhook: { window: 60, max: 60 },
} as const satisfies Record<string, RateRule>;

export type RateLimitName = keyof typeof API_RATE_LIMITS;

/** أطول نافذة بهامش واسع: الصفوف الأقدم منها لا تؤثر في أي قرار فتُحذف */
const PRUNE_AFTER = "1 day";
const PRUNE_PROBABILITY = 0.01;

/**
 * عنوان العميل لمفاتيح الطلبات غير المسجّلة. على Vercel الترويسة x-forwarded-for يضعها Vercel نفسه
 * (لا يمرّر قيمة العميل)، فهي موثوقة هناك. خارج Vercel يمكن تزويرها: لا نعتمد عليها إلا للمسارات
 * غير المسجّلة (الـwebhook)، والمسارات المسجّلة تُحدّ بمعرّف المستخدم.
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || headers.get("x-real-ip")?.trim();
  return ip ? ip.slice(0, 64) : "unknown";
}

export const rateLimitKey = (name: RateLimitName, subject: string) => `${name}:${subject}`;

export type RateLimitResult = { allowed: boolean; count: number; retryAfter: number };

/** يستهلك طلبًا واحدًا من حصة المفتاح ويعيد القرار. ذري عبر كل النسخ. */
export async function consumeRateLimit(key: string, rule: RateRule): Promise<RateLimitResult> {
  const window = sql`make_interval(secs => ${rule.window}::int)`;
  const { rows } = await db.execute<{ count: number; retry_after: number }>(sql`
    insert into api_rate_limits as r (key, count, window_start)
    values (${key}, 1, now())
    on conflict (key) do update set
      count = case when r.window_start <= now() - ${window} then 1 else r.count + 1 end,
      window_start = case when r.window_start <= now() - ${window} then now() else r.window_start end
    returning
      r.count as count,
      greatest(1, ceil(extract(epoch from (r.window_start + ${window} - now()))))::int as retry_after
  `);
  const [row] = rows;

  if (Math.random() < PRUNE_PROBABILITY) {
    await db
      .execute(sql`delete from api_rate_limits where window_start < now() - ${PRUNE_AFTER}::interval`)
      .catch((err) => console.error("[rate-limit] prune failed", err));
  }

  const count = Number(row.count);
  return { allowed: count <= rule.max, count, retryAfter: Number(row.retry_after) };
}

/**
 * Middleware لمسار Hono. by: "user" يحدّ بحساب المستخدم (يجب أن يأتي بعد requireRole)،
 * و"ip" للمسارات غير المسجّلة. تجاوز الحد ⇒ 429 RATE_LIMITED مع Retry-After.
 */
export const rateLimit = (name: RateLimitName, by: "user" | "ip" = "user") =>
  createMiddleware<{ Variables: { viewer: Viewer } }>(async (c, next) => {
    let subject: string;
    if (by === "user") {
      const viewer = c.get("viewer") as Viewer | undefined;
      if (!viewer) throw new Error(`rateLimit("${name}") by user must run after requireRole()`);
      subject = `user:${viewer.id}`;
    } else {
      subject = `ip:${clientIp(c.req.raw.headers)}`;
    }
    const result = await consumeRateLimit(rateLimitKey(name, subject), API_RATE_LIMITS[name]);
    if (!result.allowed) {
      throw new HttpError(429, "RATE_LIMITED", "طلبات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مجددًا", {
        retryAfter: result.retryAfter,
      });
    }
    await next();
  });
