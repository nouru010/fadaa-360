"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, ChevronDown, CircleCheck, Loader2, QrCode, ServerCrash, XCircle } from "lucide-react";
import { ApiError, type MyBooking } from "@/lib/api-client";
import { formatLongDate, formatTime } from "@/lib/format";
import { formatSlot } from "@/lib/hours";
import { staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { BookingQr } from "@/components/booking/booking-qr";
import { MySubscriptions } from "@/components/member/my-subscriptions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Response = { today: string; bookings: MyBooking[] };

export function MyBookings() {
  const query = useQuery({
    queryKey: ["my-bookings"],
    queryFn: () => staffFetch<Response>("/api/me/bookings"),
    refetchOnWindowFocus: true,
  });

  if (query.isPending) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="bg-muted h-24 animate-pulse rounded-xl" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <Alert variant="destructive">
        <ServerCrash />
        <AlertTitle>تعذّر تحميل حجوزاتك</AlertTitle>
        <AlertDescription>
          <Button size="sm" variant="outline" className="mt-1" onClick={() => query.refetch()}>
            إعادة المحاولة
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { today, bookings } = query.data;
  const upcoming = bookings.filter((b) => b.status === "confirmed" && b.bookingDate >= today).reverse();
  const past = bookings.filter((b) => !(b.status === "confirmed" && b.bookingDate >= today));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">حجوزاتي</h1>
          <p className="text-muted-foreground mt-1 text-sm">افتح الحجز لعرض رمز QR وأبرزه عند الاستقبال.</p>
        </div>
        <Button asChild>
          <Link href="/book">
            <CalendarPlus />
            حجز جديد
          </Link>
        </Button>
      </div>

      <MySubscriptions />

      <section className="space-y-3">
        <h2 className="text-muted-foreground text-sm font-semibold">القادمة ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <Card>
            <CardContent className="text-muted-foreground py-10 text-center">لا توجد حجوزات قادمة.</CardContent>
          </Card>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((b) => (
              <BookingItem key={b.id} booking={b} today={today} defaultOpen={b.bookingDate === today && !b.checkedInAt} />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-muted-foreground text-sm font-semibold">السابقة والملغاة ({past.length})</h2>
          <ul className="space-y-3">
            {past.map((b) => (
              <BookingItem key={b.id} booking={b} today={today} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BookingItem({ booking: b, today, defaultOpen = false }: { booking: MyBooking; today: string; defaultOpen?: boolean }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(defaultOpen);
  const [confirming, setConfirming] = useState(false);
  const isUpcoming = b.status === "confirmed" && b.bookingDate >= today;
  const canCancel = isUpcoming && !b.checkedInAt;

  const cancel = useMutation({
    mutationFn: () => staffFetch(`/api/me/bookings/${b.id}/cancel`, { method: "POST" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["my-bookings"] }),
  });
  const cancelError = cancel.error instanceof ApiError ? cancel.error.body.message : cancel.error ? "تعذّر الإلغاء" : null;

  return (
    <li className={cn("bg-card rounded-xl border", !isUpcoming && "opacity-75")}>
      <button
        type="button"
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-4 text-start"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        disabled={b.status === "cancelled"}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{b.spaceName}</span>
            <Badge variant="outline" className="font-mono" dir="ltr">
              #{b.code}
            </Badge>
            {b.bookingDate === today && isUpcoming && <Badge variant="secondary">اليوم</Badge>}
            {b.planName && <Badge variant="outline">{b.planName}</Badge>}
          </div>
          <div className="text-muted-foreground mt-1 text-sm">
            {formatLongDate(b.bookingDate)}
            {b.startTime && ` · ${formatSlot(b.startTime)}`}
          </div>
        </div>
        {b.status === "cancelled" ? (
          <Badge variant="outline" className="text-muted-foreground">
            <XCircle />
            ملغى
          </Badge>
        ) : b.checkedInAt ? (
          <Badge variant="success">
            <CircleCheck />
            حضرت · {formatTime(b.checkedInAt)}
          </Badge>
        ) : isUpcoming ? (
          <span className="text-primary flex items-center gap-1 text-sm font-medium">
            <QrCode className="size-4" />
            رمز QR
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </span>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            لم تحضر
          </Badge>
        )}
      </button>

      {open && b.status === "confirmed" && (
        <div className="space-y-4 border-t p-4">
          {b.checkedInAt ? (
            <p className="text-muted-foreground text-center text-sm">سُجّل حضورك لهذا الحجز، لا حاجة للرمز بعد الآن.</p>
          ) : isUpcoming ? (
            <BookingQr qrToken={b.qrToken} code={b.code} bookingDate={b.bookingDate} startTime={b.startTime} spaceName={b.spaceName} />
          ) : (
            <p className="text-muted-foreground text-center text-sm">انتهى تاريخ هذا الحجز.</p>
          )}
          {b.notes && <p className="text-muted-foreground text-sm">ملاحظات: {b.notes}</p>}
          {canCancel && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {cancelError && <p className="text-destructive w-full text-center text-sm">{cancelError}</p>}
              {confirming ? (
                <>
                  <span className="text-sm">إلغاء هذا الحجز نهائيًا؟</span>
                  <Button size="sm" variant="destructive" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
                    {cancel.isPending && <Loader2 className="animate-spin" />}
                    نعم، ألغِ الحجز
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={cancel.isPending}>
                    تراجع
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirming(true)}>
                  <XCircle />
                  إلغاء الحجز
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
