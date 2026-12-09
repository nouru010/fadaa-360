import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, QrCode } from "lucide-react";
import { currentViewer } from "@/lib/server-session";
import { listActivePlans } from "@/server/plans";
import { PricingNote, PricingPlans } from "@/components/pricing/pricing-plans";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "أسعار الاشتراكات | فضاء 360",
  description: "أسعار الاشتراك اليومي والشهري والمكاتب وغرف الاجتماعات في فضاء 360 — بنغازي.",
};

// الأسعار من قاعدة البيانات عند كل طلب: تعديل الأدمن يظهر فورًا
export const dynamic = "force-dynamic";

export default async function PricingPage() {
  const [viewer, result] = await Promise.all([
    currentViewer().catch(() => null),
    listActivePlans()
      .then((plans) => ({ plans, failed: false }))
      .catch((err) => {
        console.error("pricing: failed to load plans", err);
        return { plans: [], failed: true };
      }),
  ]);

  return (
    <div className="min-h-dvh">
      <SiteHeader viewer={viewer} />
      <main className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <h1 className="text-3xl font-bold md:text-4xl">أسعار الاشتراكات</h1>
          <p className="text-muted-foreground mt-3 text-lg">
            اختر الباقة التي تناسبك: احجز ليوم واحد، أو اشترك شهريًا بدخول غير محدود ورمز QR شخصي.
          </p>
        </div>
        <PricingPlans plans={result.plans} failed={result.failed} />
        <PricingNote />
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button asChild variant="outline">
            <Link href="/book">
              <CalendarPlus />
              احجز مساحة مباشرة
            </Link>
          </Button>
          {viewer && (
            <Button asChild variant="ghost">
              <Link href="/my-bookings">
                <QrCode />
                حجوزاتي واشتراكاتي
              </Link>
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
