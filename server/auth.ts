/**
 * صلاحيات الموظفين — حل مؤقت إلى أن يُضاف Better Auth (design.md §2).
 *
 * كل موظف له رمز دخول عشوائي طويل في متغير البيئة STAFF_ACCOUNTS بالصيغة:
 *   role:username:token;role:username:token
 * مثال: reception:reception1:3f9c…;admin:admin1:a71b…
 *
 * الدور يُستنتج من الرمز وحده (لا يوجد حقل اسم مستخدم في شاشة الدخول)، لذا
 * يجب أن يكون لكل حساب رمز مختلف. رمز مشترك بين reception و admin يجعل
 * الخادم عاجزًا عن التمييز بينهما: يدخل الجميع بآخر دور مطابق (admin)
 * فيتعطل تسجيل الحضور ويرى الاستقبال بريد المشتركين.
 *
 * الرمز يُرسل في ترويسة Authorization: Bearer <token>. المقارنة بزمن ثابت
 * (timingSafeEqual على بصمة SHA-256) حتى لا يُستنتج الرمز من زمن الرد.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { createMiddleware } from "hono/factory";
import { HttpError } from "./errors";

export type StaffRole = "reception" | "admin";
export type Staff = { username: string; role: StaffRole };

const MIN_TOKEN_LENGTH = 24;
const digest = (s: string) => createHash("sha256").update(s).digest();

type Account = Staff & { tokenDigest: Buffer };

let cached: { raw: string; accounts: Account[] } | null = null;

function accounts(): Account[] {
  const raw = process.env.STAFF_ACCOUNTS ?? "";
  if (cached?.raw === raw) return cached.accounts;
  const parsed: Account[] = [];
  for (const entry of raw.split(";").map((e) => e.trim()).filter(Boolean)) {
    const [role, username, token] = entry.split(":");
    if ((role !== "reception" && role !== "admin") || !username || !token || token.length < MIN_TOKEN_LENGTH) {
      console.warn(`[auth] ignoring malformed STAFF_ACCOUNTS entry for "${username ?? "?"}"`);
      continue;
    }
    const tokenDigest = digest(token);
    const clash = parsed.find((a) => a.tokenDigest.equals(tokenDigest));
    if (clash) {
      console.warn(`[auth] STAFF_ACCOUNTS: "${username}" shares a token with "${clash.username}" — each account needs its own token`);
    }
    parsed.push({ role, username, tokenDigest });
  }
  cached = { raw, accounts: parsed };
  return parsed;
}

function findStaff(token: string): Staff | null {
  const d = digest(token);
  let match: Staff | null = null;
  // نمر على كل الحسابات دون توقف مبكر حتى يبقى الزمن ثابتًا
  for (const a of accounts()) {
    if (timingSafeEqual(d, a.tokenDigest)) match = { username: a.username, role: a.role };
  }
  return match;
}

/** يسمح فقط للأدوار المذكورة؛ 401 بلا رمز صالح، 403 لدور غير مخوَّل */
export const requireStaff = (...roles: StaffRole[]) =>
  createMiddleware<{ Variables: { staff: Staff } }>(async (c, next) => {
    const header = c.req.header("Authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const staff = token ? findStaff(token) : null;
    if (!staff) {
      throw new HttpError(401, "UNAUTHORIZED", "يجب تسجيل الدخول بحساب موظف");
    }
    if (!roles.includes(staff.role)) {
      throw new HttpError(403, "FORBIDDEN", "ليست لديك صلاحية لهذا الإجراء");
    }
    c.set("staff", staff);
    // بيانات المشتركين لا تُخزَّن في أي ذاكرة وسيطة (متصفح أو بروكسي)
    c.header("Cache-Control", "no-store");
    await next();
  });
