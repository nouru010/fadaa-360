/**
 * إنشاء حساب (أو ترقية حساب موجود) بدور محدد — الطريقة الوحيدة لصنع أول مدير.
 *
 *   npm run user:create -- <email> <password> <role> [name]
 *   npm run user:create -- admin@fadaa.ly "Admin12345" admin "المدير"
 *
 * الدور: member | reception | admin. إن كان البريد مسجّلًا يُحدَّث الدور فقط.
 */
import "dotenv/config";
import { eq } from "drizzle-orm";

const [emailArg, password, roleArg, ...nameParts] = process.argv.slice(2);
const ROLES = ["member", "reception", "admin"] as const;
type Role = (typeof ROLES)[number];

async function main() {
  const email = emailArg?.trim().toLowerCase();
  const role = roleArg as Role;
  if (!email || !password || !ROLES.includes(role)) {
    console.error("الاستخدام: npm run user:create -- <email> <password> <member|reception|admin> [name]");
    process.exit(1);
  }
  // استيراد متأخر: بعد تحميل .env
  const { db } = await import("../db");
  const { user } = await import("../db/schema");
  const { auth } = await import("../server/better-auth");

  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (existing) {
    await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, existing.id));
    console.log(`✔ الحساب ${email} موجود — تم تعيين الدور: ${role}`);
  } else {
    if (password.length < 8) {
      console.error("كلمة المرور 8 أحرف على الأقل");
      process.exit(1);
    }
    const res = await auth.api.signUpEmail({
      body: { email, password, name: nameParts.join(" ") || email.split("@")[0] },
    });
    await db.update(user).set({ role }).where(eq(user.id, res.user.id));
    console.log(`✔ أُنشئ الحساب ${email} بدور ${role}`);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("✖ فشل:", err instanceof Error ? err.message : err);
  process.exit(1);
});
