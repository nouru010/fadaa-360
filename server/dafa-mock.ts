/**
 * محاكي بوابة «دفع» للتطوير والعرض فقط (DAFA_MOCK=true).
 *
 * يرد بنفس أشكال ردود البوابة الحقيقية حتى تعمل الواجهة ودورة التفعيل كاملة بدون مفتاح:
 * - OTP ‏111111 ينجح، ‏222222 يُرفض بـ PAYER_INSUFFICIENT_FUNDS، وغيرهما «رمز غير صحيح».
 * - moamalat يعيد payment_page_url لصفحة محاكاة داخل الموقع (/payments/mock-card).
 * - المعاملات في ذاكرة العملية فقط (تضيع بإعادة التشغيل)، وكلها is_test: true.
 *
 * أمان: dafaConfig() يرفض هذا الوضع على إنتاج Vercel، وإلا لأمكن تفعيل اشتراك بلا دفع.
 */
import type { DafaPayment } from "./dafa";

type MockTx = DafaPayment & { provider: string; needsOtp: boolean };

// على globalThis حتى تبقى المعاملات بعد إعادة تحميل الوحدات في وضع التطوير
const store: Map<string, MockTx> = ((globalThis as { __dafaMock?: Map<string, MockTx> }).__dafaMock ??= new Map());

export class MockHttpError {
  constructor(
    public status: number,
    public body: unknown
  ) {}
}

const decline = (code: string, message: string) => new MockHttpError(400, { status: 400, type: "BadRequest", message, data: { code } });

function appBase() {
  return (process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000").replace(/\/+$/, "");
}

function publicView(tx: MockTx): DafaPayment {
  const { provider: _p, needsOtp: _n, ...rest } = tx;
  return rest;
}

export function mockRequest(method: "GET" | "POST", path: string, body?: Record<string, unknown>): DafaPayment {
  if (method === "POST" && path === "/payments/initiate") {
    const provider = String(body?.provider ?? "");
    const amount = Number(body?.amount);
    if (!provider || !Number.isFinite(amount) || amount <= 0) throw decline("VALIDATION_ERROR", "بيانات الدفع غير صالحة");
    if (provider !== "moamalat" && !body?.user_identifier) throw decline("VALIDATION_ERROR", "user_identifier مطلوب");
    if (provider === "sadad" && !body?.birthyear) throw decline("VALIDATION_ERROR", "birthyear مطلوب لسداد");

    const id = crypto.randomUUID();
    const isCard = provider === "moamalat";
    const returnUrl = typeof body?.return_url === "string" ? body.return_url : undefined;
    const tx: MockTx = {
      id,
      provider,
      needsOtp: !isCard,
      amount: Math.round(amount * 1000) / 1000,
      amount_str: amount.toFixed(3),
      is_paid: false,
      payment_page_url: isCard
        ? `${appBase()}/payments/mock-card?id=${id}${returnUrl ? `&return=${encodeURIComponent(returnUrl)}` : ""}`
        : null,
      callback_url: typeof body?.callback_url === "string" ? body.callback_url : null,
      return_url: returnUrl,
      created_at: new Date().toISOString(),
      payment_method_details: { id: provider, name: { ar: provider, en: provider } },
      gateway: { id: "mock", name: "Dafa mock" },
      workspace: { id: "mock", name: "محاكاة", is_test: true },
    };
    store.set(id, tx);
    return publicView(tx);
  }

  const confirm = path.match(/^\/payments\/([^/]+)\/confirm$/);
  if (method === "POST" && confirm) {
    const tx = store.get(decodeURIComponent(confirm[1]));
    if (!tx) throw new MockHttpError(404, { status: 404, type: "NotFound", message: "المعاملة غير موجودة" });
    if (tx.is_paid) throw decline("ALREADY_PAID", "المعاملة مدفوعة مسبقًا");
    return payWithOtp(tx, String(body?.otp ?? ""));
  }

  const get = path.match(/^\/payments\/([^/]+)$/);
  if (method === "GET" && get) {
    const tx = store.get(decodeURIComponent(get[1]));
    if (!tx) throw new MockHttpError(404, { status: 404, type: "NotFound", message: "المعاملة غير موجودة" });
    return publicView(tx);
  }

  throw new MockHttpError(404, { status: 404, type: "NotFound", message: `mock: ${method} ${path}` });
}

function payWithOtp(tx: MockTx, otp: string): DafaPayment {
  if (otp === "222222") throw decline("PAYER_INSUFFICIENT_FUNDS", "الرصيد غير كافٍ");
  if (otp !== "111111") throw decline("INVALID_OTP", "رمز التحقق غير صحيح");
  tx.is_paid = true;
  return publicView(tx);
}

/** صفحة البطاقات المحاكاة: الدفع برمز OTP كما في صفحة البوابة الحقيقية */
export function mockPayCard(id: string, otp: string): DafaPayment {
  const tx = store.get(id);
  if (!tx || tx.provider !== "moamalat") throw new MockHttpError(404, { status: 404, type: "NotFound", message: "المعاملة غير موجودة" });
  if (tx.is_paid) return publicView(tx);
  return payWithOtp(tx, otp);
}

/** لعرض صفحة البطاقات المحاكاة: المبلغ والحالة فقط */
export function mockPeek(id: string): { amount: number; isPaid: boolean } | null {
  const tx = store.get(id);
  return tx && tx.provider === "moamalat" ? { amount: tx.amount, isPaid: tx.is_paid } : null;
}
