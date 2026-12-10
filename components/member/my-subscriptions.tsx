"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ChevronDown, Hourglass, QrCode, Tags } from "lucide-react";
import type { MySubscription, OnlinePayment, SubscriptionState } from "@/lib/api-client";
import { formatLongDate } from "@/lib/format";
import { formatPrice } from "@/lib/pricing";
import { staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { BookingQr } from "@/components/booking/booking-qr";
import { PaymentPanel } from "@/components/payment/payment-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const stateBadge: Record<SubscriptionState, { label: string; variant: "success" | "warning" | "outline" }> = {
  active: { label: "مفعّل", variant: "success" },
  pending: { label: "بانتظار التفعيل", variant: "warning" },
  expired: { label: "منتهٍ", variant: "outline" },
  cancelled: { label: "ملغى", variant: "outline" },
};

/** اشتراكات المستخدم الشهرية ورمز QR لكل منها (أعلى صفحة «حجوزاتي») */
export function MySubscriptions() {
  const query = useQuery({
    queryKey: ["my-subscriptions"],
    queryFn: () => staffFetch<{ today: string; onlinePayment: OnlinePayment; subscriptions: MySubscription[] }>("/api/me/subscriptions"),
    refetchOnWindowFocus: true,
  });

  if (query.isPending) return <div className="bg-muted h-20 animate-pulse rounded-xl" />;
  if (query.isError) return null; // الحجوزات تبقى ظاهرة؛ لا نحجبها بخطأ الاشتراكات

  const subs = query.data.subscriptions;
  if (subs.length === 0) {
    return (
      <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-4 text-sm">
        <span className="text-muted-foreground flex items-center gap-2">
          <Tags className="size-4" />
          لا يوجد لديك اشتراك شهري. الاشتراك يمنحك دخولًا يوميًا برمز QR واحد.
        </span>
        <Button asChild size="sm" variant="outline">
          <Link href="/pricing">الأسعار والباقات</Link>
        </Button>
      </div>
    );
  }

  return (
    <section className="space-y-3">
      <h2 className="text-muted-foreground text-sm font-semibold">اشتراكاتي ({subs.length})</h2>
      <ul className="space-y-3">
        {subs.map((s, i) => (
          <SubscriptionItem
            key={s.id}
            sub={s}
            onlinePayment={query.data.onlinePayment}
            defaultOpen={i === 0 && (s.state === "active" || s.state === "pending")}
          />
        ))}
      </ul>
    </section>
  );
}

function SubscriptionItem({
  sub: s,
  onlinePayment,
  defaultOpen,
}: {
  sub: MySubscription;
  onlinePayment: OnlinePayment;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const usable = s.state === "active" || s.state === "pending";
  const badge = stateBadge[s.state];

  return (
    <li className={cn("bg-card rounded-xl border", !usable && "opacity-75", s.state === "active" && "border-success/40")}>
      <button
        type="button"
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-4 text-start"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        disabled={!usable}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{s.planName}</span>
            <Badge variant="outline" className="font-mono" dir="ltr">
              #{s.code}
            </Badge>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </div>
          <div className="text-muted-foreground mt-1 text-sm">
            {s.startDate && s.endDate
              ? `من ${formatLongDate(s.startDate)} إلى ${formatLongDate(s.endDate)}`
              : `${formatPrice(s.price)} · ${onlinePayment ? "ادفع إلكترونيًا أو عند الاستقبال" : "يُدفع عند الاستقبال"}`}
          </div>
        </div>
        {usable && (
          <span className="text-primary flex items-center gap-1 text-sm font-medium">
            <QrCode className="size-4" />
            رمز QR
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </span>
        )}
      </button>

      {open && usable && (
        <div className="space-y-4 border-t p-4">
          <BookingQr
            kind="subscription"
            qrToken={s.qrToken}
            code={s.code}
            bookingDate={s.startDate ?? s.createdAt.slice(0, 10)}
            spaceName={s.planName}
            caption={s.startDate && s.endDate ? `${s.startDate} → ${s.endDate}` : s.planName}
          />
          <p className="text-muted-foreground flex items-center justify-center gap-1.5 text-center text-sm">
            {s.state === "active" ? (
              <>
                <BadgeCheck className="size-4 text-success" />
                أبرز هذا الرمز عند الاستقبال كل يوم حتى {formatLongDate(s.endDate!)}.
              </>
            ) : (
              <>
                <Hourglass className="size-4 text-warning" />
                {onlinePayment
                  ? "ادفع إلكترونيًا أدناه ليُفعَّل الرمز فورًا، أو عند الاستقبال؛ قبل ذلك يُرفض عند المسح."
                  : `ادفع ${formatPrice(s.price)} عند الاستقبال ليُفعَّل الرمز؛ قبل ذلك يُرفض عند المسح.`}
              </>
            )}
          </p>
          {s.state === "pending" && onlinePayment && <PaymentPanel subscriptionId={s.id} amount={s.price} test={onlinePayment.test} />}
        </div>
      )}
    </li>
  );
}
