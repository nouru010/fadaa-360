/**
 * الدفع الإلكتروني للاشتراكات الشهرية عبر «دفع» (Dafa).
 *
 * التدفق:
 *  1. startSubscriptionPayment: يبدأ معاملة عند البوابة بسعر الاشتراك ويحفظها (payments.status = pending).
 *     البطاقات المصرفية تعيد payment_page_url فيُوجَّه العميل إليها؛ البقية ترسل OTP للعميل.
 *  2. confirmOtp: يرسل OTP للبوابة، ثم يسوّي المعاملة.
 *  3. settlePayment: النقطة الوحيدة التي تفعّل اشتراكًا. تسأل البوابة GET /payments/{id}
 *     (مصدر الحقيقة) ولا تفعّل إلا إن كان is_paid = true والمبلغ يطابق سعر الاشتراك.
 *     تُستدعى بعد OTP، ومن الـwebhook، ومن زر «تحقّق من الدفع» بعد صفحة البطاقات.
 *     متكررة بأمان (idempotent): قفل صف الدفع يمنع التفعيل مرتين لو وصل الـwebhook مع التأكيد.
 */
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { payments, subscriptions, SUBSCRIPTION_DAYS } from "@/db/schema";
import { shiftDate } from "@/lib/format";
import type { PaymentOutcome, PaymentProvider, StartedPayment } from "@/lib/payments";
import { confirmPayment, DafaError, dafaConfig, getPayment, initiatePayment, isProductionDeployment, sameAmount } from "./dafa";
import { HttpError } from "./errors";
import { todayInLibya } from "./validation";
import type { Viewer } from "./auth";

/** أسباب الرفض المعروفة من البوابة (data.code) برسائل عربية للعميل */
const DECLINE_MESSAGES: Record<string, string> = {
  PAYER_INSUFFICIENT_FUNDS: "الرصيد غير كافٍ لإتمام الدفع",
};

const unavailable = () =>
  new HttpError(503, "PAYMENT_UNAVAILABLE", "الدفع الإلكتروني غير متاح الآن؛ حاول لاحقًا أو ادفع عند الاستقبال");

/**
 * يحوّل فشل البوابة إلى خطأ API موحّد. التفاصيل الكاملة في السجلات فقط.
 * 401/403 (مفتاح خاطئ)، 5xx، انقطاع الشبكة أو انتهاء المهلة ← 503 حتى لا يرى العميل تفاصيل الإعداد.
 */
function fromDafa(err: unknown, stage: "initiate" | "confirm" | "status"): never {
  if (!(err instanceof DafaError)) throw err;
  console.error(`[dafa] ${stage} failed`, { status: err.status, code: err.code, message: err.message });
  if (err.status === 400 || err.status === 422) {
    const known = err.code ? DECLINE_MESSAGES[err.code] : undefined;
    if (stage === "confirm") {
      throw new HttpError(400, "PAYMENT_DECLINED", known ?? "لم تُقبل عملية الدفع؛ تحقّق من رمز التحقق أو من رصيدك ثم حاول مرة أخرى", {
        providerCode: err.code,
      });
    }
    throw new HttpError(400, "PAYMENT_REJECTED", known ?? "رفضت بوابة الدفع البيانات؛ تحقّق من رقم الهاتف أو البطاقة", {
      providerCode: err.code,
    });
  }
  if (err.status === 404) throw new HttpError(404, "PAYMENT_NOT_FOUND", "معاملة الدفع غير موجودة لدى البوابة");
  throw unavailable();
}

/**
 * عنوان الموقع العام لروابط البوابة (الإشعار وزر «متابعة»).
 * البوابة لا تصل إلى localhost، ورابط العودة يجب أن يكون https، فنرسلهما فقط مع https.
 */
function publicBaseUrl(): string | null {
  const raw = process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, "");
  if (!raw) return null;
  // المحاكي داخل نفس الخادم فيقبل http://localhost
  return raw.startsWith("https://") || dafaConfig()?.mock ? raw : null;
}

/** صفحة الدفع يجب أن تكون https قبل أن نوجّه العميل إليها (والمحاكي: صفحة داخل موقعنا) */
function safePageUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol === "https:") return url;
    const base = process.env.BETTER_AUTH_URL?.trim();
    return dafaConfig()?.mock && base && u.origin === new URL(base).origin ? url : null;
  } catch {
    return null;
  }
}

async function ownPendingSubscription(viewer: Viewer, subscriptionId: string) {
  const [sub] = await db
    .select({ id: subscriptions.id, status: subscriptions.status, price: subscriptions.price, userId: subscriptions.userId })
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId));
  // اشتراك شخص آخر = غير موجود (لا نكشف وجوده)
  if (!sub || sub.userId !== viewer.id) throw new HttpError(404, "SUBSCRIPTION_NOT_FOUND", "الاشتراك غير موجود");
  return sub;
}

// ---------- 1. بدء الدفع ----------
export async function startSubscriptionPayment(
  viewer: Viewer,
  subscriptionId: string,
  input: { provider: PaymentProvider; userIdentifier?: string; birthyear?: number }
): Promise<StartedPayment> {
  const config = dafaConfig();
  if (!config) throw unavailable();

  const sub = await ownPendingSubscription(viewer, subscriptionId);
  if (sub.status !== "pending") {
    throw new HttpError(409, "NOT_PENDING", sub.status === "active" ? "الاشتراك مفعّل ومدفوع مسبقًا" : "الاشتراك ملغى ولا يمكن دفعه");
  }

  const base = publicBaseUrl();
  const remote = await initiatePayment({
    provider: input.provider,
    amount: sub.price,
    userIdentifier: input.userIdentifier,
    birthyear: input.birthyear,
    callbackUrl: base ? `${base}/api/payments/dafa/webhook` : undefined,
    returnUrl: base && input.provider === "moamalat" ? `${base}/payments/return?subscription=${sub.id}` : undefined,
  }).catch((err) => fromDafa(err, "initiate"));

  if (!sameAmount(remote.amount, sub.price)) {
    console.error("[dafa] initiate returned a different amount", { dafaId: remote.id, expected: sub.price, got: remote.amount });
    throw unavailable();
  }
  const paymentPageUrl = safePageUrl(remote.payment_page_url);
  if (input.provider === "moamalat" && !paymentPageUrl) {
    console.error("[dafa] moamalat initiate returned no usable payment_page_url", { dafaId: remote.id });
    throw unavailable();
  }

  const [row] = await db
    .insert(payments)
    .values({
      subscriptionId: sub.id,
      userId: viewer.id,
      dafaId: remote.id,
      provider: input.provider,
      amount: sub.price,
      isTest: remote.workspace.is_test,
      paymentPageUrl,
    })
    .returning({ id: payments.id });

  return {
    id: row.id,
    provider: input.provider,
    amount: sub.price,
    isTest: remote.workspace.is_test,
    paymentPageUrl,
    needsOtp: !paymentPageUrl,
  };
}

// ---------- 2. تأكيد OTP ----------
export async function confirmOtp(viewer: Viewer, paymentId: string, otp: string): Promise<PaymentOutcome> {
  if (!dafaConfig()) throw unavailable();
  const [p] = await db
    .select({ dafaId: payments.dafaId, status: payments.status, paymentPageUrl: payments.paymentPageUrl })
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.userId, viewer.id)));
  if (!p) throw new HttpError(404, "PAYMENT_NOT_FOUND", "معاملة الدفع غير موجودة");
  if (p.status === "pending") {
    if (p.paymentPageUrl) throw new HttpError(409, "OTP_NOT_REQUIRED", "هذه الطريقة لا تحتاج رمز تحقق؛ أكمل الدفع في صفحة البطاقات");
    await confirmPayment(p.dafaId, otp).catch((err) => fromDafa(err, "confirm"));
  }
  const outcome = await settlePayment(p.dafaId);
  if (!outcome) throw new HttpError(404, "PAYMENT_NOT_FOUND", "معاملة الدفع غير موجودة");
  return outcome;
}

// ---------- 3. التسوية: التحقق من البوابة ثم التفعيل ----------
/**
 * يسأل البوابة عن المعاملة، ويفعّل الاشتراك إن وصل المبلغ كاملًا.
 * يعيد null إن لم تكن المعاملة لنا. آمن للاستدعاء المتكرر والمتزامن.
 */
export async function settlePayment(dafaId: string): Promise<PaymentOutcome | null> {
  const [known] = await db.select({ id: payments.id }).from(payments).where(eq(payments.dafaId, dafaId));
  if (!known) return null;

  const remote = await getPayment(dafaId).catch((err) => fromDafa(err, "status"));
  const today = todayInLibya();

  return db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.dafaId, dafaId)).for("update");
    const [sub] = await tx
      .select({ id: subscriptions.id, status: subscriptions.status, startDate: subscriptions.startDate, endDate: subscriptions.endDate })
      .from(subscriptions)
      .where(eq(subscriptions.id, p.subscriptionId))
      .for("update");

    if (p.status === "paid") return { status: "paid", subscription: sub };

    // دفاع أخير: معاملة تجريبية (مفتاح dafa_test_ أو المحاكي) لا تفعّل اشتراكًا على نشر الإنتاج أبدًا،
    // مهما كان مصدرها (صف قديم، أو إعداد خاطئ، أو قاعدة مشتركة مع بيئة أخرى). تبقى معلّقة للمراجعة.
    if ((p.isTest || remote.workspace.is_test) && isProductionDeployment()) {
      console.error("[dafa] test payment refused in production; not activating", { dafaId, subscriptionId: p.subscriptionId });
      return { status: "pending", subscription: sub };
    }

    const amountOk = sameAmount(remote.amount, p.amount);
    const envOk = remote.workspace.is_test === p.isTest;
    if (!remote.is_paid || !amountOk || !envOk) {
      if (remote.is_paid) {
        console.error("[dafa] paid transaction does not match our record; not activating", {
          dafaId,
          expected: p.amount,
          got: remote.amount,
          isTest: remote.workspace.is_test,
        });
      }
      return { status: "pending", subscription: sub };
    }

    await tx.update(payments).set({ status: "paid", paidAt: new Date() }).where(eq(payments.id, p.id));

    if (sub.status !== "pending") {
      // دُفع مرتين (نقدًا ثم إلكترونيًا مثلًا) أو أُلغي الاشتراك أثناء الدفع: يحتاج مراجعة/استرداد يدوي
      console.warn("[dafa] payment received for a subscription that is not pending; review for refund", {
        dafaId,
        subscriptionId: sub.id,
        subscriptionStatus: sub.status,
      });
      return { status: "paid", subscription: sub };
    }

    const [activated] = await tx
      .update(subscriptions)
      .set({
        status: "active",
        startDate: today,
        endDate: shiftDate(today, SUBSCRIPTION_DAYS - 1),
        activatedAt: new Date(),
        activatedBy: p.isTest ? "دفع إلكتروني (تجريبي)" : "دفع إلكتروني",
        activatedById: null,
      })
      .where(eq(subscriptions.id, sub.id))
      .returning({ id: subscriptions.id, status: subscriptions.status, startDate: subscriptions.startDate, endDate: subscriptions.endDate });
    return { status: "paid", subscription: activated };
  });
}

/**
 * زر «تحقّق من الدفع» وصفحة العودة من البطاقات: يسوّي آخر محاولات الدفع المعلّقة للاشتراك.
 * مفيد محليًا حيث لا يصل الـwebhook، أو إن تأخر.
 */
export async function checkSubscriptionPayments(viewer: Viewer, subscriptionId: string): Promise<PaymentOutcome> {
  const sub = await ownPendingSubscription(viewer, subscriptionId);
  const current = (): Promise<PaymentOutcome["subscription"]> =>
    db
      .select({ id: subscriptions.id, status: subscriptions.status, startDate: subscriptions.startDate, endDate: subscriptions.endDate })
      .from(subscriptions)
      .where(eq(subscriptions.id, sub.id))
      .then((r) => r[0]);

  if (sub.status !== "pending" || !dafaConfig()) {
    const [paid] = await db
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.subscriptionId, sub.id), eq(payments.status, "paid")))
      .limit(1);
    return { status: paid ? "paid" : "pending", subscription: await current() };
  }

  const pending = await db
    .select({ dafaId: payments.dafaId })
    .from(payments)
    .where(and(eq(payments.subscriptionId, sub.id), eq(payments.status, "pending")))
    .orderBy(desc(payments.createdAt))
    .limit(5);
  for (const { dafaId } of pending) {
    const outcome = await settlePayment(dafaId);
    if (outcome?.status === "paid") return outcome;
  }
  return { status: "pending", subscription: await current() };
}
