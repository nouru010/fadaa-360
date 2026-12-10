"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CircleAlert, Hourglass, Loader2, QrCode, RefreshCw } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { formatLongDate } from "@/lib/format";
import type { PaymentOutcome } from "@/lib/payments";
import { staffFetch } from "@/lib/staff-session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** بعد صفحة البطاقات: يسأل الخادم (الذي يسأل البوابة) عن حالة الدفع ويعرضها */
export function PaymentReturn({ subscriptionId }: { subscriptionId: string }) {
  const query = useQuery({
    queryKey: ["payment-check", subscriptionId],
    queryFn: () =>
      staffFetch<{ payment: PaymentOutcome }>(`/api/subscriptions/${subscriptionId}/payments/check`, { method: "POST" }).then(
        (r) => r.payment
      ),
    // الدفع قد يُسجَّل عند البوابة بعد لحظات من العودة: نعيد السؤال كل 4 ثوانٍ لدقيقة تقريبًا
    refetchInterval: (q) => (q.state.data?.status === "pending" && q.state.dataUpdateCount < 15 ? 4000 : false),
    retry: 1,
  });

  const paid = query.data?.status === "paid";
  const sub = query.data?.subscription;
  const failed = query.isError ? (query.error instanceof ApiError ? query.error.body.message : "تعذّر التحقق من الدفع") : null;

  return (
    <Card className={paid ? "border-success/40" : undefined}>
      <CardHeader className="items-center text-center">
        <span
          className={
            paid
              ? "bg-success/10 text-success mb-2 grid size-14 place-items-center rounded-full"
              : "bg-muted text-muted-foreground mb-2 grid size-14 place-items-center rounded-full"
          }
        >
          {query.isPending ? (
            <Loader2 className="size-7 animate-spin" />
          ) : paid ? (
            <BadgeCheck className="size-8" />
          ) : failed ? (
            <CircleAlert className="size-7" />
          ) : (
            <Hourglass className="size-7" />
          )}
        </span>
        <CardTitle className="text-xl">
          {query.isPending ? "نتحقق من الدفع…" : paid ? "تم الدفع بنجاح" : failed ? "تعذّر التحقق" : "لم يصل المبلغ بعد"}
        </CardTitle>
        <CardDescription>
          {paid
            ? sub?.status === "active" && sub.endDate
              ? `فُعّل اشتراكك، ورمز QR صالح يوميًا حتى ${formatLongDate(sub.endDate)}.`
              : "استلمنا المبلغ؛ سيراجع الاستقبال حالة اشتراكك."
            : failed
              ? failed
              : query.isPending
                ? "لحظات من فضلك."
                : "إن أغلقت صفحة الدفع قبل الإتمام فلم يُخصم شيء، ويمكنك المحاولة مجددًا من «حجوزاتي»."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2">
        <Button asChild variant={paid ? "default" : "secondary"}>
          <Link href="/my-bookings">
            <QrCode />
            حجوزاتي واشتراكاتي
          </Link>
        </Button>
        {!paid && (
          <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => query.refetch()}>
            {query.isFetching ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            تحقّق مجددًا
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
