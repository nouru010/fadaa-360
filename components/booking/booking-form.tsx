"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CircleAlert, CircleCheck, Loader2, RotateCcw, ServerCrash, Users } from "lucide-react";
import { ApiError, apiFetch, type Booking, type Space } from "@/lib/api-client";
import { todayInLibya } from "@/lib/dates";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

type FormValues = {
  spaceId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  bookingDate: string;
  notes: string;
};
type Field = keyof FormValues;

const emptyForm: FormValues = { spaceId: "", customerName: "", customerEmail: "", customerPhone: "", bookingDate: "", notes: "" };

const spaceTypeLabel: Record<Space["type"], string> = {
  desk: "مكتب",
  seat: "مقعد مشترك",
  meeting_room: "غرفة اجتماعات",
};

const dateFormatter = new Intl.DateTimeFormat("ar-LY", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const formatDate = (iso: string) => dateFormatter.format(new Date(`${iso}T00:00:00Z`));

export function BookingForm() {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<FormValues>(emptyForm);
  // أخطاء الحقول القادمة من الخادم (400)؛ تُمسح لكل حقل عند تعديله
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});

  const spacesQuery = useQuery({
    queryKey: ["spaces"],
    queryFn: () => apiFetch<{ spaces: Space[] }>("/api/spaces").then((r) => r.spaces),
  });

  const mutation = useMutation({
    mutationFn: (input: FormValues) =>
      apiFetch<{ booking: Booking }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({ ...input, notes: input.notes || undefined, customerPhone: input.customerPhone || undefined }),
      }).then((r) => r.booking),
    onMutate: () => setFieldErrors({}),
    onError: (err) => {
      if (err instanceof ApiError && err.status === 400 && err.body.fieldErrors) {
        const mapped: Partial<Record<Field, string>> = {};
        for (const [key, messages] of Object.entries(err.body.fieldErrors)) {
          if (messages?.[0]) mapped[key as Field] = messages[0];
        }
        setFieldErrors(mapped);
      }
      // المساحة اختفت أو عُطّلت: حدّث القائمة
      if (err instanceof ApiError && err.status === 404) {
        queryClient.invalidateQueries({ queryKey: ["spaces"] });
      }
    },
  });

  const update = (field: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (fieldErrors[field]) setFieldErrors(({ [field]: _removed, ...rest }) => rest);
    // تعديل المساحة أو التاريخ بعد تنبيه الامتلاء يعني محاولة جديدة: أخفِ التنبيه
    if (mutation.isError && (field === "spaceId" || field === "bookingDate")) mutation.reset();
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mutation.isPending) return;
    mutation.mutate(values);
  };

  const startOver = () => {
    mutation.reset();
    setValues(emptyForm);
    setFieldErrors({});
  };

  // ---------- 201: تأكيد الحجز ----------
  if (mutation.isSuccess) {
    const b = mutation.data;
    return (
      <Card className="border-success/40">
        <CardHeader className="items-center text-center">
          <span className="bg-success/15 text-[color:var(--success)] mb-2 grid size-14 place-items-center rounded-full">
            <CircleCheck className="size-8" />
          </span>
          <CardTitle className="text-xl">تم تأكيد حجزك بنجاح</CardTitle>
          <CardDescription>أرسلنا التفاصيل إلى {b.customerEmail}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <dl className="divide-y rounded-lg border text-sm">
            {[
              ["المساحة", b.spaceName],
              ["التاريخ", formatDate(b.bookingDate)],
              ["الاسم", b.customerName],
              ...(b.notes ? [["ملاحظات", b.notes]] : []),
              ["رقم الحجز", b.id.slice(0, 8).toUpperCase()],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-end font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <Button className="w-full" variant="outline" onClick={startOver}>
            <RotateCcw />
            حجز جديد
          </Button>
        </CardContent>
      </Card>
    );
  }

  const error = mutation.error instanceof ApiError ? mutation.error : null;
  const selectedSpace = spacesQuery.data?.find((s) => s.id === values.spaceId);
  const busy = mutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <CalendarCheck className="text-primary size-5" />
          احجز مساحتك
        </CardTitle>
        <CardDescription>اختر المساحة والتاريخ، وسنؤكد حجزك فورًا.</CardDescription>
      </CardHeader>
      <CardContent>
        {/* noValidate: التحقق المرجعي على الخادم (Zod)، وأخطاؤه تُعرض بجانب كل حقل */}
        <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={busy}>
          <FormStatus error={error} onRetry={() => mutation.mutate(values)} busy={busy} />

          <FieldRow id="spaceId" label="المساحة" error={fieldErrors.spaceId}>
            <NativeSelect
              id="spaceId"
              value={values.spaceId}
              onChange={update("spaceId")}
              disabled={busy || spacesQuery.isPending}
              aria-invalid={!!fieldErrors.spaceId}
              aria-describedby={fieldErrors.spaceId ? "spaceId-error" : undefined}
            >
              <option value="">{spacesQuery.isPending ? "جارٍ تحميل المساحات…" : "اختر مساحة"}</option>
              {spacesQuery.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {spaceTypeLabel[s.type]}
                </option>
              ))}
            </NativeSelect>
            {spacesQuery.isError && (
              <p className="text-destructive text-sm">
                تعذّر تحميل المساحات.{" "}
                <button type="button" className="underline" onClick={() => spacesQuery.refetch()}>
                  إعادة المحاولة
                </button>
              </p>
            )}
            {selectedSpace && (
              <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Users className="size-3.5" />
                السعة اليومية: {selectedSpace.capacity} {selectedSpace.capacity <= 10 ? "أشخاص" : "شخصًا"}
              </p>
            )}
          </FieldRow>

          <FieldRow id="bookingDate" label="تاريخ الحجز" error={fieldErrors.bookingDate}>
            <Input
              id="bookingDate"
              type="date"
              dir="ltr"
              className="text-end"
              min={todayInLibya()}
              value={values.bookingDate}
              onChange={update("bookingDate")}
              disabled={busy}
              aria-invalid={!!fieldErrors.bookingDate}
              aria-describedby={fieldErrors.bookingDate ? "bookingDate-error" : undefined}
            />
          </FieldRow>

          <div className="grid gap-5 sm:grid-cols-2">
            <FieldRow id="customerName" label="الاسم الكامل" error={fieldErrors.customerName}>
              <Input
                id="customerName"
                autoComplete="name"
                placeholder="مثال: سارة علي"
                value={values.customerName}
                onChange={update("customerName")}
                disabled={busy}
                aria-invalid={!!fieldErrors.customerName}
                aria-describedby={fieldErrors.customerName ? "customerName-error" : undefined}
              />
            </FieldRow>
            <FieldRow id="customerEmail" label="البريد الإلكتروني" error={fieldErrors.customerEmail}>
              <Input
                id="customerEmail"
                type="email"
                dir="ltr"
                className="text-end"
                autoComplete="email"
                placeholder="name@example.com"
                value={values.customerEmail}
                onChange={update("customerEmail")}
                disabled={busy}
                aria-invalid={!!fieldErrors.customerEmail}
                aria-describedby={fieldErrors.customerEmail ? "customerEmail-error" : undefined}
              />
            </FieldRow>
          </div>

          <FieldRow id="customerPhone" label="رقم الهاتف (اختياري)" error={fieldErrors.customerPhone}>
            <Input
              id="customerPhone"
              type="tel"
              dir="ltr"
              className="text-end"
              autoComplete="tel"
              inputMode="tel"
              placeholder="091 234 5678"
              value={values.customerPhone}
              onChange={update("customerPhone")}
              disabled={busy}
              aria-invalid={!!fieldErrors.customerPhone}
              aria-describedby={fieldErrors.customerPhone ? "customerPhone-error" : "customerPhone-hint"}
            />
            {!fieldErrors.customerPhone && (
              <p id="customerPhone-hint" className="text-muted-foreground text-xs">
                يساعد موظف الاستقبال على إيجاد حجزك بسرعة عند وصولك.
              </p>
            )}
          </FieldRow>

          <FieldRow id="notes" label="ملاحظات (اختياري)" error={fieldErrors.notes}>
            <Textarea
              id="notes"
              maxLength={600}
              placeholder="مثال: أحتاج شاشة عرض"
              value={values.notes}
              onChange={update("notes")}
              disabled={busy}
              aria-invalid={!!fieldErrors.notes}
              aria-describedby={fieldErrors.notes ? "notes-error" : undefined}
            />
            <p className="text-muted-foreground text-end text-xs tabular-nums">{values.notes.length} / 500</p>
          </FieldRow>

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="animate-spin" />
                جارٍ تأكيد الحجز…
              </>
            ) : (
              "تأكيد الحجز"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function FieldRow({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className={error ? "text-destructive" : undefined}>
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-destructive flex items-center gap-1.5 text-sm" role="alert">
          <CircleAlert className="size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

/** تنبيه أعلى النموذج حسب رمز الحالة. أخطاء 400 تظهر بجانب الحقول، لا هنا. */
function FormStatus({ error, onRetry, busy }: { error: ApiError | null; onRetry: () => void; busy: boolean }) {
  if (!error || (error.status === 400 && error.body.fieldErrors)) return null;

  if (error.status === 409) {
    return (
      <Alert variant="warning">
        <CircleAlert />
        <AlertTitle>المساحة ممتلئة في هذا التاريخ</AlertTitle>
        <AlertDescription>
          <p>
            اكتمل عدد الحجوزات ({error.body.booked} من {error.body.capacity}). اختر تاريخًا آخر أو مساحة أخرى. لم يُسجَّل أي حجز
            باسمك.
          </p>
        </AlertDescription>
      </Alert>
    );
  }

  if (error.status === 404) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>المساحة لم تعد متاحة</AlertTitle>
        <AlertDescription>
          <p>حدّثنا قائمة المساحات، اختر مساحة أخرى من فضلك.</p>
        </AlertDescription>
      </Alert>
    );
  }

  // 500 / 503 / انقطاع الشبكة / أي رد آخر: رسالة عامة وآمنة فقط
  const unavailable = error.status === 503 || error.status === 0;
  return (
    <Alert variant="destructive">
      <ServerCrash />
      <AlertTitle>{unavailable ? "الخدمة غير متاحة مؤقتًا" : "تعذّر إتمام الحجز"}</AlertTitle>
      <AlertDescription>
        <p>
          {unavailable
            ? "لم نتمكن من الوصول إلى الخادم. بياناتك محفوظة في النموذج، حاول بعد لحظات."
            : "حدث خطأ غير متوقع من جهتنا ولم يُسجَّل الحجز. حاول مرة أخرى بعد قليل."}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <Button type="button" size="sm" variant="outline" onClick={onRetry} disabled={busy}>
            <RotateCcw />
            إعادة المحاولة
          </Button>
          {error.body.requestId && (
            <span className="text-muted-foreground text-xs">
              رقم المرجع للدعم: <span dir="ltr" className="font-mono">{error.body.requestId}</span>
            </span>
          )}
        </div>
      </AlertDescription>
    </Alert>
  );
}
