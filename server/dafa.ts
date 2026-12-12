/**
 * عميل بوابة الدفع «دفع» (Dafa): نقطة الاتصال الوحيدة بـ API البوابة.
 *
 * - المفتاح من متغير البيئة DAFA_API_KEY فقط، ويُرسل في الترويسة X-API-Key.
 *   بادئته تحدد البيئة: dafa_test_ معاملات تجريبية لا تنقل مالًا، dafa_live_ حقيقية.
 * - DAFA_API_BASE_URL اختياري (الافتراضي https://dev.dafa.ly/api/v1 كما في التوثيق).
 * - ثلاث عمليات: initiate (بدء الدفع)، confirm (تأكيد OTP)، getPayment (الحالة — مصدر الحقيقة).
 * - DAFA_MOCK=true: محاكي داخلي بدل البوابة (server/dafa-mock.ts) للتطوير المحلي بدون مفتاح؛
 *   مرفوض على أي نشر Vercel (إنتاج ومعاينة) وفي أي بناء إنتاج — isMockAllowed().
 * - كل رد غير ناجح يصبح DafaError يحمل رمز البوابة (data.code) لتحوّله الطبقة الأعلى لرسالة عربية.
 *
 * هذا الملف للخادم فقط: لا يُستورد في مكوّنات الواجهة حتى لا يتسرّب المفتاح.
 */
import type { PaymentProvider } from "@/lib/payments";
import { MockHttpError, mockRequest } from "./dafa-mock";

const DEFAULT_BASE_URL = "https://dev.dafa.ly/api/v1";
// أقل من مهلة الـwebhook عند البوابة (15 ثانية) حتى نرد عليها في الوقت
const REQUEST_TIMEOUT_MS = 10_000;

export type DafaEnvironment = "test" | "live";

type DafaConfig = { apiKey: string; baseUrl: string; environment: DafaEnvironment; mock: boolean };

/**
 * الإعداد الحالي، أو null إن لم يُضبط المفتاح أو كان بصيغة غير معروفة.
 * أمان: مفتاح تجريبي في نشر الإنتاج (VERCEL_ENV=production) يُعطّل الدفع،
 * وإلا لاستطاع أي شخص تفعيل اشتراك حقيقي بالـOTP التجريبي 111111 دون دفع.
 */
/**
 * المحاكي مسموح في التطوير المحلي فقط: `next dev` (NODE_ENV=development) وخارج Vercel.
 * أي نشر على Vercel (إنتاج أو معاينة — المعاينة قد تتصل بقاعدة حقيقية) وأي بناء إنتاج (`next build`
 * يثبّت NODE_ENV=production في الكود المبني، فيُحذف مسار المحاكي كليًا) يرفضه، وإلا لأمكن تفعيل
 * اشتراك بلا دفع عبر مسار /api/payments/mock/:id/pay غير المسجّل.
 */
export function isMockAllowed(): boolean {
  return process.env.NODE_ENV === "development" && !process.env.VERCEL && !process.env.VERCEL_ENV;
}

/** نشر الإنتاج على Vercel: لا معاملات تجريبية فيه أبدًا (مفتاح dafa_test_ أو المحاكي) */
export const isProductionDeployment = () => process.env.VERCEL_ENV === "production";

export function dafaConfig(): DafaConfig | null {
  if (process.env.DAFA_MOCK?.trim() === "true") {
    if (!isMockAllowed()) {
      console.error("[dafa] DAFA_MOCK=true is only allowed in local development (next dev); online payment is disabled");
      return null;
    }
    return { apiKey: "", baseUrl: "mock", environment: "test", mock: true };
  }
  const apiKey = process.env.DAFA_API_KEY?.trim();
  if (!apiKey) return null;
  const environment: DafaEnvironment | null = apiKey.startsWith("dafa_live_")
    ? "live"
    : apiKey.startsWith("dafa_test_")
      ? "test"
      : null;
  if (!environment) {
    console.error("[dafa] DAFA_API_KEY must start with dafa_test_ or dafa_live_; online payment is disabled");
    return null;
  }
  if (environment === "test" && isProductionDeployment()) {
    console.error("[dafa] a dafa_test_ key is set in production; online payment is disabled");
    return null;
  }
  const baseUrl = (process.env.DAFA_API_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { apiKey, baseUrl, environment, mock: false };
}

export const isDafaEnabled = () => dafaConfig() !== null;

/** رد البوابة لكل العمليات الثلاث (initiate / confirm / get) */
export type DafaPayment = {
  id: string;
  amount: number;
  amount_str: string;
  is_paid: boolean;
  payment_page_url: string | null;
  callback_url: string | null;
  return_url?: string;
  created_at: string;
  payment_method_details?: { id: string; name: { ar: string; en: string } };
  gateway?: { id: string; name: string };
  workspace: { id: string; name: string; is_test: boolean };
};

/**
 * فشل من البوابة أو في الوصول إليها.
 * status: رمز HTTP من البوابة، أو 0 لانقطاع الشبكة/انتهاء المهلة.
 * code: data.code من البوابة (مثل PAYER_INSUFFICIENT_FUNDS) إن وُجد.
 */
export class DafaError extends Error {
  constructor(
    public status: number,
    public code: string | null,
    message: string,
    public body: unknown = null
  ) {
    super(message);
    this.name = "DafaError";
  }
}

/** يستخرج data.code والرسالة من رد خطأ لا نعرف شكله بالكامل */
function describeError(body: unknown): { code: string | null; message: string | null } {
  if (!body || typeof body !== "object") return { code: null, message: null };
  const b = body as Record<string, unknown>;
  const data = (b.data && typeof b.data === "object" ? b.data : {}) as Record<string, unknown>;
  // الرفض: { data: { code } }؛ أخطاء أخرى (مثل 401): { status, type, message }
  const code = [data.code, b.code, b.type].find((v): v is string => typeof v === "string" && v.length > 0) ?? null;
  const message =
    [b.message, data.message, b.detail, b.error].find((v): v is string => typeof v === "string" && v.length > 0) ?? null;
  return { code, message };
}

async function request<T>(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<T> {
  const config = dafaConfig();
  if (!config) throw new DafaError(0, "NOT_CONFIGURED", "Dafa payments are not configured");
  if (config.mock) {
    try {
      return mockRequest(method, path, body) as T;
    } catch (err) {
      if (!(err instanceof MockHttpError)) throw err;
      const { code, message } = describeError(err.body);
      throw new DafaError(err.status, code, message ?? `mock answered ${err.status}`, err.body);
    }
  }

  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}${path}`, {
      method,
      headers: {
        "X-API-Key": config.apiKey,
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    const timeout = err instanceof DOMException && err.name === "TimeoutError";
    throw new DafaError(0, timeout ? "TIMEOUT" : "NETWORK_ERROR", timeout ? "Dafa did not answer in time" : "Could not reach Dafa");
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const { code, message } = describeError(json);
    throw new DafaError(res.status, code, message ?? `Dafa answered ${res.status}`, json);
  }
  if (!json || typeof json !== "object" || typeof (json as DafaPayment).id !== "string") {
    throw new DafaError(502, "BAD_RESPONSE", "Dafa answered with an unexpected body", json);
  }
  return json as T;
}

export type InitiateInput = {
  provider: PaymentProvider;
  /** بالدينار الليبي */
  amount: number;
  /** هاتف أو رقم بطاقة؛ كل الطرق عدا moamalat */
  userIdentifier?: string;
  /** سداد فقط */
  birthyear?: number;
  callbackUrl?: string;
  /** moamalat فقط: زر «متابعة» في صفحة الدفع */
  returnUrl?: string;
};

/** الخطوة 1: بدء الدفع. moamalat يعيد payment_page_url؛ البقية ترسل OTP للعميل. */
export function initiatePayment(input: InitiateInput) {
  return request<DafaPayment>("POST", "/payments/initiate", {
    provider: input.provider,
    amount: input.amount,
    ...(input.userIdentifier ? { user_identifier: input.userIdentifier } : {}),
    ...(input.birthyear ? { birthyear: input.birthyear } : {}),
    ...(input.callbackUrl ? { callback_url: input.callbackUrl } : {}),
    ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
  });
}

/** الخطوة 2: تأكيد OTP (الطرق التي ترسل OTP فقط) */
export function confirmPayment(dafaId: string, otp: string) {
  return request<DafaPayment>("POST", `/payments/${encodeURIComponent(dafaId)}/confirm`, { otp });
}

/** حالة المعاملة: مصدر الحقيقة الوحيد قبل تفعيل أي اشتراك */
export function getPayment(dafaId: string) {
  return request<DafaPayment>("GET", `/payments/${encodeURIComponent(dafaId)}`);
}

/** المبلغان متساويان حتى ثلاث خانات عشرية (الدينار = 1000 درهم) */
export const sameAmount = (a: number, b: number) => Math.round(a * 1000) === Math.round(b * 1000);
