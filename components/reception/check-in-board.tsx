"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, CircleAlert, CircleCheck, Clock, Info, Loader2, Phone, QrCode, RefreshCw, Search, ServerCrash, UserCheck, X } from "lucide-react";
import { ApiError, type AttendanceRecord, type AttendanceResponse, type CheckInResult } from "@/lib/api-client";
import { todayInLibya } from "@/lib/dates";
import { formatLongDate, formatPhone, formatTime, matchesBooking } from "@/lib/format";
import { formatSlot } from "@/lib/hours";
import { QrScanner } from "@/components/reception/qr-scanner";
import { attendanceKey, staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Filter = "all" | "pending" | "present";
type Feedback = { kind: "success" | "info" | "error"; title: string; detail?: string };
type Method = "qr" | "manual";
// بالحجز (البحث اليدوي في قائمة اليوم) أو بالرمز (مسح الكاميرا / إدخال الرمز) — الخادم يتحقق في الحالتين
type CheckInVars =
  | { by: "booking"; bookingId: string; method: Method; name?: string }
  | { by: "code"; code: string; method: Method; name?: undefined };

/** يحدّث سجل الحجز والملخص في ذاكرة TanStack Query فورًا دون انتظار إعادة الجلب */
function withCheckIn(data: AttendanceResponse, bookingId: string, checkedInAt: string, checkedInBy: string, method: Method | null) {
  const records = data.records.map((r) => (r.bookingId === bookingId ? { ...r, checkedInAt, checkedInBy, method } : r));
  const checkedIn = records.filter((r) => r.checkedInAt).length;
  const viaQr = records.filter((r) => r.method === "qr").length;
  return { ...data, records, summary: { ...data.summary, total: records.length, checkedIn, remaining: records.length - checkedIn, viaQr } };
}

/** أسباب الرفض التي تعني «غير مشترك أو الكود غير صالح» */
const REJECT_REASONS: Record<string, (b: ApiError["body"]) => string> = {
  INVALID_QR: () => "الرمز غير موجود في نظام فضاء 360",
  NOT_A_MEMBER: () => "الرمز غير مرتبط بحساب مشترك",
  SUBSCRIPTION_INACTIVE: () => "الاشتراك بانتظار التفعيل — يُفعَّل من «الاشتراكات» بعد الدفع",
  SUBSCRIPTION_CANCELLED: () => "الاشتراك ملغى",
  SUBSCRIPTION_EXPIRED: (b) => (b.endDate ? `انتهى الاشتراك في ${formatLongDate(b.endDate)}` : "الاشتراك منتهٍ"),
};

/** صوت قصير عند المسح (WebAudio، بلا ملفات): نغمة عالية للنجاح ومنخفضة للرفض */
function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.value = 0.08;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.12 : 0.3));
    osc.onended = () => ctx.close();
    navigator.vibrate?.(ok ? 80 : [60, 60, 60]);
  } catch {
    // لا صوت متاح: النتيجة ظاهرة على الشاشة على أي حال
  }
}

/**
 * تسجيل الحضور عبر POST /api/check-ins — مشترك بين زر البحث اليدوي وماسح QR.
 * الخادم يمنع التكرار (قفل الصف + UNIQUE)، وهنا نحوّل كل رد لرسالة واضحة للموظف.
 */
function useCheckIn(date: string, onDone: (fb: Feedback, method: Method) => void) {
  const queryClient = useQueryClient();
  const key = attendanceKey(date);
  return useMutation({
    mutationFn: (vars: CheckInVars) =>
      staffFetch<{ checkIn: CheckInResult }>(vars.by === "code" ? "/api/check-ins/scan" : "/api/check-ins", {
        method: "POST",
        body: JSON.stringify(
          vars.by === "code" ? { code: vars.code, method: vars.method } : { bookingId: vars.bookingId, method: vars.method }
        ),
      }).then((res) => res.checkIn),
    onSuccess: (c, vars) => {
      if (c.kind === "subscription") {
        // مشترك شهري مفعّل وضمن فترته: حضور اليوم سُجّل (يظهر في قسم المشتركين بعد إعادة الجلب)
        onDone(
          {
            kind: "success",
            title: `✅ مشترك صالح — تم تسجيل حضور ${c.customerName}`,
            detail: [
              c.memberName !== c.customerName ? `الحساب: ${c.memberName}` : null,
              c.customerPhone ? formatPhone(c.customerPhone) : null,
              `${c.planName} ساري حتى ${formatLongDate(c.endDate)}`,
              `سُجّل ${formatTime(c.checkedInAt)}`,
              `اشتراك #${c.code}`,
            ]
              .filter(Boolean)
              .join(" · "),
          },
          vars.method
        );
        return;
      }
      queryClient.setQueryData<AttendanceResponse>(
        key,
        (old) => old && withCheckIn(old, c.bookingId, c.checkedInAt, c.checkedInBy, c.method)
      );
      onDone(
        {
          kind: "success",
          title: `✅ مشترك صالح — تم تسجيل حضور ${c.customerName}`,
          detail: [
            c.memberName !== c.customerName ? `الحساب: ${c.memberName}` : null,
            c.customerPhone ? formatPhone(c.customerPhone) : null,
            c.spaceName,
            c.startTime ? `موعده ${formatSlot(c.startTime)}` : null,
            `سُجّل ${formatTime(c.checkedInAt)}`,
            `حجز #${c.code}`,
          ]
            .filter(Boolean)
            .join(" · "),
        },
        vars.method
      );
    },
    onError: (err, vars) => {
      if (!(err instanceof ApiError)) return;
      const name = err.body.customerName ?? vars.name ?? "";
      if (err.status === 409 && err.body.error === "ALREADY_CHECKED_IN" && err.body.checkedInAt) {
        // سجّله موظف آخر (أو مسح سابق) قبل لحظات: نعرض الحالة الحقيقية بدل الخطأ
        queryClient.setQueryData<AttendanceResponse>(
          key,
          (old) =>
            old && withCheckIn(old, err.body.bookingId ?? (vars.by === "booking" ? vars.bookingId : ""), err.body.checkedInAt!, err.body.checkedInBy ?? "", null)
        );
        onDone(
          {
            kind: "info",
            title: err.body.message,
            detail: `${err.body.spaceName ? `${err.body.spaceName} · ` : err.body.planName ? `${err.body.planName} · ` : ""}الساعة ${formatTime(err.body.checkedInAt)} بواسطة ${err.body.checkedInBy}`,
          },
          vars.method
        );
        return;
      }
      if (err.status === 401) return; // الجلسة انتهت: تحويل تلقائي لصفحة الدخول
      const reason = REJECT_REASONS[err.body.error];
      if (reason) {
        // رمز غير موجود، أو لا يخص مشتركًا، أو اشتراك غير مفعّل/منتهٍ/ملغى: رفض واضح للموظف
        onDone(
          {
            kind: "error",
            title: "⛔ مرفوض: غير مشترك أو الكود غير صالح",
            detail: [
              err.body.customerName ? `${err.body.customerName}${err.body.planName ? ` · ${err.body.planName}` : ""}` : null,
              reason(err.body),
              "لا تسمح بالدخول بهذا الرمز.",
            ]
              .filter(Boolean)
              .join(" · "),
          },
          vars.method
        );
        return;
      }
      const message =
        err.status === 404
          ? err.body.message
          : err.status === 409
            ? err.body.error === "NOT_TODAY" && err.body.bookingDate
              ? `${err.body.message}: ${formatLongDate(err.body.bookingDate)}${err.body.spaceName ? ` · ${err.body.spaceName}` : ""}`
              : err.body.message
            : err.status === 0 || err.status === 503
              ? "الخدمة غير متاحة مؤقتًا، لم يُسجَّل الحضور. حاول بعد لحظات."
              : "حدث خطأ غير متوقع ولم يُسجَّل الحضور. حاول مرة أخرى.";
      onDone({ kind: "error", title: name ? `تعذّر تسجيل حضور ${name}` : "تعذّر تسجيل الحضور", detail: message }, vars.method);
    },
    // مزامنة الصفحتين (الحضور والتقرير) مع الخادم في كل الأحوال
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["attendance"] }),
  });
}

export function CheckInBoard() {
  const today = todayInLibya();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [scanFeedback, setScanFeedback] = useState<Feedback | null>(null);
  const [scannerOpen, setScannerOpen] = useState(true);

  const onDone = (fb: Feedback, method: Method) => {
    if (method === "qr") {
      setScanFeedback(fb);
      beep(fb.kind === "success");
      return;
    }
    setFeedback(fb);
    if (fb.kind !== "error") {
      setSearch("");
      searchRef.current?.focus();
    }
  };
  const scan = useCheckIn(today, onDone);

  const onScan = (text: string) => {
    // يُرسل النص كما قُرئ: الخادم وحده يقرّر إن كان رمز مشترك صالحًا
    scan.mutate({ by: "code", code: text, method: "qr" });
  };

  const query = useQuery({
    queryKey: attendanceKey(today),
    queryFn: () => staffFetch<AttendanceResponse>(`/api/attendance?date=${today}`),
    // موظف آخر قد يسجّل من جهاز ثانٍ: نحدّث كل 30 ثانية وعند العودة للتبويب
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const visible = useMemo(() => {
    const records = query.data?.records ?? [];
    return records
      .filter((r) => matchesBooking(r, search))
      .filter((r) => (filter === "pending" ? !r.checkedInAt : filter === "present" ? !!r.checkedInAt : true))
      // من لم يحضر أولًا: هو ما يبحث عنه الاستقبال غالبًا
      .sort((a, b) => Number(!!a.checkedInAt) - Number(!!b.checkedInAt));
  }, [query.data, search, filter]);

  const summary = query.data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">تسجيل الحضور</h1>
          <p className="text-muted-foreground mt-1 text-sm">حجوزات اليوم · {formatLongDate(today)}</p>
        </div>
        <div className="flex gap-2 text-sm">
          <Stat label="الحجوزات" value={summary?.total} />
          <Stat label="تم تسجيل الحضور" value={summary?.checkedIn} tone="success" />
          <Stat label="بانتظار الوصول" value={summary?.remaining} tone="warning" />
        </div>
      </div>

      <Card>
        <button
          type="button"
          className="flex w-full items-center gap-2 px-6 py-4 text-start font-semibold"
          onClick={() => setScannerOpen((o) => !o)}
          aria-expanded={scannerOpen}
        >
          <QrCode className="text-primary size-5" />
          مسح رمز QR
          <span className="text-muted-foreground text-xs font-normal">يسجّل الحضور فور قراءة رمز المشترك</span>
          <ChevronDown className={cn("ms-auto size-4 transition-transform", scannerOpen && "rotate-180")} />
        </button>
        {scannerOpen && (
          <CardContent className="grid gap-6 border-t pt-6 md:grid-cols-2 md:items-start">
            <div className="space-y-3">
              <QrScanner onScan={onScan} paused={scan.isPending} />
              <CodeEntry pending={scan.isPending} onSubmit={(code) => scan.mutate({ by: "code", code, method: "manual" })} />
            </div>
            <div aria-live="assertive" className="space-y-3">
              {scan.isPending ? (
                <div className="text-muted-foreground flex items-center gap-2 rounded-lg border p-4 text-sm">
                  <Loader2 className="size-4 animate-spin" />
                  جارٍ التحقق من الحجز…
                </div>
              ) : scanFeedback ? (
                <FeedbackAlert feedback={scanFeedback} onClose={() => setScanFeedback(null)} large />
              ) : (
                <div className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm leading-relaxed">
                  ستظهر هنا نتيجة كل مسح فورًا: ✅ مشترك صالح وتم التسجيل، ⚠️ مسجَّل مسبقًا، ❌ حجز ملغى / ليس لليوم، أو ⛔ الرمز غير صالح أو غير مشترك.
                  <br />
                  إن تعذّر المسح، ابحث يدويًا بالاسم أو الهاتف أو رمز الحجز أدناه.
                </div>
              )}
            </div>
          </CardContent>
        )}
      </Card>

      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2" />
        <Input
          ref={searchRef}
          autoFocus
          type="search"
          inputMode="search"
          placeholder="ابحث بالاسم أو رقم الهاتف أو رمز الحجز…"
          aria-label="بحث في حجوزات اليوم"
          className="h-12 ps-11 pe-11 text-base"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground absolute end-3 top-1/2 -translate-y-1/2"
            aria-label="مسح البحث"
            onClick={() => {
              setSearch("");
              searchRef.current?.focus();
            }}
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-muted inline-flex rounded-lg p-1 text-sm" role="tablist" aria-label="تصفية الحجوزات">
          {(
            [
              ["all", "الكل", summary?.total],
              ["pending", "بانتظار الوصول", summary?.remaining],
              ["present", "تم تسجيل الحضور", summary?.checkedIn],
            ] as const
          ).map(([key, label, n]) => (
            <button
              key={key}
              role="tab"
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors",
                filter === key ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label} <span className="tabular-nums opacity-70">({n ?? "–"})</span>
            </button>
          ))}
        </div>
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
          {query.isFetching ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          يتحدث تلقائيًا كل 30 ثانية
        </span>
      </div>

      <div aria-live="polite">{feedback && <FeedbackAlert feedback={feedback} onClose={() => setFeedback(null)} />}</div>

      {query.isPending ? (
        <div className="space-y-3" aria-label="جارٍ تحميل الحجوزات">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="bg-muted h-20 animate-pulse rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive">
          <ServerCrash />
          <AlertTitle>تعذّر تحميل حجوزات اليوم</AlertTitle>
          <AlertDescription>
            <Button size="sm" variant="outline" className="mt-1" onClick={() => query.refetch()}>
              إعادة المحاولة
            </Button>
          </AlertDescription>
        </Alert>
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center">
            {query.data.records.length === 0
              ? "لا توجد حجوزات مؤكدة اليوم."
              : search
                ? `لا نتائج لـ «${search}». جرّب جزءًا من الاسم أو آخر أرقام الهاتف أو أول خانات رمز الحجز.`
                : filter === "pending"
                  ? "حضر الجميع 🎉"
                  : "لم يُسجَّل أي حضور بعد."}
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {visible.map((r) => (
            <CheckInRow key={r.bookingId} record={r} date={today} onDone={onDone} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CheckInRow({
  record: r,
  date,
  onDone,
}: {
  record: AttendanceRecord;
  date: string;
  onDone: (fb: Feedback, method: Method) => void;
}) {
  const mutation = useCheckIn(date, onDone);

  const present = !!r.checkedInAt;

  return (
    <li
      className={cn(
        "bg-card flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border p-4 transition-colors",
        present && "bg-muted/40"
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{r.customerName}</span>
          <Badge variant="outline" className="font-mono" dir="ltr">
            #{r.code}
          </Badge>
          {!present && (
            <Badge variant="warning">
              <Clock />
              بانتظار الوصول
            </Badge>
          )}
        </div>
        <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span>{r.spaceName}</span>
          {r.startTime && (
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" />
              {formatSlot(r.startTime)}
            </span>
          )}
          {r.customerPhone && (
            <span className="flex items-center gap-1">
              <Phone className="size-3.5" />
              <span dir="ltr">{formatPhone(r.customerPhone)}</span>
            </span>
          )}
        </div>
      </div>

      {present ? (
        <div className="flex min-w-0 max-w-full flex-col items-end gap-1">
          <Badge variant="success" className="gap-1.5 px-3 py-1.5 text-sm">
            <CircleCheck className="size-4" />
            تم تسجيل الحضور · {formatTime(r.checkedInAt!)}
            {r.method === "qr" && <QrCode className="size-3.5" aria-label="عبر QR" />}
          </Badge>
          {r.checkedInBy && (
            <span className="text-muted-foreground max-w-full text-xs break-all">
              بواسطة <span dir="ltr">{r.checkedInBy}</span>
            </span>
          )}
        </div>
      ) : (
        <Button onClick={() => mutation.mutate({ by: "booking", bookingId: r.bookingId, method: "manual", name: r.customerName })} disabled={mutation.isPending} className="min-w-36">
          {mutation.isPending ? (
            <>
              <Loader2 className="animate-spin" />
              جارٍ التسجيل…
            </>
          ) : (
            <>
              <UserCheck />
              تسجيل الحضور
            </>
          )}
        </Button>
      )}
    </li>
  );
}

function Stat({ label, value, tone }: { label: string; value?: number; tone?: "success" | "warning" }) {
  return (
    <div className="bg-card min-w-20 rounded-lg border px-3 py-2 text-center">
      <div
        className={cn(
          "text-xl font-bold tabular-nums",
          tone === "success" && "text-[color:var(--success)]",
          tone === "warning" && "text-[color:var(--warning)]"
        )}
      >
        {value ?? "–"}
      </div>
      <div className="text-muted-foreground text-xs">{label}</div>
    </div>
  );
}

/** إدخال الرمز بدون كاميرا: لصق نص الرمز أو ماسح USB (يكتب الرمز ثم Enter) */
function CodeEntry({ pending, onSubmit }: { pending: boolean; onSubmit: (code: string) => void }) {
  const [code, setCode] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = code.trim();
        if (!v) return;
        onSubmit(v);
        setCode("");
      }}
    >
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="أو أدخل/الصق رمز QR هنا (ماسح USB)…"
        aria-label="إدخال رمز QR يدويًا"
        dir="ltr"
        autoComplete="off"
        spellCheck={false}
        className="font-mono text-sm"
      />
      <Button type="submit" variant="secondary" disabled={pending || !code.trim()}>
        تحقق
      </Button>
    </form>
  );
}

function FeedbackAlert({ feedback, onClose, large }: { feedback: Feedback; onClose: () => void; large?: boolean }) {
  const Icon = feedback.kind === "success" ? CircleCheck : feedback.kind === "info" ? Info : CircleAlert;
  const variant = feedback.kind === "success" ? "success" : feedback.kind === "info" ? "warning" : "destructive";
  return (
    <Alert variant={variant} className={cn("relative pe-10", large && "py-5 [&>svg]:size-6")}>
      <Icon />
      <AlertTitle className={cn(large && "text-lg")}>{feedback.title}</AlertTitle>
      {feedback.detail && (
        <AlertDescription>
          <p>{feedback.detail}</p>
        </AlertDescription>
      )}
      <button type="button" onClick={onClose} aria-label="إغلاق" className="absolute end-3 top-3 opacity-60 hover:opacity-100">
        <X className="size-4" />
      </button>
    </Alert>
  );
}
