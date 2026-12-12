// اختبار المقعد الأخير: N طلب حجز في اللحظة نفسها على مساحة سعتها أقل.
// يجب أن يُحفظ عدد يساوي السعة بالضبط (201) ويُرفض الباقي (409 SPACE_FULL).
// (نُقل من مستودع space-360 عند توحيد المستودعين)
//
//   npm run dev                       (في طرفية أخرى)
//   npm run test:last-seat            (أو: ... -- http://localhost:3000 10 3)
//
// ينشئ مساحة مؤقتة وحسابًا مؤقتًا لكل طلب (الحجز يتطلب تسجيل الدخول، والمستخدم الواحد لا يحجز
// المساحة نفسها مرتين في اليوم — Migration 0009)، ويحذفهم في النهاية.
import pg from "pg";
import { cleanupMembers, signUpMember, testIp } from "./test-helpers.mjs";

const baseUrl = process.argv[2] ?? "http://localhost:3000";
const requests = Number(process.argv[3] ?? 10);
const capacity = Number(process.argv[4] ?? 3);
// Better Auth يرفض الطلبات من أصل غير موثوق: نرسل العنوان المضبوط في .env
const origin = process.env.BETTER_AUTH_URL ?? baseUrl;

// بعد أسبوع بتوقيت ليبيا: داخل نافذة الحجز المسموحة دائمًا
const day = new Date(Date.now() + 2 * 3600_000 + 7 * 86400_000);
const bookingDate = day.toISOString().slice(0, 10);

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL غير موجود. انسخ .env.example إلى .env أولًا.");
  process.exit(1);
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const {
  rows: [space],
} = await db.query(
  "insert into spaces (name, type, capacity) values ($1, 'desk', $2) returning id",
  [`last-seat test ${Date.now()}`, capacity]
);

const run = Date.now();
const emails = Array.from({ length: requests }, (_, i) => `last-seat-${run}-${i + 1}@test.local`);
const ips = emails.map((_, i) => testIp(i));
try {
  // حساب مؤقت لكل طلب عبر Better Auth (بالتتابع، قبل إطلاق الحجوزات)
  const members = [];
  for (const [i, email] of emails.entries()) {
    members.push(await signUpMember({ baseUrl, origin, email, name: `Last Seat ${i + 1}`, ip: ips[i] }));
  }

  // نجهّز كل الطلبات ثم نطلقها معًا
  const started = performance.now();
  const results = await Promise.all(
    Array.from({ length: requests }, (_, i) =>
      fetch(`${baseUrl}/api/bookings`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, Cookie: members[i].cookie },
        body: JSON.stringify({
          spaceId: space.id,
          customerName: `Seat ${i + 1}`,
          startTime: "10:00",
          bookingDate,
        }),
      }).then(async (res) => ({
        request: i + 1,
        status: res.status,
        body: (await res.json()).error ?? "created",
      }))
    )
  );
  const ms = Math.round(performance.now() - started);

  console.table(results);
  const created = results.filter((r) => r.status === 201).length;
  const refused = results.filter((r) => r.status === 409).length;
  const {
    rows: [{ n: rows }],
  } = await db.query("select count(*)::int as n from bookings where space_id = $1", [space.id]);

  console.log(`${requests} requests in ${ms} ms on a ${capacity}-seat space (${bookingDate})`);
  console.log(`201 created: ${created}   409 full: ${refused}   rows in DB: ${rows}`);

  const pass = created === capacity && refused === requests - capacity && rows === capacity;
  console.log(pass ? "PASS" : "FAIL");
  if (!pass) process.exitCode = 1;
} finally {
  await db.query("delete from bookings where space_id = $1", [space.id]);
  await db.query("delete from spaces where id = $1", [space.id]);
  await cleanupMembers(db, emails, ips);
  await db.end();
}
