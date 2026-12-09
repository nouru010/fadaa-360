import type { Viewer } from "@/lib/api-client";
import { SiteHeader } from "@/components/site-header";

/** صفحات المشترك تستخدم نفس قائمة الموقع الرئيسية بعرض أضيق */
export function MemberHeader({ viewer }: { viewer: Viewer }) {
  return <SiteHeader viewer={viewer} width="max-w-4xl" />;
}
