"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Clock, Hourglass, Loader2, QrCode, RotateCcw, ServerCrash } from "lucide-react";
import { ApiError, type MySubscription, type OnlinePayment, type PublicPlan, type Viewer } from "@/lib/api-client";
import { billingUnit, formatPrice } from "@/lib/pricing";
import { staffFetch } from "@/lib/staff-session";
import { BookingQr } from "@/components/booking/booking-qr";
import { PaymentPanel } from "@/components/payment/payment-panel";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Values = { customerName: string; customerPhone: string };
type Field = keyof Values;

/**
 * طلب اشتراك شهري: يُحفظ في قاعدة البيانات «بانتظار التفعيل» مع رمز QR خاص بالمشترك.
 * الرمز يُرفض في الاستقبال حتى يُدفع: إلكترونيًا عبر «دفع» (يُفعَّل تلقائيًا) أو عند الاستقبال.
 */
export function SubscribeForm({ viewer, plan, onlinePayment }: { viewer: Viewer; plan: PublicPlan; onlinePayment: OnlinePayment }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Values>({ customerName: viewer.name, customerPhone: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});

  const mutation = useMutation({
    mutationFn: (v: Values) =>
      staffFetch<{ subscription: MySubscription }>("/api/subscriptions", {
        method: "POST",
        body: JSON.stringify({ planId: plan.id, customerName: v.customerName, customerPhone: v.customerPhone || undefined }),
      }).then((r) => r.subscription),
    onMutate: () => setFieldErrors({}),
    onError: (err) => {
      if (err instanceof ApiError && err.status === 400 && err.body.fieldErrors) {
        const mapped: Partial<Record<Field, string>> = {};
        for (const [k, m] of Object.entries(err.body.fieldErrors)) if (m?.[0]) mapped[k as Field] = m[0];
        setFieldErrors(mapped);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-subscriptions"] }),
  });

  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValues((v) => ({ ...v, [k]: value }));
    if (fieldErrors[k]) setFieldErrors(({ [k]: _removed, ...rest }) => rest);
  };

  // ---------- 201: الطلب محفوظ + QR (بانتظار التفعيل) ----------
  if (mutation.isSuccess) {
    const s = mutation.data;
    return (
      <Card className="border-warning/40">
        <CardHeader className="items-center text-center">
          <span className="mb-2 grid size-14 place-items-center rounded-full bg-warning/15 text-warning">
            <Hourglass className="size-8" />
          </span>
          <CardTitle className="text-xl">تم استلام طلب اشتراكك</CardTitle>
          <CardDescription>
            {onlinePayment
              ? `ادفع قيمة الاشتراك (${formatPrice(s.price)}) إلكترونيًا الآن ليُفعَّل رمزك فورًا، أو عند الاستقبال. قبل التفعيل يُرفض الرمز عند المسح.`
              : `ادفع قيمة الاشتراك (${formatPrice(s.price)}) عند الاستقبال ليُفعَّل رمزك. قبل التفعيل يُرفض الرمز عند المسح.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {onlinePayment && <PaymentPanel subscriptionId={s.id} amount={s.price} test={onlinePayment.test} />}
          <BookingQr
            kind="subscription"
            qrToken={s.qrToken}
            code={s.code}
            bookingDate={s.createdAt.slice(0, 10)}
            spaceName={s.planName}
            caption={s.planName}
          />
          <Alert variant="warning">
            <Clock />
            <AlertTitle>الحالة: بانتظار التفعيل</AlertTitle>
            <AlertDescription>
              <p>
                {onlinePayment ? "بعد الدفع الإلكتروني يُفعَّل اشتراكك تلقائيًا، أو يفعّله الموظف عند الدفع نقدًا،" : "بعد الدفع يفعّل الموظف اشتراكك"}{" "}
                لمدة 30 يومًا تبدأ من يوم التفعيل، ويصبح نفس الرمز صالحًا للدخول يوميًا.
              </p>
            </AlertDescription>
          </Alert>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button asChild variant="secondary">
              <Link href="/my-bookings">
                <QrCode />
                حجوزاتي واشتراكاتي
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/pricing">الأسعار</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const error = mutation.error instanceof ApiError ? mutation.error : null;
  const busy = mutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <QrCode className="text-primary size-5" />
          الاشتراك في «{plan.name}»
        </CardTitle>
        <CardDescription>
          {formatPrice(plan.price)} {billingUnit[plan.billing]} · {onlinePayment ? "ادفع إلكترونيًا أو عند الاستقبال" : "الدفع عند الاستقبال"}، ويصدر لك
          رمز QR شخصي فور الطلب.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {plan.features.length > 0 && (
          <ul className="bg-muted/40 grid gap-2 rounded-lg p-4 text-sm sm:grid-cols-2">
            {plan.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success" />
                {f}
              </li>
            ))}
          </ul>
        )}

        <form
          noValidate
          className="space-y-5"
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) mutation.mutate(values);
          }}
        >
          {error && !(error.status === 400 && error.body.fieldErrors) && <SubscribeError error={error} onRetry={() => mutation.mutate(values)} />}

          <div className="space-y-2">
            <Label htmlFor="customerName" className={fieldErrors.customerName ? "text-destructive" : undefined}>
              الاسم الكامل
            </Label>
            <Input
              id="customerName"
              autoComplete="name"
              value={values.customerName}
              onChange={set("customerName")}
              disabled={busy}
              aria-invalid={!!fieldErrors.customerName}
            />
            {fieldErrors.customerName && <FieldError text={fieldErrors.customerName} />}
          </div>
          <div className="space-y-2">
            <Label htmlFor="customerPhone" className={fieldErrors.customerPhone ? "text-destructive" : undefined}>
              رقم الهاتف (اختياري)
            </Label>
            <Input
              id="customerPhone"
              type="tel"
              dir="ltr"
              className="text-end"
              inputMode="tel"
              autoComplete="tel"
              placeholder="091 234 5678"
              value={values.customerPhone}
              onChange={set("customerPhone")}
              disabled={busy}
              aria-invalid={!!fieldErrors.customerPhone}
            />
            {fieldErrors.customerPhone && <FieldError text={fieldErrors.customerPhone} />}
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="animate-spin" />
                جارٍ إرسال الطلب…
              </>
            ) : (
              "اطلب الاشتراك واحصل على رمز QR"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function FieldError({ text }: { text: string }) {
  return (
    <p className="text-destructive flex items-center gap-1.5 text-sm" role="alert">
      <CircleAlert className="size-3.5 shrink-0" />
      {text}
    </p>
  );
}

function SubscribeError({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  if (error.status === 409 && error.body.error === "SUBSCRIPTION_EXISTS") {
    return (
      <Alert variant="warning">
        <CircleAlert />
        <AlertTitle>{error.body.message}</AlertTitle>
        <AlertDescription>
          <p>
            تجد رمز اشتراكك الحالي في <Link href="/my-bookings" className="underline">حجوزاتي</Link>.
          </p>
        </AlertDescription>
      </Alert>
    );
  }
  if (error.status === 404) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>الباقة لم تعد متاحة</AlertTitle>
        <AlertDescription>
          <p>
            اختر باقة أخرى من <Link href="/pricing" className="underline">صفحة الأسعار</Link>.
          </p>
        </AlertDescription>
      </Alert>
    );
  }
  const unavailable = error.status === 503 || error.status === 0;
  return (
    <Alert variant="destructive">
      <ServerCrash />
      <AlertTitle>{unavailable ? "الخدمة غير متاحة مؤقتًا" : "تعذّر إرسال الطلب"}</AlertTitle>
      <AlertDescription>
        <Button type="button" size="sm" variant="outline" className="mt-1" onClick={onRetry}>
          <RotateCcw />
          إعادة المحاولة
        </Button>
      </AlertDescription>
    </Alert>
  );
}
