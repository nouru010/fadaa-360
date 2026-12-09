"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Loader2, Percent, ServerCrash, UserCheck, UserX } from "lucide-react";
import { ApiError, type AttendanceResponse } from "@/lib/api-client";
import { todayInLibya } from "@/lib/dates";
import { formatLongDate, formatPhone, formatTime, shiftDate } from "@/lib/format";
import { attendanceKey, staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { formatSlot } from "@/lib/hours";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Filter = "present" | "absent" | "all";

export function AttendanceReport() {
  const today = todayInLibya();
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<Filter>("present");

  const query = useQuery({
    queryKey: attendanceKey(date),
    queryFn: () => staffFetch<AttendanceResponse>(`/api/attendance?date=${date}`),
    // يبقى الجدول السابق ظاهرًا أثناء تحميل اليوم الجديد بدل وميض فارغ
    placeholderData: keepPreviousData,
    refetchInterval: date === today ? 30_000 : false,
  });

  const data = query.data;
  const isFuture = date > today;
  const isPast = date < today;
  const remainingLabel = isPast ? "لم يحضروا" : isFuture ? "متوقَّعون" : "بانتظار الوصول";
  const rate = data && data.summary.total > 0 ? Math.round((data.summary.checkedIn / data.summary.total) * 100) : null;
  const showEmail = data?.viewerRole === "admin";

  const rows = useMemo(() => {
    const records = data?.records ?? [];
    const filtered = records.filter((r) => (filter === "present" ? r.checkedInAt : filter === "absent" ? !r.checkedInAt : true));
    // من حضر مرتبًا بوقت الحضور، ثم البقية
    return filtered.sort((a, b) => (a.checkedInAt ?? "9").localeCompare(b.checkedInAt ?? "9"));
  }, [data, filter]);

  const validationMessage =
    query.error instanceof ApiError && query.error.status === 400 ? query.error.body.fieldErrors?.date?.[0] : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">تقرير الحضور اليومي</h1>
          <p className="text-muted-foreground mt-1 flex items-center gap-2 text-sm">
            {formatLongDate(date)}
            {date === today && <Badge variant="secondary">اليوم</Badge>}
            {query.isFetching && <Loader2 className="size-3.5 animate-spin" aria-label="جارٍ التحديث" />}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" aria-label="اليوم السابق" onClick={() => setDate((d) => shiftDate(d, -1))}>
            <ChevronRight />
          </Button>
          <div className="relative">
            <CalendarDays className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
            <Input
              type="date"
              dir="ltr"
              aria-label="اختيار التاريخ"
              className="w-44 ps-9 text-end"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
          </div>
          <Button variant="outline" size="icon" aria-label="اليوم التالي" onClick={() => setDate((d) => shiftDate(d, 1))}>
            <ChevronLeft />
          </Button>
          {date !== today && (
            <Button variant="ghost" size="sm" onClick={() => setDate(today)}>
              اليوم
            </Button>
          )}
        </div>
      </div>

      {query.isError && (
        <Alert variant="destructive">
          <ServerCrash />
          <AlertTitle>{validationMessage ?? "تعذّر تحميل التقرير"}</AlertTitle>
          {!validationMessage && (
            <AlertDescription>
              <Button size="sm" variant="outline" className="mt-1" onClick={() => query.refetch()}>
                إعادة المحاولة
              </Button>
            </AlertDescription>
          )}
        </Alert>
      )}

      <div className={cn("grid grid-cols-2 gap-4 lg:grid-cols-4", query.isPlaceholderData && "opacity-60")}>
        <SummaryCard icon={ClipboardCheck} label="إجمالي الحجوزات" value={data?.summary.total} />
        <SummaryCard icon={UserCheck} label="تم تسجيل الحضور" value={data?.summary.checkedIn} tone="success">
          {data && data.summary.checkedIn > 0 && (
            <p className="text-muted-foreground mt-1 text-xs">منهم {data.summary.viaQr} عبر QR</p>
          )}
        </SummaryCard>
        <SummaryCard icon={UserX} label={remainingLabel} value={data?.summary.remaining} tone="warning" />
        <SummaryCard icon={Percent} label="نسبة الحضور" value={rate === null ? undefined : `${rate}%`}>
          <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full" aria-hidden>
            <div className="h-full rounded-full bg-[color:var(--success)] transition-all" style={{ width: `${rate ?? 0}%` }} />
          </div>
        </SummaryCard>
      </div>

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">السجلات</CardTitle>
          <div className="bg-muted inline-flex rounded-lg p-1 text-sm" role="tablist" aria-label="تصفية السجلات">
            {(
              [
                ["present", "تم تسجيل الحضور", data?.summary.checkedIn],
                ["absent", remainingLabel, data?.summary.remaining],
                ["all", "الكل", data?.summary.total],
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
        </CardHeader>
        <CardContent className={cn(query.isPlaceholderData && "opacity-60")}>
          {query.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="bg-muted h-10 animate-pulse rounded-md" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">
              {data?.summary.total === 0
                ? "لا توجد حجوزات مؤكدة في هذا اليوم."
                : filter === "present"
                  ? isFuture
                    ? "هذا اليوم لم يأتِ بعد."
                    : "لم يُسجَّل أي حضور في هذا اليوم."
                  : "حضر جميع أصحاب الحجوزات."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>الاسم</TableHead>
                    <TableHead>رمز الحجز</TableHead>
                    <TableHead>الهاتف</TableHead>
                    {showEmail && <TableHead>البريد الإلكتروني</TableHead>}
                    <TableHead>المساحة</TableHead>
                    <TableHead>الموعد</TableHead>
                    <TableHead>وقت الوصول</TableHead>
                    <TableHead>سجّله</TableHead>
                    <TableHead>الطريقة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r, i) => (
                    <TableRow key={r.bookingId}>
                      <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                      <TableCell className="font-medium">{r.customerName}</TableCell>
                      <TableCell>
                        <span dir="ltr" className="font-mono text-xs">
                          #{r.code}
                        </span>
                      </TableCell>
                      <TableCell>
                        {r.customerPhone ? (
                          <span dir="ltr" className="tabular-nums">
                            {formatPhone(r.customerPhone)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      {showEmail && (
                        <TableCell>
                          <span dir="ltr" className="text-xs">
                            {r.customerEmail}
                          </span>
                        </TableCell>
                      )}
                      <TableCell>{r.spaceName}</TableCell>
                      <TableCell className="tabular-nums">{r.startTime ? formatSlot(r.startTime) : "—"}</TableCell>
                      <TableCell>
                        {r.checkedInAt ? (
                          <Badge variant="success">{formatTime(r.checkedInAt)}</Badge>
                        ) : (
                          <Badge variant="outline" className="text-muted-foreground">
                            {remainingLabel}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {r.checkedInBy ? <span dir="ltr">{r.checkedInBy}</span> : "—"}
                      </TableCell>
                      <TableCell>
                        {r.method === "qr" ? (
                          <Badge variant="secondary">QR</Badge>
                        ) : r.method === "manual" ? (
                          <Badge variant="outline">يدوي</Badge>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {data && !showEmail && (
            <p className="text-muted-foreground mt-4 text-xs">البريد الإلكتروني للمشتركين يظهر للإدارة فقط.</p>
          )}
        </CardContent>
      </Card>

      {data && data.subscriberVisits.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BadgeCheck className="text-primary size-4" />
              حضور المشتركين الشهريين ({data.subscriberVisits.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المشترك</TableHead>
                    <TableHead>الباقة</TableHead>
                    <TableHead>ساري حتى</TableHead>
                    <TableHead>وقت الحضور</TableHead>
                    <TableHead>بواسطة</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.subscriberVisits.map((v) => (
                    <TableRow key={v.checkInId}>
                      <TableCell>
                        <div className="font-medium">{v.customerName}</div>
                        <div className="text-muted-foreground text-xs" dir="ltr">
                          #{v.code}
                          {v.customerPhone ? ` · ${formatPhone(v.customerPhone)}` : ""}
                        </div>
                      </TableCell>
                      <TableCell>{v.planName}</TableCell>
                      <TableCell>{v.endDate ? formatLongDate(v.endDate) : "—"}</TableCell>
                      <TableCell className="tabular-nums">
                        {formatTime(v.checkedInAt)}
                        {v.method === "qr" && (
                          <Badge variant="outline" className="ms-2">
                            QR
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>{v.checkedInBy}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: number | string;
  tone?: "success" | "warning";
  children?: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent>
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <Icon className="size-4" />
          {label}
        </div>
        <div
          className={cn(
            "mt-2 text-3xl font-bold tabular-nums",
            tone === "success" && "text-[color:var(--success)]",
            tone === "warning" && "text-[color:var(--warning)]"
          )}
        >
          {value ?? "–"}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}
