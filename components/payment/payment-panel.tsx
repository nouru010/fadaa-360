"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CircleAlert, CreditCard, FlaskConical, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { PROVIDER_ORDER, providerInfo, providerLogo, type PaymentOutcome, type PaymentProvider, type StartedPayment } from "@/lib/payments";
import { formatLongDate } from "@/lib/format";
import { formatPrice } from "@/lib/pricing";
import { staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Field = "provider" | "userIdentifier" | "birthyear" | "otp";

/**
 * الدفع الإلكتروني لاشتراك معلّق عبر «دفع» (Dafa):
 * اختيار الطريقة ← (البطاقات المصرفية: تحويل لصفحة الدفع الآمنة) أو (المحافظ: رمز OTP) ← تفعيل.
 * التفعيل يقرره الخادم فقط بعد سؤال البوابة؛ الواجهة تعرض النتيجة.
 */
export function PaymentPanel({ subscriptionId, amount, test }: { subscriptionId: string; amount: number; test: boolean }) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState<PaymentProvider>("moamalat");
  const [userIdentifier, setUserIdentifier] = useState("");
  const [birthyear, setBirthyear] = useState("");
  const [otp, setOtp] = useState("");
  const [started, setStarted] = useState<StartedPayment | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const info = providerInfo[provider];

  const mapErrors = (err: unknown) => {
    if (err instanceof ApiError && err.status === 400 && err.body.fieldErrors) {
      const mapped: Partial<Record<Field, string>> = {};
      for (const [k, m] of Object.entries(err.body.fieldErrors)) if (m?.[0]) mapped[k as Field] = m[0];
      setFieldErrors(mapped);
    }
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["my-subscriptions"] });

  const start = useMutation({
    mutationFn: () =>
      staffFetch<{ payment: StartedPayment }>(`/api/subscriptions/${subscriptionId}/payments`, {
        method: "POST",
        body: JSON.stringify({
          provider,
          userIdentifier: info.identifier === "none" ? undefined : userIdentifier,
          birthyear: info.needsBirthyear ? birthyear : undefined,
        }),
      }).then((r) => r.payment),
    onMutate: () => setFieldErrors({}),
    onError: (err) => {
      mapErrors(err);
      if (err instanceof ApiError && err.status === 409) refresh();
    },
    onSuccess: (p) => {
      if (p.paymentPageUrl) {
        // البطاقات المصرفية: لا OTP هنا، العميل يدفع في صفحة البوابة الآمنة
        setRedirecting(true);
        window.location.assign(p.paymentPageUrl);
        return;
      }
      setStarted(p);
    },
  });

  const confirm = useMutation({
    mutationFn: () =>
      staffFetch<{ payment: PaymentOutcome }>(`/api/payments/${started!.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({ otp }),
      }).then((r) => r.payment),
    onMutate: () => setFieldErrors({}),
    onError: mapErrors,
    onSuccess: (o) => {
      if (o.status === "paid") refresh();
    },
  });

  const check = useMutation({
    mutationFn: () =>
      staffFetch<{ payment: PaymentOutcome }>(`/api/subscriptions/${subscriptionId}/payments/check`, { method: "POST" }).then(
        (r) => r.payment
      ),
    onSuccess: (o) => {
      if (o.status === "paid") refresh();
    },
  });

  const outcome = confirm.data ?? check.data;
  if (outcome?.status === "paid") return <PaidNotice outcome={outcome} />;

  const busy = start.isPending || confirm.isPending || redirecting;
  const error = [start.error, confirm.error, check.error].find((e) => e instanceof ApiError && !(e.status === 400 && e.body.fieldErrors)) as
    | ApiError
    | undefined;
  const stillPending = (confirm.data ?? check.data)?.status === "pending";

  return (
    <div className="bg-card space-y-4 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <CreditCard className="text-primary size-5" />
          ادفع الآن إلكترونيًا · {formatPrice(amount)}
        </h3>
        <span className="text-muted-foreground flex items-center gap-1 text-xs">
          <ShieldCheck className="size-3.5" />
          عبر بوابة «دفع»
        </span>
      </div>

      {test && (
        <Alert variant="warning">
          <FlaskConical />
          <AlertTitle>وضع تجريبي: لا يُخصم أي مال</AlertTitle>
          <AlertDescription>
            <p>
              رمز التحقق <span dir="ltr" className="font-mono">111111</span> ينجح و<span dir="ltr" className="font-mono">222222</span>{" "}
              يُرفض. البطاقات: <span dir="ltr" className="font-mono">6394984349023404</span> · <span dir="ltr">11/28</span> · OTP{" "}
              <span dir="ltr" className="font-mono">111111</span>.
            </p>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant={error.status === 503 || error.status === 0 ? "warning" : "destructive"}>
          <CircleAlert />
          <AlertTitle>{error.body.message}</AlertTitle>
        </Alert>
      )}

      {!started ? (
        <form
          noValidate
          className="space-y-4"
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) start.mutate();
          }}
        >
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="mb-2 text-sm font-medium">طريقة الدفع</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PROVIDER_ORDER.map((key) => (
                <label
                  key={key}
                  className={cn(
                    "hover:bg-accent flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
                    provider === key && "border-primary bg-primary/5 ring-primary/30 ring-1"
                  )}
                >
                  <input
                    type="radio"
                    name="provider"
                    value={key}
                    className="accent-primary size-4"
                    checked={provider === key}
                    onChange={() => {
                      setProvider(key);
                      setFieldErrors({});
                    }}
                  />
                  {/* خلفية بيضاء ثابتة: الشعارات ملوّنة على أبيض ولا تُقرأ في الوضع الداكن */}
                  <span className="grid h-8 w-14 shrink-0 place-items-center rounded-md bg-white p-1 ring-1 ring-black/5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- SVG ثابت صغير، لا حاجة لتحسين الصور */}
                    <img src={providerLogo(key)} alt="" className="max-h-full max-w-full object-contain" loading="lazy" decoding="async" />
                  </span>
                  {providerInfo[key].label}
                </label>
              ))}
            </div>
            {fieldErrors.provider && <FieldError text={fieldErrors.provider} />}
          </fieldset>

          {info.identifier !== "none" && (
            <div className="space-y-2">
              <Label htmlFor="pay-identifier" className={fieldErrors.userIdentifier ? "text-destructive" : undefined}>
                {info.identifier === "phone" ? "رقم الهاتف المسجّل في الخدمة" : "رقم البطاقة"}
              </Label>
              <Input
                id="pay-identifier"
                dir="ltr"
                className="text-end"
                inputMode={info.identifier === "phone" ? "tel" : "numeric"}
                autoComplete={info.identifier === "phone" ? "tel" : "off"}
                placeholder={info.identifier === "phone" ? "091 234 5678" : ""}
                value={userIdentifier}
                onChange={(e) => setUserIdentifier(e.target.value)}
                disabled={busy}
                aria-invalid={!!fieldErrors.userIdentifier}
              />
              {fieldErrors.userIdentifier && <FieldError text={fieldErrors.userIdentifier} />}
            </div>
          )}

          {info.needsBirthyear && (
            <div className="space-y-2">
              <Label htmlFor="pay-birthyear" className={fieldErrors.birthyear ? "text-destructive" : undefined}>
                سنة الميلاد
              </Label>
              <Input
                id="pay-birthyear"
                dir="ltr"
                className="text-end"
                inputMode="numeric"
                placeholder="1995"
                maxLength={4}
                value={birthyear}
                onChange={(e) => setBirthyear(e.target.value)}
                disabled={busy}
                aria-invalid={!!fieldErrors.birthyear}
              />
              {fieldErrors.birthyear && <FieldError text={fieldErrors.birthyear} />}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="animate-spin" />
                {redirecting ? "جارٍ تحويلك لصفحة الدفع الآمنة…" : "جارٍ بدء الدفع…"}
              </>
            ) : info.identifier === "none" ? (
              "المتابعة إلى صفحة الدفع الآمنة"
            ) : (
              "أرسل رمز التحقق"
            )}
          </Button>
        </form>
      ) : (
        <form
          noValidate
          className="space-y-4"
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) confirm.mutate();
          }}
        >
          <p className="text-muted-foreground text-sm">
            أرسلت «{providerInfo[started.provider].label}» رمز تحقق إلى هاتفك. أدخله لإتمام دفع {formatPrice(started.amount)}.
          </p>
          <div className="space-y-2">
            <Label htmlFor="pay-otp" className={fieldErrors.otp ? "text-destructive" : undefined}>
              رمز التحقق (OTP)
            </Label>
            <Input
              id="pay-otp"
              dir="ltr"
              className="text-center font-mono text-lg tracking-widest"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              disabled={busy}
              aria-invalid={!!fieldErrors.otp}
              autoFocus
            />
            {fieldErrors.otp && <FieldError text={fieldErrors.otp} />}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" disabled={busy}>
              {confirm.isPending ? <Loader2 className="animate-spin" /> : <BadgeCheck />}
              تأكيد الدفع
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setStarted(null);
                setOtp("");
                confirm.reset();
              }}
            >
              طريقة أخرى
            </Button>
          </div>
        </form>
      )}

      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
        <span>{stillPending ? "لم يصل المبلغ بعد. إن أكملت الدفع للتو، انتظر لحظات ثم تحقّق مجددًا." : "دفعت في صفحة البطاقات؟"}</span>
        <Button type="button" size="sm" variant="ghost" disabled={check.isPending} onClick={() => check.mutate()}>
          {check.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          تحقّق من الدفع
        </Button>
      </div>
    </div>
  );
}

function PaidNotice({ outcome }: { outcome: PaymentOutcome }) {
  const s = outcome.subscription;
  return (
    <Alert variant="success">
      <BadgeCheck />
      <AlertTitle>تم الدفع{s.status === "active" ? " وفُعّل اشتراكك" : ""}</AlertTitle>
      <AlertDescription>
        {s.status === "active" && s.endDate ? (
          <p>رمز QR صالح للدخول يوميًا حتى {formatLongDate(s.endDate)}.</p>
        ) : (
          <p>استلمنا المبلغ؛ سيراجع الاستقبال حالة اشتراكك.</p>
        )}
      </AlertDescription>
    </Alert>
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
