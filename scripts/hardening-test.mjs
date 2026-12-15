// اختبار تكامل لحمايات P1 على خادم تطوير حقيقي وقاعدة تطوير (لا تشغّله على الإنتاج):
//   1. حجز مكرر متزامن: N طلبًا من المستخدم نفسه للمساحة واليوم نفسيهما ⇒ 201 واحد، والباقي 409 DUPLICATE_BOOKING.
//   2. الإلغاء ثم الحجز من جديد مسموح (الفهرس جزئي على confirmed)، ويوم آخر مسموح.
//   3. تحديد معدل الـAPI ذري: 25 حجزًا متزامنًا (أيام مختلفة) ⇒ 20 تمر و5 ترد 429 مع Retry-After.
//   4. تحديد معدل الدخول في Better Auth (جدول rate_limit): المحاولة 11 خلال دقيقة من IP واحد ⇒ 429.
//
//   npm run db:migrate   (مرة، على قاعدة التطوير)
//   npm run dev          (في طرفية أخرى)
//   npm run test:hardening            (أو: ... -- http://localhost:3000)
import pg from "pg";
import { cleanupMembers, signUpMember, testIp } from "./test-helpers.mjs";

const baseUrl = process.argv[2] ?? "http://localhost:3000";
const origin = process.env.BETTER_AUTH_URL ?? baseUrl;
const DUPLICATES = 10;
const BURST = 25;
const BOOKING_LIMIT = 20; // API_RATE_LIMITS.booking.max
const SIGN_IN_LIMIT = 10; // customRules["/sign-in/*"].max

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL غير موجود. انسخ .env.example إلى .env أولًا.");
  process.exit(1);
}

/** YYYY-MM-DD بعد days يومًا بتوقيت ليبيا (UTC+2) */
const libyaDate = (days) => new Date(Date.now() + 2 * 3600_000 + days * 86400_000).toISOString().slice(0, 10);

const checks = [];
const check = (name, pass, detail) => {
  checks.push({ check: name, result: pass ? "PASS" : "FAIL", detail });
};

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const run = Date.now();
const {
  rows: [space],
} = await db.query("insert into spaces (name, type, capacity) values ($1, 'seat', 100) returning id", [`hardening test ${run}`]);

const emails = [`dup-${run}@test.local`, `burst-${run}@test.local`, `signin-${run}@test.local`];
const ips = [testIp(1000), testIp(1001), testIp(1002)];

const book = (cookie, bookingDate, i = 0) =>
  fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: cookie },
    body: JSON.stringify({ spaceId: space.id, customerName: `Hardening ${i + 1}`, startTime: "10:00", bookingDate }),
  }).then(async (res) => ({ status: res.status, retryAfter: res.headers.get("Retry-After"), body: await res.json() }));

try {
  const dup = await signUpMember({ baseUrl, origin, email: emails[0], name: "Duplicate", ip: ips[0] });
  const burst = await signUpMember({ baseUrl, origin, email: emails[1], name: "Burst", ip: ips[1] });
  await signUpMember({ baseUrl, origin, email: emails[2], name: "Sign In", ip: ips[2] });

  // 1. حجوزات مكررة متزامنة
  const day = libyaDate(7);
  const results = await Promise.all(Array.from({ length: DUPLICATES }, (_, i) => book(dup.cookie, day, i)));
  const created = results.filter((r) => r.status === 201);
  const duplicates = results.filter((r) => r.status === 409 && r.body.error === "DUPLICATE_BOOKING");
  const {
    rows: [{ n: confirmedRows }],
  } = await db.query("select count(*)::int as n from bookings where space_id = $1 and user_id = $2 and booking_date = $3 and status = 'confirmed'", [
    space.id,
    dup.userId,
    day,
  ]);
  check(
    "concurrent duplicates → one booking",
    created.length === 1 && duplicates.length === DUPLICATES - 1 && confirmedRows === 1,
    `201=${created.length} 409 DUPLICATE=${duplicates.length} rows=${confirmedRows}`
  );
  check("Arabic duplicate message", /لديك حجز مؤكد/.test(duplicates[0]?.body.message ?? ""), duplicates[0]?.body.message);

  // 2. الإلغاء ثم الحجز من جديد، ويوم آخر
  const bookingId = created[0]?.body.booking?.id;
  const cancel = await fetch(`${baseUrl}/api/me/bookings/${bookingId}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, Cookie: dup.cookie },
  });
  const rebook = await book(dup.cookie, day);
  const otherDay = await book(dup.cookie, libyaDate(8));
  check("cancel then rebook same day", cancel.status === 200 && rebook.status === 201, `cancel=${cancel.status} rebook=${rebook.status}`);
  check("same space, another day", otherDay.status === 201, `status=${otherDay.status}`);

  // 3. تحديد المعدل الذري عبر الطلبات المتزامنة
  const burstResults = await Promise.all(Array.from({ length: BURST }, (_, i) => book(burst.cookie, libyaDate(10 + i), i)));
  const limited = burstResults.filter((r) => r.status === 429);
  const passed = burstResults.filter((r) => r.status !== 429);
  check(
    `API rate limit: exactly ${BOOKING_LIMIT} of ${BURST} pass`,
    passed.length === BOOKING_LIMIT && limited.length === BURST - BOOKING_LIMIT,
    `passed=${passed.length} 429=${limited.length}`
  );
  check(
    "429 carries RATE_LIMITED and Retry-After",
    limited.length > 0 && limited.every((r) => r.body.error === "RATE_LIMITED" && Number(r.retryAfter) > 0),
    `retryAfter=${limited[0]?.retryAfter}`
  );

  // 4. Better Auth: محاولات دخول خاطئة من IP واحد
  const statuses = [];
  for (let i = 0; i < SIGN_IN_LIMIT + 1; i++) {
    const res = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: origin, "X-Forwarded-For": ips[2] },
      body: JSON.stringify({ email: emails[2], password: "wrong-password-123" }),
    });
    statuses.push(res.status);
  }
  const { rows: stored } = await db.query("select count from rate_limit where key = $1", [`${ips[2]}|/sign-in/email`]);
  check(
    `sign-in limited after ${SIGN_IN_LIMIT} attempts (DB-backed)`,
    statuses.slice(0, SIGN_IN_LIMIT).every((s) => s === 401) && statuses[SIGN_IN_LIMIT] === 429 && stored.length === 1,
    `statuses=${statuses.join(",")} rate_limit rows=${stored.length}`
  );
} finally {
  await db.query("delete from bookings where space_id = $1", [space.id]);
  await db.query("delete from spaces where id = $1", [space.id]);
  await cleanupMembers(db, emails, ips);
  await db.end();
}

console.table(checks);
const failed = checks.filter((c) => c.result !== "PASS").length;
console.log(failed ? `FAIL (${failed})` : "PASS");
if (failed) process.exitCode = 1;
