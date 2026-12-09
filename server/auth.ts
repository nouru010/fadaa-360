/**
 * صلاحيات الـAPI مبنية على جلسة Better Auth (كوكي httpOnly) ودور المستخدم في جدول user.
 * - 401 UNAUTHORIZED: لا جلسة صالحة.
 * - 403 FORBIDDEN: الدور غير مخوَّل لهذا المسار.
 * الدور يُقرأ من القاعدة (لا من الكوكي المخزّن مؤقتًا) في المسارات الحساسة، حتى يسري
 * سحب الصلاحية من موظف فورًا دون انتظار انتهاء ذاكرة الجلسة.
 */
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { db } from "@/db";
import { user, type UserRole } from "@/db/schema";
import { auth } from "./better-auth";
import { HttpError } from "./errors";

export type Viewer = { id: string; name: string; email: string; role: UserRole };

export async function getViewer(headers: Headers): Promise<Viewer | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const [row] = await db
    .select({ id: user.id, name: user.name, email: user.email, role: user.role })
    .from(user)
    .where(eq(user.id, session.user.id));
  return row ?? null;
}

/** بلا أدوار = أي مستخدم مسجّل الدخول */
export const requireRole = (...roles: UserRole[]) =>
  createMiddleware<{ Variables: { viewer: Viewer } }>(async (c, next) => {
    const viewer = await getViewer(c.req.raw.headers);
    if (!viewer) throw new HttpError(401, "UNAUTHORIZED", "يجب تسجيل الدخول أولًا");
    if (roles.length > 0 && !roles.includes(viewer.role)) {
      throw new HttpError(403, "FORBIDDEN", "ليست لديك صلاحية لهذا الإجراء");
    }
    c.set("viewer", viewer);
    // بيانات المشتركين لا تُخزَّن في أي ذاكرة وسيطة (متصفح أو بروكسي)
    c.header("Cache-Control", "no-store");
    await next();
  });

export const isStaff = (role: UserRole) => role === "reception" || role === "admin";
