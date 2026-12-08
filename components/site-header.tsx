"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarPlus, Menu, UserRound, X } from "lucide-react";
import { BrandIcon } from "@/components/brand-mark";
import { meta } from "@/data/prd";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "@/components/sidebar-nav";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <header className="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="فتح قائمة الأقسام"
            onClick={() => setOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
          <a href="#overview" className="flex items-center gap-2 font-bold">
            <BrandIcon />
            <span>{meta.productName}</span>
          </a>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            وثيقة متطلبات المنتج · الإصدار {meta.version}
          </Badge>
          <div className="ms-auto flex items-center gap-2">
            <Badge variant="warning" className="hidden md:inline-flex">{meta.status}</Badge>
            <Button asChild variant="ghost" size="sm">
              <Link href="/about" aria-label="عنّي — سيرتي الذاتية">
                <UserRound />
                <span className="hidden sm:inline">عنّي</span>
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/book">
                <CalendarPlus />
                احجز مساحة
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="قائمة الأقسام">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="bg-background absolute inset-y-0 start-0 w-72 border-e p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-bold">{meta.productName}</span>
              <Button variant="ghost" size="icon" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}>
                <X className="size-5" />
              </Button>
            </div>
            <SidebarNav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
