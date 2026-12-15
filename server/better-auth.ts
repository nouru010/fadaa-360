/**
 * Better Auth (design.md §2): مجاني ومفتوح المصدر، الجلسات والحسابات في PostgreSQL نفسها.
 * - تسجيل بالبريد وكلمة المرور (لا مزوّد خارجي ولا كلفة لكل مستخدم).
 * - الدخول أيضًا باسم المستخدم (username plugin) — حسابات الموظفين تُجهَّز بـ npm run staff:seed.
 * - user.role حقل إضافي input:false — لا يستطيع أحد اختيار دوره عند التسجيل؛
 *   الأدمن وحده يغيّره عبر /api/admin/users، وأول أدمن يُنشأ بـ npm run user:create.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins";
import { db } from "@/db";
import * as schema from "@/db/schema";

export const auth = betterAuth({
  appName: "فضاء 360",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  // على Vercel: نقبل أيضًا عنوان النشر الحالي (معاينات الفروع) إلى جانب BETTER_AUTH_URL
  trustedOrigins: [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter((h): h is string => !!h)
    .map((h) => `https://${h}`),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "member", input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // أسبوع
    updateAge: 60 * 60 * 24, // تجديد يومي
    // نتجنب استعلام القاعدة في كل طلب: نسخة موقّعة من الجلسة في كوكي لمدة 5 دقائق
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
      // حروف لاتينية وأرقام و . _ - فقط (يُحوَّل إلى أحرف صغيرة تلقائيًا)
      usernameValidator: (name) => /^[a-zA-Z0-9._-]+$/.test(name),
    }),
  ],
  /**
   * تحديد المعدل في PostgreSQL (جدول rate_limit) لا في ذاكرة العملية: على Vercel لكل نسخة ذاكرتها،
   * فكان الحد يُصفَّر مع كل نسخة جديدة. المفتاح «IP|المسار»، والعنوان من x-forwarded-for (يضعه Vercel).
   * انتبه: مشتركو المكان يخرجون غالبًا من عنوان IP واحد (شبكة المساحة)، فالحدود تمنع التخمين
   * ولا تحجب قاعة مزدحمة. النافذة بالثواني؛ تُعدّ من آخر طلب مقبول.
   */
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      // تخمين كلمات المرور (بالبريد أو باسم المستخدم)
      "/sign-in/*": { window: 60, max: 10 },
      // إنشاء حسابات بالجملة
      "/sign-up/*": { window: 600, max: 10 },
      "/change-password": { window: 60, max: 5 },
      "/change-email": { window: 60, max: 5 },
      // كشف أسماء المستخدمين الموجودة
      "/is-username-available": { window: 60, max: 10 },
      // قراءة الجلسة فقط (كل صفحة وكل عودة للتبويب): لا قيمة أمنية لحدّها، وحدّها يحجب قاعة كاملة
      "/get-session": false,
    },
  },
  advanced: {
    // معرّفات الحسابات uuid مثل بقية الجداول (غير قابلة للتخمين)
    database: { generateId: () => crypto.randomUUID() },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
