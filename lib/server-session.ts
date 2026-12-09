import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getViewer, type Viewer } from "@/server/auth";

/** الجلسة الحالية في Server Components (null إن لم يسجّل الدخول) */
export async function currentViewer(): Promise<Viewer | null> {
  return getViewer(await headers());
}

/** يحوّل لصفحة الدخول إن لم توجد جلسة، ويعيد المستخدم لنفس الصفحة بعدها */
export async function requireViewer(nextPath: string): Promise<Viewer> {
  const viewer = await currentViewer();
  if (!viewer) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return viewer;
}
