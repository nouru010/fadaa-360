/**
 * تجهيز حسابَي الموظفين الجاهزين (أدمن + استقبال) للدخول باسم المستخدم أو البريد.
 *
 *   npm run staff:seed
 *
 * - إن لم يوجد الحساب: يُنشأ مباشرة في القاعدة (الاسم والبريد محجوزان في التسجيل العام).
 * - إن وُجد وكان حساب موظف: تُستبدل كلمة مروره وتُلغى كل جلساته وأي طريقة دخول أخرى —
 *   لذا كل تشغيل يُصدر كلمة مرور جديدة ويُبطل القديمة.
 * - إن وُجد وهو حساب مشترك عادي: يتوقف السكربت ولا يرقّيه أبدًا (منع تبنّي حساب سجّله غريب).
 * - كلمات المرور عشوائية تُطبع مرة واحدة في الطرفية فقط (لا تُحفظ في أي ملف)،
 *   أو تُحدَّد عبر SEED_ADMIN_PASSWORD و SEED_RECEPTION_PASSWORD.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { and, eq, ne, or } from "drizzle-orm";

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

  // فحص كل الحسابات أولًا: لا يُعدَّل أي حساب إن كان أحدها سيُرفض (حتى لا تضيع كلمة مرور لم تُطبع)
  for (const s of STAFF) {
    const found = await db
      .select({ email: user.email, role: user.role })
      .from(user)
      .where(or(eq(user.email, s.email), eq(user.username, s.username)));
    if (found.length > 1) throw new Error(`البريد ${s.email} واسم المستخدم ${s.username} لحسابين مختلفين — راجعهما يدويًا`);
    if (found[0]?.role === "member") {
      throw new Error(
        `يوجد حساب مشترك عادي يحمل ${found[0].email === s.email ? `البريد ${s.email}` : `اسم المستخدم ${s.username}`} — ` +
          "لن يُرقّى تلقائيًا. احذفه أو غيّر اسمه يدويًا ثم أعد التشغيل."
      );
    }
  }

  for (const s of STAFF) {
    const password = s.envPassword || randomPassword();
    if (password.length < 8) throw new Error(`كلمة مرور ${s.role} أقل من 8 أحرف`);

    const matches = await db
      .select({ id: user.id, email: user.email, username: user.username, role: user.role })
      .from(user)
      .where(or(eq(user.email, s.email), eq(user.username, s.username)));
    if (matches.length > 1) {
      throw new Error(`البريد ${s.email} واسم المستخدم ${s.username} لحسابين مختلفين — راجعهما يدويًا`);
    }
    const existing = matches[0];
    const hash = await ctx.password.hash(password);

    if (!existing) {
      // إنشاء مباشر (لا عبر التسجيل العام الذي يرفض الأسماء المحجوزة)
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(user).values({
          id,
          name: s.name,
          email: s.email,
          emailVerified: true,
          username: s.username,
          displayUsername: s.username,
          role: s.role,
        });
        await tx.insert(account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
      });
      results.push({ role: s.role, username: s.username, email: s.email, password, action: "أُنشئ" });
      continue;
    }

    if (existing.role === "member") {
      throw new Error(
        `يوجد حساب مشترك عادي يحمل ${existing.email === s.email ? `البريد ${s.email}` : `اسم المستخدم ${s.username}`} — ` +
          "لن يُرقّى تلقائيًا. احذفه أو غيّر اسمه يدويًا ثم أعد التشغيل."
      );
    }

    // حساب موظف موجود: كلمة مرور جديدة + طرد كل الجلسات وأي طريقة دخول غير كلمة المرور، في معاملة واحدة
    await db.transaction(async (tx) => {
      await tx.delete(account).where(and(eq(account.userId, existing.id), ne(account.providerId, "credential")));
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
