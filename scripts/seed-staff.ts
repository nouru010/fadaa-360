/**
 * تجهيز حسابَي الموظفين الجاهزين (أدمن + استقبال) للدخول باسم المستخدم أو البريد.
 *
 *   npm run staff:seed
 *
 * - إن لم يوجد الحساب: يُنشأ بالاسم والبريد وكلمة المرور ويُمنح الدور.
 * - إن وُجد (بالبريد أو اسم المستخدم): تُستبدل كلمة مروره وتُلغى كل جلساته ويُثبَّت الدور —
 *   لذا كل تشغيل يُصدر كلمة مرور جديدة ويُبطل القديمة.
 * - كلمات المرور عشوائية تُطبع مرة واحدة في الطرفية فقط (لا تُحفظ في أي ملف)،
 *   أو تُحدَّد عبر SEED_ADMIN_PASSWORD و SEED_RECEPTION_PASSWORD.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { and, eq, or } from "drizzle-orm";

type Role = "admin" | "reception";
const STAFF: { username: string; email: string; name: string; role: Role; envPassword?: string }[] = [
  { username: "admin", email: "admin@fadaa360.local", name: "مدير فضاء 360", role: "admin", envPassword: process.env.SEED_ADMIN_PASSWORD },
  { username: "reception", email: "reception@fadaa360.local", name: "موظف الاستقبال", role: "reception", envPassword: process.env.SEED_RECEPTION_PASSWORD },
];

/** 16 حرفًا من حروف وأرقام سهلة القراءة (بلا 0/O و1/l/I) */
function randomPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(16), (b) => alphabet[b % alphabet.length]).join("");
}

async function main() {
  const { db } = await import("../db");
  const { account, session, user } = await import("../db/schema");
  const { auth } = await import("../server/better-auth");
  const ctx = await auth.$context;

  const host = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? "").hostname;
    } catch {
      return "?";
    }
  })();
  console.log(`قاعدة البيانات: ${host}\n`);

  const results: { role: Role; username: string; email: string; password: string; action: string }[] = [];

  for (const s of STAFF) {
    const password = s.envPassword || randomPassword();
    if (password.length < 8) throw new Error(`كلمة مرور ${s.role} أقل من 8 أحرف`);

    const matches = await db
      .select({ id: user.id, email: user.email, username: user.username })
      .from(user)
      .where(or(eq(user.email, s.email), eq(user.username, s.username)));
    if (matches.length > 1) {
      throw new Error(`البريد ${s.email} واسم المستخدم ${s.username} لحسابين مختلفين — راجعهما يدويًا`);
    }
    const existing = matches[0];

    if (!existing) {
      const res = await auth.api.signUpEmail({
        body: { email: s.email, password, name: s.name, username: s.username, displayUsername: s.username },
      });
      await db.update(user).set({ role: s.role, emailVerified: true }).where(eq(user.id, res.user.id));
      results.push({ role: s.role, username: s.username, email: s.email, password, action: "أُنشئ" });
      continue;
    }

    // حساب موجود: كلمة مرور جديدة + طرد كل الجلسات + تثبيت الاسم والبريد والدور، في معاملة واحدة
    const hash = await ctx.password.hash(password);
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(account)
        .set({ password: hash, updatedAt: new Date() })
        .where(and(eq(account.userId, existing.id), eq(account.providerId, "credential")))
        .returning({ id: account.id });
      if (updated.length === 0) {
        await tx.insert(account).values({
          id: crypto.randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: hash,
        });
      }
      await tx.delete(session).where(eq(session.userId, existing.id));
      await tx
        .update(user)
        .set({ email: s.email, username: s.username, displayUsername: s.username, role: s.role, updatedAt: new Date() })
        .where(eq(user.id, existing.id));
    });
    results.push({ role: s.role, username: s.username, email: s.email, password, action: "حُدّث (كلمة مرور جديدة)" });
  }

  console.log("════════ بيانات الدخول — احفظها الآن، لن تُعرض مجددًا ════════");
  for (const r of results) {
    console.log(`\n[${r.role}] ${r.action}`);
    console.log(`  اسم المستخدم : ${r.username}`);
    console.log(`  البريد       : ${r.email}`);
    console.log(`  كلمة المرور  : ${r.password}`);
  }
  console.log("\nادخل من /login باسم المستخدم أو البريد.");
  process.exit(0);
}

main().catch((err) => {
  console.error("✖ فشل:", err instanceof Error ? err.message : err);
  process.exit(1);
});
