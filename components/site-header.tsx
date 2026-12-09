import Link from "next/link";
import { LogIn, UserPlus } from "lucide-react";
import type { Viewer } from "@/lib/api-client";
import { BrandIcon } from "@/components/brand-mark";
import { MainNav } from "@/components/main-nav";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

/** رأس الموقع للزوار والمشتركين — الروابط تتغيّر حسب الجلسة والدور */
export function SiteHeader({ viewer, width = "max-w-6xl" }: { viewer: Viewer | null; width?: string }) {
  return (
    <header className="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <div className={`mx-auto flex h-16 ${width} items-center gap-2 px-4`}>
        <Link href="/" className="me-2 flex shrink-0 items-center gap-2 font-bold">
          <BrandIcon />
          <span className="hidden sm:inline">فضاء 360</span>
        </Link>
        <MainNav viewer={viewer} />
        <div className="ms-auto flex shrink-0 items-center gap-1">
          {viewer ? (
            <SignOutButton />
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">
                  <LogIn />
                  <span className="hidden sm:inline">دخول</span>
                </Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">
                  <UserPlus />
                  <span className="hidden sm:inline">حساب جديد</span>
                </Link>
              </Button>
            </>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
