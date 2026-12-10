/**
 * طرق الدفع في بوابة «دفع» (Dafa) — ثوابت مشتركة بين الخادم والواجهة (لا أسرار هنا).
 * identifier: ما يُرسل في user_identifier — هاتف العميل، أو رقم البطاقة، أو لا شيء
 * (البطاقات المصرفية: يُدخل العميل بياناته في صفحة دفع آمنة لدى البوابة).
 */
export const PAYMENT_PROVIDERS = ["sadad", "edfali", "mobicash", "moamalat", "yussor-pay", "masrafi-pay", "sahara-pay"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export type ProviderInfo = {
  label: string;
  identifier: "phone" | "card" | "none";
  /** سداد يطلب سنة ميلاد العميل */
  needsBirthyear?: boolean;
};

export const providerInfo: Record<PaymentProvider, ProviderInfo> = {
  moamalat: { label: "البطاقات المصرفية المحلية", identifier: "none" },
  sadad: { label: "سداد", identifier: "phone", needsBirthyear: true },
  edfali: { label: "إدفعلي", identifier: "phone" },
  mobicash: { label: "موبي كاش", identifier: "card" },
  "yussor-pay": { label: "يُسر باي", identifier: "card" },
  "masrafi-pay": { label: "مصرفي باي", identifier: "card" },
  "sahara-pay": { label: "الصحارى باي", identifier: "card" },
};

/** ترتيب العرض: البطاقات أولًا (بلا OTP)، ثم المحافظ */
export const PROVIDER_ORDER: PaymentProvider[] = ["moamalat", "sadad", "edfali", "mobicash", "yussor-pay", "masrafi-pay", "sahara-pay"];

/** نتيجة بدء الدفع كما تصل الواجهة */
export type StartedPayment = {
  id: string;
  provider: PaymentProvider;
  amount: number;
  isTest: boolean;
  /** البطاقات المصرفية: وجّه العميل إليها بدل طلب OTP */
  paymentPageUrl: string | null;
  needsOtp: boolean;
};

/** نتيجة التأكيد أو التحقق: هل وصل المبلغ، وحالة الاشتراك بعدها */
export type PaymentOutcome = {
  status: "paid" | "pending";
  subscription: { id: string; status: "pending" | "active" | "cancelled"; startDate: string | null; endDate: string | null };
};

/** شعار طريقة الدفع (public/payment-logos، المصدر في SOURCE.md هناك) */
export const providerLogo = (provider: PaymentProvider) =>
  // معاملات: SVG الأصلي 145KB (167 مسارًا بأقنعة)، فحُوّل إلى WebP بدقة 4× حجم العرض (9.5KB)
  `/payment-logos/${provider}.${provider === "moamalat" ? "webp" : "svg"}`;
