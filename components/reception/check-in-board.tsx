"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, ClipboardList, Clock, Info, Loader2, Phone, RefreshCw, Search, ServerCrash, UserCheck, X } from "lucide-react";
import { ApiError, type AttendanceRecord, type AttendanceResponse, type CheckInResult } from "@/lib/api-client";
import { todayInLibya } from "@/lib/dates";
import { formatLongDate, formatPhone, formatTime, matchesBooking } from "@/lib/format";
import { attendanceKey, staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { useStaff } from "@/components/staff/staff-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Filter = "all" | "pending" | "present";
type Feedback = { kind: "success" | "info" | "error"; title: string; detail?: string };

/** يحدّث سجل الحجز والملخص في ذاكرة TanStack Query فورًا دون انتظار إعادة الجلب */
function withCheckIn(data: AttendanceResponse, bookingId: string, checkedInAt: string, checkedInBy: string) {
  const records = data.records.map((r) => (r.bookingId === bookingId ? { ...r, checkedInAt, checkedInBy } : r));
  const checkedIn = records.filter((r) => r.checkedInAt).length;
  return { ...data, records, summary: { total: records.length, checkedIn, remaining: records.length - checkedIn } };
}

export function CheckInBoard() {
  const staff = useStaff();
  const today = todayInLibya();
  const searchRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [feedback, setFeedback] = useState<Feedback | null>(null);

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

  if (staff.role !== "reception") {
    return (
      <Alert variant="warning">
        <Info />
        <AlertTitle>تسجيل الحضور لموظفي الاستقبال فقط</AlertTitle>
        <AlertDescription>
          <p>يمكنك متابعة الحضور من صفحة تقرير الحضور.</p>
          <Button asChild size="sm" variant="outline" className="mt-2">
            <Link href="/reception/attendance">
              <ClipboardList />
              فتح تقرير الحضور
            </Link>
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const summary = query.data?.summary;
  const onDone = (fb: Feedback, clearSearch: boolean) => {
    setFeedback(fb);
    if (clearSearch) {
      setSearch("");
      searchRef.current?.focus();
    }
  };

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
  onDone: (fb: Feedback, clearSearch: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const key = attendanceKey(date);

  const mutation = useMutation({
    mutationFn: () =>
      staffFetch<{ checkIn: CheckInResult }>("/api/check-ins", {
        method: "POST",
        body: JSON.stringify({ bookingId: r.bookingId }),
      }).then((res) => res.checkIn),
    onSuccess: (c) => {
      queryClient.setQueryData<AttendanceResponse>(key, (old) => old && withCheckIn(old, c.bookingId, c.checkedInAt, c.checkedInBy));
      onDone({ kind: "success", title: `تم تسجيل حضور ${c.customerName}`, detail: `الساعة ${formatTime(c.checkedInAt)} · رمز ${c.code}` }, true);
    },
    onError: (err) => {
      if (!(err instanceof ApiError)) return;
      if (err.status === 409 && err.body.error === "ALREADY_CHECKED_IN" && err.body.checkedInAt) {
        // سجّله موظف آخر قبل لحظات: نعرض الحالة الحقيقية بدل الخطأ
        queryClient.setQueryData<AttendanceResponse>(key, (old) =>
          old && withCheckIn(old, r.bookingId, err.body.checkedInAt!, err.body.checkedInBy ?? "")
        );
        onDone(
          { kind: "info", title: err.body.message, detail: `الساعة ${formatTime(err.body.checkedInAt)} بواسطة ${err.body.checkedInBy}` },
          true
        );
        return;
      }
      if (err.status === 401) return; // الجلسة انتهت: الشاشة تعود لتسجيل الدخول تلقائيًا
      const message =
        err.status === 404 || err.status === 409
          ? err.body.message
          : err.status === 0 || err.status === 503
            ? "الخدمة غير متاحة مؤقتًا، لم يُسجَّل الحضور. حاول بعد لحظات."
            : "حدث خطأ غير متوقع ولم يُسجَّل الحضور. حاول مرة أخرى.";
      onDone({ kind: "error", title: `تعذّر تسجيل حضور ${r.customerName}`, detail: message }, false);
    },
    // مزامنة الصفحتين (الحضور والتقرير) مع الخادم في كل الأحوال
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["attendance"] }),
  });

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
          </Badge>
          {r.checkedInBy && (
            <span className="text-muted-foreground max-w-full text-xs break-all">
              بواسطة <span dir="ltr">{r.checkedInBy}</span>
            </span>
          )}
        </div>
      ) : (
        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="min-w-36">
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

function FeedbackAlert({ feedback, onClose }: { feedback: Feedback; onClose: () => void }) {
  const Icon = feedback.kind === "success" ? CircleCheck : feedback.kind === "info" ? Info : CircleAlert;
  const variant = feedback.kind === "success" ? "success" : feedback.kind === "info" ? "warning" : "destructive";
  return (
    <Alert variant={variant} className="relative pe-10">
      <Icon />
      <AlertTitle>{feedback.title}</AlertTitle>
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
