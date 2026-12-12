/**
 * الأجزاء التي لا تحتاج قاعدة بيانات: استخراج IP، المفاتيح، الحدود، وكشف خرق القيد الفريد.
 * السلوك الذري الفعلي عبر الطلبات المتزامنة يُختبر على قاعدة تطوير: npm run test:hardening.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { API_RATE_LIMITS, clientIp, rateLimitKey } from "@/server/rate-limit";
import { HttpError, isUniqueViolation } from "@/server/errors";

test("clientIp takes the first forwarded address and caps its length", () => {
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })), "203.0.113.7");
  assert.equal(clientIp(new Headers({ "x-real-ip": "198.51.100.2" })), "198.51.100.2");
  assert.equal(clientIp(new Headers()), "unknown");
  assert.equal(clientIp(new Headers({ "x-forwarded-for": "a".repeat(500) })).length, 64);
});

test("keys are namespaced per rule and subject", () => {
  assert.equal(rateLimitKey("paymentOtp", "user:u1"), "paymentOtp:user:u1");
  assert.notEqual(rateLimitKey("booking", "user:u1"), rateLimitKey("paymentOtp", "user:u1"));
});

test("every rule is positive and the OTP/initiate rules are strict", () => {
  for (const [name, rule] of Object.entries(API_RATE_LIMITS)) {
    assert.ok(rule.window > 0 && rule.max > 0, name);
    // أطول نافذة أقصر بكثير من مدة الاحتفاظ بالصفوف (يوم) حتى لا يُحذف عدّاد نشط
    assert.ok(rule.window < 86_400, name);
  }
  assert.ok(API_RATE_LIMITS.paymentOtp.max <= 5);
  assert.ok(API_RATE_LIMITS.paymentStart.max <= 5);
  // صفحة العودة من البطاقات تسأل كل 4 ثوانٍ لدقيقة (~15 طلبًا): يجب ألا تُحجب
  assert.ok(API_RATE_LIMITS.paymentCheck.max >= 20);
});

test("isUniqueViolation finds the pg error through Drizzle's cause chain", () => {
  const pgError = Object.assign(new Error("duplicate key"), { code: "23505", constraint: "bookings_user_space_date_confirmed_unique" });
  const wrapped = Object.assign(new Error("Failed query"), { cause: pgError });
  assert.equal(isUniqueViolation(wrapped, "bookings_user_space_date_confirmed_unique"), true);
  assert.equal(isUniqueViolation(wrapped, "other_constraint"), false);
  assert.equal(isUniqueViolation(Object.assign(new Error("x"), { code: "23503" }), "bookings_user_space_date_confirmed_unique"), false);
  assert.equal(isUniqueViolation(null, "x"), false);
});

test("HttpError carries 429 and retryAfter", () => {
  const err = new HttpError(429, "RATE_LIMITED", "طلبات كثيرة", { retryAfter: 30 });
  assert.equal(err.status, 429);
  assert.equal(err.extra.retryAfter, 30);
});
