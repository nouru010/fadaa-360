// أدوات مشتركة لاختبارات التكامل (تحتاج npm run dev وقاعدة تطوير — لا تُشغَّل على الإنتاج).

/**
 * عنوان IP تجريبي فريد لكل حساب (198.18.0.0/15 محجوز لاختبارات الشبكات): Better Auth يحدّ إنشاء
 * الحسابات لكل IP، وكل الطلبات المحلية تأتي من عنوان واحد. محليًا تُقرأ x-forwarded-for كما هي؛
 * على Vercel يضعها Vercel نفسه فلا يمكن تزويرها هكذا.
 */
export const testIp = (n) => `198.18.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`;

/** حساب مشترك مؤقت عبر Better Auth؛ يعيد الكوكي ومعرّف الحساب */
export async function signUpMember({ baseUrl, origin, email, name, ip }) {
  const res = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, "X-Forwarded-For": ip },
    body: JSON.stringify({ email, password: "integration-test-pass", name }),
  });
  if (!res.ok) throw new Error(`sign-up failed for ${email}: ${res.status} ${await res.text()}`);
  const body = await res.json();
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return { cookie, userId: body.user?.id };
}

/** يحذف الحسابات المؤقتة وعدّادات تحديد المعدل الخاصة بها (session/account تُحذف معها بالـCASCADE) */
export async function cleanupMembers(db, emails, ips) {
  const { rows } = await db.query('select id from "user" where email = any($1)', [emails]);
  const ids = rows.map((r) => r.id);
  if (ids.length) {
    await db.query("delete from api_rate_limits where key like any($1)", [ids.map((id) => `%:user:${id}`)]);
  }
  await db.query("delete from rate_limit where key like any($1)", [ips.map((ip) => `${ip}|%`)]);
  await db.query('delete from "user" where email = any($1)', [emails]);
}
