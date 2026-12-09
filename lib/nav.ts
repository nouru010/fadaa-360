import { Building2, CalendarPlus, Home, QrCode, ScanLine, Tags, UserRound, type LucideIcon } from "lucide-react";
import type { Viewer } from "@/lib/api-client";

export type NavLink = { href: string; label: string; icon: LucideIcon };

/**
 * قائمة التنقل الرئيسية حسب الصلاحية:
 * الزوار: الرئيسية + الأسعار + الحجز + من أنا · المشترك: + حجوزاتي · الاستقبال: + الاستقبال · الأدمن: + لوحة الإدارة
 * (الإخفاء هنا للواجهة فقط؛ الحماية الفعلية في الخادم عبر requireRole و requireStaff)
 */
export function navFor(viewer: Viewer | null): NavLink[] {
  const links: NavLink[] = [
    { href: "/", label: "الرئيسية", icon: Home },
    { href: "/pricing", label: "الأسعار", icon: Tags },
    { href: "/book", label: "المساحات والحجز", icon: CalendarPlus },
    { href: "/about", label: "من أنا", icon: UserRound },
  ];
  if (viewer) links.push({ href: "/my-bookings", label: "حجوزاتي", icon: QrCode });
  if (viewer?.role === "reception" || viewer?.role === "admin")
    links.push({ href: "/reception", label: "الاستقبال", icon: ScanLine });
  if (viewer?.role === "admin") links.push({ href: "/admin", label: "لوحة الإدارة", icon: Building2 });
  return links;
}

/** الرابط نشط إن طابق المسار أو كان قسمًا منه (/admin يشمل /admin/spaces) */
export const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
