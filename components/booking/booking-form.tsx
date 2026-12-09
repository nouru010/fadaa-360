"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CircleAlert, CircleCheck, Clock, Loader2, QrCode, RotateCcw, ServerCrash, Tags, Users } from "lucide-react";
import { ApiError, apiFetch, type Booking, type PublicPlan, type PublicSpace, type Viewer } from "@/lib/api-client";
import { billingUnit, formatPrice, spaceTypeLabel } from "@/lib/pricing";
import { availableSlots, CLOSING_HOUR, formatSlot, OPENING_HOUR } from "@/lib/hours";
import { staffFetch } from "@/lib/staff-session";
import { BookingQr } from "@/components/booking/booking-qr";
import { addDays, todayInLibya } from "@/lib/dates";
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
  customerPhone: string;
  bookingDate: string;
  startTime: string;
  notes: string;
};
type Field = keyof FormValues | "planId";


const dateFormatter = new Intl.DateTimeFormat("ar-LY", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const formatDate = (iso: string) => dateFormatter.format(new Date(`${iso}T00:00:00Z`));

export function BookingForm({
  viewer,
  initialSpaceId = "",
  plan = null,
  planMissing = false,
}: {
  viewer: Viewer;
  initialSpaceId?: string;
  /** الباقة اليومية المختارة من صفحة الأسعار (تحصر المساحات بنوعها وتُحفظ مع الحجز) */
  plan?: PublicPlan | null;
  /** ?plan= لباقة غير موجودة أو معطّلة */
  planMissing?: boolean;
}) {
  const queryClient = useQueryClient();
  const today = todayInLibya();
  // بعد آخر فترة اليوم (19:30) لا أوقات متاحة اليوم: نبدأ من الغد بدل نموذج لا يمكن إرساله
  const firstBookableDate = availableSlots(today, today).length > 0 ? today : addDays(today, 1);
  // الاسم من الحساب افتراضيًا، والبريد من الحساب دائمًا (يضبطه الخادم)
  const emptyForm: FormValues = {
    spaceId: initialSpaceId,
    customerName: viewer.name,
    customerPhone: "",
    bookingDate: firstBookableDate,
    startTime: "",
    notes: "",
  };
  const [values, setValues] = useState<FormValues>(emptyForm);
  // أخطاء الحقول القادمة من الخادم (400)؛ تُمسح لكل حقل عند تعديله
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});

  // المساحات مع المقاعد المتبقية في التاريخ المختار (تتحدّث عند تغيير التاريخ)
  const dateForQuery = /^\d{4}-\d{2}-\d{2}$/.test(values.bookingDate) && values.bookingDate >= today ? values.bookingDate : today;
  const spacesQuery = useQuery({
    queryKey: ["spaces", dateForQuery],
    queryFn: () => apiFetch<{ spaces: PublicSpace[] }>(`/api/spaces?date=${dateForQuery}`).then((r) => r.spaces),
    placeholderData: (prev) => prev,
  });
  const slots = availableSlots(values.bookingDate, today);

  const mutation = useMutation({
    mutationFn: (input: FormValues) =>
      staffFetch<{ booking: Booking }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          ...input,
          planId: plan?.id,
          notes: input.notes || undefined,
          customerPhone: input.customerPhone || undefined,
        }),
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-bookings"] });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
    },
  });

  const update = (field: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const value = e.target.value;
    setValues((v) => {
      const next = { ...v, [field]: value };
      // تغيير التاريخ قد يجعل الوقت المختار ماضيًا (اليوم): نفرغه
      if (field === "bookingDate" && next.startTime && !availableSlots(value, today).includes(next.startTime)) next.startTime = "";
      return next;
    });
    if (fieldErrors[field]) setFieldErrors(({ [field]: _removed, ...rest }) => rest);
    // تعديل المساحة أو التاريخ بعد تنبيه الامتلاء يعني محاولة جديدة: أخفِ التنبيه
    if (mutation.isError && (field === "spaceId" || field === "bookingDate" || field === "startTime")) mutation.reset();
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
          <CardDescription>أبرز رمز QR هذا عند الاستقبال يوم الحجز لتسجيل حضورك في ثوانٍ.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <BookingQr qrToken={b.qrToken} code={b.code} bookingDate={b.bookingDate} startTime={b.startTime} spaceName={b.spaceName} />
          <dl className="divide-y rounded-lg border text-sm">
            {[
              ["المساحة", b.spaceName],
              ...(b.planName ? [["الباقة", `${b.planName}${b.priceAtBooking != null ? ` · ${formatPrice(b.priceAtBooking)}` : ""}`]] : []),
              ["التاريخ", formatDate(b.bookingDate)],
              ...(b.startTime ? [["الوقت", formatSlot(b.startTime)]] : []),
              ["الاسم", b.customerName],
              ...(b.notes ? [["ملاحظات", b.notes]] : []),
              ["البريد", b.customerEmail],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-end font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground text-center text-xs">تجد الرمز دائمًا في صفحة «حجوزاتي».</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button asChild variant="secondary">
              <Link href="/my-bookings">
                <QrCode />
                حجوزاتي
              </Link>
            </Button>
            <Button variant="outline" onClick={startOver}>
              <RotateCcw />
              حجز جديد
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const error = mutation.error instanceof ApiError ? mutation.error : null;
  // باقة لنوع مساحة محدد: نعرض المساحات المطابقة فقط
  const availableSpaces = spacesQuery.data?.filter((s) => !plan?.spaceType || s.type === plan.spaceType);
  const selectedSpace = availableSpaces?.find((s) => s.id === values.spaceId);
  const busy = mutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <CalendarCheck className="text-primary size-5" />
          احجز مساحتك
        </CardTitle>
        <CardDescription>اختر المساحة والتاريخ ووقت الوصول، وسنؤكد حجزك فورًا مع رمز QR.</CardDescription>
      </CardHeader>
      <CardContent>
        {/* noValidate: التحقق المرجعي على الخادم (Zod)، وأخطاؤه تُعرض بجانب كل حقل */}
        <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={busy}>
          <FormStatus error={error} onRetry={() => mutation.mutate(values)} busy={busy} />

          {plan ? (
            <div className="bg-primary/5 border-primary/30 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              <div className="flex items-center gap-2">
                <Tags className="text-primary size-4" />
                <span>
                  الباقة: <strong>{plan.name}</strong> · {formatPrice(plan.price)} {billingUnit[plan.billing]}
                  {plan.spaceType ? ` · ${spaceTypeLabel[plan.spaceType]} فقط` : ""}
                </span>
              </div>
              <Link href="/pricing" className="text-primary text-xs underline">
                تغيير الباقة
              </Link>
              {fieldErrors.planId && (
                <p className="text-destructive w-full text-sm" role="alert">
                  {fieldErrors.planId}
                </p>
              )}
            </div>
          ) : planMissing ? (
            <Alert variant="warning">
              <CircleAlert />
              <AlertTitle>الباقة المختارة لم تعد متاحة</AlertTitle>
              <AlertDescription>
                <p>
                  يمكنك متابعة الحجز بدون باقة، أو <Link href="/pricing" className="underline">اختيار باقة أخرى</Link>.
                </p>
              </AlertDescription>
            </Alert>
          ) : null}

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
              {availableSpaces?.map((s) => (
                <option key={s.id} value={s.id} disabled={s.remaining === 0 && s.id !== values.spaceId}>
                  {s.name} · {spaceTypeLabel[s.type]} · {s.remaining === 0 ? "ممتلئة" : `متبقٍ ${s.remaining}`}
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
                {selectedSpace.remaining === 0
                  ? "ممتلئة في هذا التاريخ — اختر تاريخًا آخر"
                  : `متبقٍ ${selectedSpace.remaining} من ${selectedSpace.capacity} مقعدًا في ${dateForQuery === today ? "اليوم" : formatDate(dateForQuery)}`}
              </p>
            )}
          </FieldRow>

          <FieldRow id="bookingDate" label="تاريخ الحجز" error={fieldErrors.bookingDate}>
            <Input
              id="bookingDate"
              type="date"
              dir="ltr"
              className="text-end"
              min={today}
              value={values.bookingDate}
              onChange={update("bookingDate")}
              disabled={busy}
              aria-invalid={!!fieldErrors.bookingDate}
              aria-describedby={fieldErrors.bookingDate ? "bookingDate-error" : undefined}
            />
          </FieldRow>

          <FieldRow id="startTime" label="وقت الوصول" error={fieldErrors.startTime}>
            <NativeSelect
              id="startTime"
              value={values.startTime}
              onChange={update("startTime")}
              disabled={busy || slots.length === 0}
              aria-invalid={!!fieldErrors.startTime}
              aria-describedby={fieldErrors.startTime ? "startTime-error" : "startTime-hint"}
            >
              <option value="">{slots.length === 0 ? "انتهت ساعات العمل لهذا اليوم" : "اختر الوقت"}</option>
              {slots.map((t) => (
                <option key={t} value={t}>
                  {formatSlot(t)}
                </option>
              ))}
            </NativeSelect>
            {!fieldErrors.startTime && (
              <p id="startTime-hint" className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <Clock className="size-3.5" />
                ساعات العمل {formatSlot(`${String(OPENING_HOUR).padStart(2, "0")}:00`)} – {formatSlot(`${CLOSING_HOUR}:00`)}. مقعدك محجوز لليوم كاملًا.
              </p>
            )}
          </FieldRow>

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
/** الحقول التي تعرض خطأها بجانبها في النموذج؛ أي حقل آخر يُعرض في التنبيه العلوي */
const FORM_FIELDS = new Set<string>(["planId", "spaceId", "customerName", "customerPhone", "bookingDate", "startTime", "notes"]);

function FormStatus({ error, onRetry, busy }: { error: ApiError | null; onRetry: () => void; busy: boolean }) {
  if (!error) return null;

  // 400 بأخطاء حقول: تنبيه علوي دائمًا حتى لا يبدو الزر وكأنه لم يفعل شيئًا
  if (error.status === 400 && error.body.fieldErrors) {
    const other = Object.entries(error.body.fieldErrors)
      .filter(([k, m]) => !FORM_FIELDS.has(k) && m?.[0])
      .map(([, m]) => m![0]);
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>لم يُسجَّل الحجز — راجع البيانات</AlertTitle>
        <AlertDescription>
          {other.length > 0 ? (
            <ul className="list-inside list-disc">
              {other.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : (
            <p>صحّح الحقول المعلَّمة باللون الأحمر ثم اضغط «تأكيد الحجز» مجددًا.</p>
          )}
        </AlertDescription>
      </Alert>
    );
  }

  if (error.status === 409 && error.body.error === "SPACE_FULL") {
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

  if (error.status === 401) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>انتهت جلستك</AlertTitle>
        <AlertDescription>
          <p>
            سجّل الدخول من جديد ثم أعد الحجز.{" "}
            <Link href="/login?next=%2Fbook" className="font-medium underline">
              تسجيل الدخول
            </Link>
          </p>
        </AlertDescription>
      </Alert>
    );
  }

  // 403 / 409 أخرى / 429 / 4xx: رسالة الخادم نفسها (عربية وموجّهة للمستخدم)
  if (error.status >= 400 && error.status < 500) {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>{error.status === 429 ? "محاولات كثيرة" : "تعذّر إتمام الحجز"}</AlertTitle>
        <AlertDescription>
          <p>{error.status === 429 ? "انتظر دقيقة ثم حاول مجددًا." : error.body.message}</p>
        </AlertDescription>
      </Alert>
    );
  }

  // 500 / 503 / انقطاع الشبكة / انتهاء المهلة: رسالة آمنة + إعادة المحاولة + رقم المرجع
  const unavailable = error.status === 503 || error.status === 0;
  return (
    <Alert variant="destructive">
      <ServerCrash />
      <AlertTitle>{unavailable ? "الخدمة غير متاحة مؤقتًا" : "تعذّر إتمام الحجز"}</AlertTitle>
      <AlertDescription>
        <p>
          {error.status === 0
            ? `${error.body.message}. بياناتك محفوظة في النموذج.`
            : unavailable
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
