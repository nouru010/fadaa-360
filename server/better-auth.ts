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
import { APIError, createAuthMiddleware } from "better-auth/api";

/**
 * أسماء وبريد حسابات الموظفين محجوزة: لا يستطيع أي زائر التسجيل بها أو تغيير اسمه إليها،
 * فلا يسبق أحدٌ npm run staff:seed إلى حساب يحمل اسم admin. السكربت يكتب في القاعدة مباشرة.
 */
export const RESERVED_USERNAMES = new Set(["admin", "administrator", "reception", "staff", "root", "support"]);
export const RESERVED_EMAIL_DOMAIN = "@fadaa360.local";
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
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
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
      // يُطبَّق عند الدخول أيضًا، لذا الأسماء المحجوزة تُرفض في hooks.before (التسجيل والتعديل فقط)
      usernameValidator: (name) => /^[a-zA-Z0-9._-]+$/.test(name),
    }),
  ],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email" && ctx.path !== "/update-user") return;
      const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
      if (email.endsWith(RESERVED_EMAIL_DOMAIN)) {
        throw new APIError("BAD_REQUEST", { message: "Invalid email", code: "INVALID_EMAIL" });
      }
      for (const field of ["username", "displayUsername"] as const) {
        const value = ctx.body?.[field];
        if (typeof value === "string" && RESERVED_USERNAMES.has(value.trim().toLowerCase())) {
          throw new APIError("BAD_REQUEST", { message: "Username is invalid", code: "INVALID_USERNAME" });
        }
      }
    }),
  },
  rateLimit: { enabled: true, window: 60, max: 30 },
  advanced: {
    // معرّفات الحسابات uuid مثل بقية الجداول (غير قابلة للتخمين)
    database: { generateId: () => crypto.randomUUID() },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
