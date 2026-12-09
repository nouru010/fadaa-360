/**
 * إنشاء حساب (أو ترقية حساب موجود) بدور محدد — الطريقة الوحيدة لصنع أول مدير.
 *
 *   npm run user:create -- <email> <password> <role> [name]
 *   npm run user:create -- admin@fadaa.ly "Admin12345" admin "المدير"
 *
 * الدور: member | reception | admin.
 * إن كان البريد مسجّلًا مسبقًا وطُلب دور موظف: تُستبدل كلمة مروره بالمُدخلة وتُلغى كل جلساته
 * قبل منحه الدور — حتى لا يرث من سجّل البريد مسبقًا (بلا تحقق من البريد) صلاحيات الموظف.
 */
import "dotenv/config";
import { and, eq } from "drizzle-orm";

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
  if (password.length < 8) {
    console.error("كلمة المرور 8 أحرف على الأقل");
    process.exit(1);
  }
  // استيراد متأخر: بعد تحميل .env
  const { db } = await import("../db");
  const { account, session, user } = await import("../db/schema");
  const { auth } = await import("../server/better-auth");

  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (existing) {
    if (role === "member") {
      await db.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, existing.id));
      console.log(`✔ الحساب ${email} موجود — تم تعيين الدور: ${role}`);
    } else {
      // ترقية إلى موظف: كلمة المرور تصبح التي أدخلها المدير، وتُطرد كل الجلسات القائمة
      const hash = await (await auth.$context).password.hash(password);
      await db.transaction(async (tx) => {
        const updated = await tx
          .update(account)
          .set({ password: hash, updatedAt: new Date() })
          .where(and(eq(account.userId, existing.id), eq(account.providerId, "credential")))
          .returning({ id: account.id });
        if (updated.length === 0) throw new Error("الحساب لا يملك كلمة مرور (credential) — لا يمكن ترقيته بأمان");
        await tx.delete(session).where(eq(session.userId, existing.id));
        await tx.update(user).set({ role, updatedAt: new Date() }).where(eq(user.id, existing.id));
      });
      console.log(`✔ الحساب ${email} موجود — عُيّن الدور ${role}، واستُبدلت كلمة المرور، وأُلغيت جلساته السابقة`);
    }
  } else {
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
