import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Orbit } from "lucide-react";
import { BookingForm } from "@/components/booking/booking-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "احجز مساحة | فضاء 360",
  description: "احجز مكتبًا أو مقعدًا أو غرفة اجتماعات في فضاء 360 — تنمية 360 بنغازي",
};

export default function BookPage() {
  return (
    <div className="min-h-dvh">
      <header className="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2 font-bold">
            <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
              <Orbit className="size-5" />
            </span>
            فضاء 360
          </Link>
          <div className="ms-auto flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/">
                <ArrowRight />
                وثيقة المتطلبات
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-10">
        <BookingForm />
      </main>
    </div>
  );
}
