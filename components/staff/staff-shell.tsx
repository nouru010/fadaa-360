"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeCheck, Building2, ClipboardList, ScanLine, ShieldCheck, Tags, Users } from "lucide-react";
import { BrandIcon } from "@/components/brand-mark";
import type { Viewer } from "@/lib/api-client";
import { roleLabel } from "@/lib/roles";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const StaffContext = createContext<Viewer | null>(null);

/** الموظف الحالي — متاح لكل صفحة داخل /reception و /admin */
export function useStaff(): Viewer {
  const staff = useContext(StaffContext);
  if (!staff) throw new Error("useStaff must be used inside <StaffShell>");
  return staff;
}

/**
 * غلاف شاشات الموظفين. التحقق من الجلسة والدور يحدث على الخادم في layout.tsx
 * (قبل إرسال أي HTML)، وكل مسار API يتحقق مجددًا بنفسه.
 */
export function StaffShell({ viewer, children }: { viewer: Viewer; children: React.ReactNode }) {
  return (
    <StaffContext.Provider value={viewer}>
      <div className="min-h-dvh">
        <StaffHeader staff={viewer} />
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </div>
    </StaffContext.Provider>
  );
}

function StaffHeader({ staff }: { staff: Viewer }) {
  const pathname = usePathname();
  const links = [
    // تسجيل الحضور والتقرير للاستقبال والإدارة، وشاشات الإدارة للأدمن فقط
    { href: "/reception/check-in", label: "تسجيل الحضور", icon: ScanLine },
    { href: "/reception/attendance", label: "تقرير الحضور", icon: ClipboardList },
    { href: "/reception/subscriptions", label: "الاشتراكات", icon: BadgeCheck },
    ...(staff.role === "admin"
      ? [
          { href: "/admin/spaces", label: "المساحات", icon: Building2 },
          { href: "/admin/plans", label: "الباقات والأسعار", icon: Tags },
          { href: "/admin/users", label: "المستخدمون", icon: Users },
        ]
      : []),
  ];
  return (
    <header className="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href="/" className="me-2 flex items-center gap-2 font-bold">
          <BrandIcon />
          <span className="hidden sm:inline">فضاء 360</span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="أقسام الموظفين">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Button key={href} asChild variant={active ? "secondary" : "ghost"} size="sm">
                <Link href={href} aria-current={active ? "page" : undefined}>
                  <Icon />
                  <span className="hidden md:inline">{label}</span>
                </Link>
              </Button>
            );
          })}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <Badge variant="outline" className="hidden max-w-48 gap-1 truncate sm:inline-flex">
            <ShieldCheck className="size-3.5" />
            {staff.name} · {roleLabel[staff.role]}
          </Badge>
          <SignOutButton />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
