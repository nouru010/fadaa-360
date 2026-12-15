/**
 * ترويسات الأمان لكل الردود (تُضبط في next.config.ts). منفصلة هنا لتُختبر (tests/security-headers.test.ts).
 *
 * CSP بلا nonce (الطريقة الموثّقة في Next لصفحات ثابتة): 'unsafe-inline' للسكربت لازم لسكربتات
 * Next المضمّنة (hydration) وسكربت next-themes الذي يمنع وميض الوضع الداكن. الـnonce يتطلب
 * proxy وعرضًا ديناميكيًا لكل الصفحات — تحسين لاحق، لا جزء من هذا التغيير.
 *
 * ما يحتاجه التطبيق فعلًا (لا مصادر خارجية):
 * - الخطوط: next/font يستضيفها محليًا ⇒ font-src 'self'.
 * - رمز QR: صورة data: من مكتبة qrcode، والماسح (html5-qrcode) قد يستخدم blob: ⇒ img-src data: blob:.
 * - الكاميرا: getUserMedia لا تخضع لـCSP، لكن Permissions-Policy تسمح بها للموقع نفسه فقط.
 * - الدفع بالبطاقات: تحويل window.location إلى صفحة البوابة — التنقل لا تقيّده CSP.
 * - كل طلبات fetch لنفس الأصل (/api) ⇒ connect-src 'self' (و ws: في التطوير لإعادة التحميل الفوري).
 */
export type SecurityHeaderEnv = {
  /** next dev: React يحتاج eval لتتبّع الأخطاء، وHMR يحتاج WebSocket */
  isDev: boolean;
  /** بناء إنتاج (next build): HSTS */
  isProd: boolean;
  /** على Vercel (https دائمًا): ترقية أي طلب http إلى https */
  onVercel: boolean;
};

export function contentSecurityPolicy({ isDev, onVercel }: SecurityHeaderEnv): string {
  const directives: string[] = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
  ];
  // محليًا عبر http (next start) كانت ستكسر تحميل الملفات؛ على Vercel الموقع https دائمًا
  if (onVercel) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(env: SecurityHeaderEnv): { key: string; value: string }[] {
  const headers = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(env) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // للمتصفحات القديمة التي لا تفهم frame-ancestors
    { key: "X-Frame-Options", value: "DENY" },
    // الكاميرا لماسح QR في الاستقبال (الموقع نفسه فقط)؛ لا شيء غيرها
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
    // صفحة البوابة تُفتح بتحويل لا بنافذة منبثقة، فعزل النوافذ لا يكسر الدفع
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  // HSTS في الإنتاج فقط. المتصفح يتجاهله عبر http، لذا لا يضر next start محليًا.
  // بلا preload: إدراج النطاق في قائمة المتصفحات قرار دائم يُتخذ عن قصد.
  if (env.isProd) headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" });
  return headers;
}
