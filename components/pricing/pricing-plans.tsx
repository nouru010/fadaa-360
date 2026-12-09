import Link from "next/link";
import { Armchair, CalendarCheck, Check, Monitor, QrCode, ServerCrash, Sparkles, Users } from "lucide-react";
import type { PublicPlan } from "@/lib/api-client";
import { billingLabel, billingUnit, formatPrice, planCta, planHref, spaceTypeLabel } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

const planIcon = (p: PublicPlan) =>
  p.billing === "monthly" ? QrCode : p.spaceType === "desk" ? Monitor : p.spaceType === "meeting_room" ? Users : Armchair;

/**
 * بطاقات الباقات — مكوّن واحد للصفحة الرئيسية و /pricing.
 * الأسعار والمزايا والترتيب كلها من جدول plans (تُعدَّل من /admin/plans)، لا نصوص ثابتة هنا.
 */
export function PricingPlans({ plans, failed = false }: { plans: PublicPlan[]; failed?: boolean }) {
  if (failed) {
    return (
      <Card>
        <CardContent className="text-muted-foreground flex flex-col items-center gap-3 py-12 text-center">
          <ServerCrash className="size-8" />
          <p>تعذّر تحميل الأسعار حاليًا. حدّث الصفحة بعد لحظات.</p>
        </CardContent>
      </Card>
    );
  }
  if (plans.length === 0) {
    return (
      <Card>
        <CardContent className="text-muted-foreground py-12 text-center">لا توجد باقات معروضة حاليًا.</CardContent>
      </Card>
    );
  }

  return (
    <div className={cn("grid gap-5 sm:grid-cols-2", plans.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
      {plans.map((p) => {
        const Icon = planIcon(p);
        return (
          <Card
            key={p.id}
            className={cn("relative flex flex-col", p.highlighted && "border-primary ring-primary/30 shadow-md ring-2")}
          >
            {p.highlighted && (
              <Badge className="absolute inset-x-0 -top-3 mx-auto w-fit gap-1">
                <Sparkles className="size-3.5" />
                الأكثر طلبًا
              </Badge>
            )}
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <span className="bg-primary/10 text-primary grid size-11 place-items-center rounded-lg">
                  <Icon className="size-5" />
                </span>
                <Badge variant="outline">
                  {billingLabel[p.billing]}
                  {p.spaceType ? ` · ${spaceTypeLabel[p.spaceType]}` : ""}
                </Badge>
              </div>
              <CardTitle className="pt-2 text-xl">{p.name}</CardTitle>
              {p.description && <CardDescription>{p.description}</CardDescription>}
              <p className="pt-2">
                <span className="text-3xl font-bold tabular-nums">{formatPrice(p.price)}</span>{" "}
                <span className="text-muted-foreground text-sm">{billingUnit[p.billing]}</span>
              </p>
            </CardHeader>
            <CardContent className="flex-1">
              <ul className="space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-[color:var(--success)]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button asChild className="w-full" variant={p.highlighted ? "default" : "outline"}>
                <Link href={planHref(p)}>
                  {p.billing === "monthly" ? <QrCode /> : <CalendarCheck />}
                  {planCta(p)}
                </Link>
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}

/** ملاحظة الدفع والتفعيل تحت الباقات */
export function PricingNote() {
  return (
    <p className="text-muted-foreground mt-6 text-center text-sm">
      الأسعار بالدينار الليبي. الحجز اليومي يُؤكَّد فورًا برمز QR، والاشتراك الشهري يُفعَّل عند الاستقبال بعد الدفع ويصدر لك رمز QR
      شخصي صالح طوال مدة الاشتراك.
    </p>
  );
}
