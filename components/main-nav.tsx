"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Viewer } from "@/lib/api-client";
import { isActive, navFor } from "@/lib/nav";
import { Button } from "@/components/ui/button";

/** روابط التنقل الرئيسية — تظهر روابط الموظفين حسب الدور بعد تسجيل الدخول */
export function MainNav({ viewer }: { viewer: Viewer | null }) {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-0.5 overflow-x-auto" aria-label="التنقل الرئيسي">
      {navFor(viewer).map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Button key={href} asChild variant={active ? "secondary" : "ghost"} size="sm">
            <Link href={href} aria-current={active ? "page" : undefined} title={label}>
              <Icon />
              <span className="hidden lg:inline">{label}</span>
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
