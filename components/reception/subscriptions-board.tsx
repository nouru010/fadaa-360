"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CircleAlert, Loader2, Search, ServerCrash, XCircle } from "lucide-react";
import { ApiError, type StaffSubscription, type SubscriptionState } from "@/lib/api-client";
import { formatLongDate, formatPhone, matchesBooking } from "@/lib/format";
import { formatPrice } from "@/lib/pricing";
import { staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Status = "pending" | "active" | "cancelled" | "all";
const tabs: [Status, string][] = [
  ["pending", "بانتظار التفعيل"],
  ["active", "المفعّلة"],
  ["cancelled", "الملغاة"],
  ["all", "الكل"],
];
const stateBadge: Record<SubscriptionState, { label: string; variant: "success" | "warning" | "outline" }> = {
  active: { label: "مفعّل", variant: "success" },
  pending: { label: "بانتظار التفعيل", variant: "warning" },
  expired: { label: "منتهٍ", variant: "outline" },
  cancelled: { label: "ملغى", variant: "outline" },
};

/**
 * الاستقبال: تفعيل الاشتراكات الشهرية بعد استلام الدفع نقدًا/محليًا (لا بوابات دفع).
 * قبل التفعيل يُرفض QR الاشتراك في المسح بـ «غير مشترك أو الكود غير صالح».
 */
export function SubscriptionsBoard() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("pending");
  const [q, setQ] = useState("");
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["subscriptions", status],
    queryFn: () => staffFetch<{ today: string; subscriptions: StaffSubscription[] }>(`/api/subscriptions?status=${status}`),
    refetchInterval: 30_000,
  });

  const action = useMutation({
    mutationFn: ({ id, op }: { id: string; op: "activate" | "cancel" }) =>
      staffFetch(`/api/subscriptions/${id}/${op}`, { method: "POST" }),
    onSuccess: () => setConfirmCancel(null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["subscriptions"] }),
  });

  const rows = (query.data?.subscriptions ?? []).filter((s) => matchesBooking(s, q));
  const busyId = action.isPending ? action.variables?.id : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">الاشتراكات الشهرية</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          فعّل الاشتراك بعد استلام الدفع: يبدأ اليوم ويستمر 30 يومًا، ويصبح رمز QR الخاص بالمشترك صالحًا للدخول.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabs.map(([v, l]) => (
          <Button key={v} size="sm" variant={status === v ? "secondary" : "ghost"} onClick={() => setStatus(v)}>
            {l}
          </Button>
        ))}
        <div className="relative ms-auto w-full sm:w-64">
          <Search className="text-muted-foreground absolute start-3 top-1/2 size-4 -translate-y-1/2" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="الاسم أو الرمز أو الهاتف" className="ps-9" />
        </div>
      </div>

      {action.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{action.error instanceof ApiError ? action.error.body.message : "تعذّر تنفيذ العملية"}</AlertTitle>
        </Alert>
      )}

      <Card>
        <CardContent>
          {query.isPending ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="bg-muted h-10 animate-pulse rounded-md" />
              ))}
            </div>
          ) : query.isError ? (
            <Alert variant="destructive">
              <ServerCrash />
              <AlertTitle>تعذّر تحميل الاشتراكات</AlertTitle>
            </Alert>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">
              {q ? "لا نتائج مطابقة للبحث." : status === "pending" ? "لا توجد طلبات بانتظار التفعيل." : "لا توجد اشتراكات."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المشترك</TableHead>
                    <TableHead>الباقة</TableHead>
                    <TableHead>المبلغ</TableHead>
                    <TableHead>الحالة</TableHead>
                    <TableHead>الفترة</TableHead>
                    <TableHead className="text-end">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((s) => {
                    const badge = stateBadge[s.state];
                    return (
                      <TableRow key={s.id} className={cn((s.state === "cancelled" || s.state === "expired") && "opacity-60")}>
                        <TableCell>
                          <div className="font-medium">{s.customerName}</div>
                          <div className="text-muted-foreground text-xs">
                            <span dir="ltr" className="font-mono">
                              #{s.code}
                            </span>
                            {s.customerPhone && <span dir="ltr"> · {formatPhone(s.customerPhone)}</span>}
                            {s.memberName && s.memberName !== s.customerName && ` · الحساب: ${s.memberName}`}
                            {!s.memberName && " · حساب محذوف"}
                          </div>
                        </TableCell>
                        <TableCell>{s.planName}</TableCell>
                        <TableCell className="tabular-nums">{formatPrice(s.price)}</TableCell>
                        <TableCell>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </TableCell>
                        <TableCell className="text-sm">
                          {s.startDate && s.endDate ? (
                            <>
                              {formatLongDate(s.startDate)} ← {formatLongDate(s.endDate)}
                              {s.activatedBy && <div className="text-muted-foreground text-xs">فعّله {s.activatedBy}</div>}
                            </>
                          ) : (
                            <span className="text-muted-foreground">طُلب {formatLongDate(s.createdAt.slice(0, 10))}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-1">
                            {s.state === "pending" && (
                              <Button size="sm" onClick={() => action.mutate({ id: s.id, op: "activate" })} disabled={busyId === s.id}>
                                {busyId === s.id && action.variables?.op === "activate" ? (
                                  <Loader2 className="animate-spin" />
                                ) : (
                                  <BadgeCheck />
                                )}
                                تم الدفع — فعّل
                              </Button>
                            )}
                            {(s.state === "pending" || s.state === "active") &&
                              (confirmCancel === s.id ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => action.mutate({ id: s.id, op: "cancel" })}
                                    disabled={busyId === s.id}
                                  >
                                    {busyId === s.id && action.variables?.op === "cancel" && <Loader2 className="animate-spin" />}
                                    تأكيد الإلغاء
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(null)}>
                                    تراجع
                                  </Button>
                                </>
                              ) : (
                                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirmCancel(s.id)}>
                                  <XCircle />
                                  إلغاء
                                </Button>
                              ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-muted-foreground mt-4 text-xs">
            الإلغاء يجعل رمز QR مرفوضًا فورًا عند المسح. الرمز نفسه لا يظهر للموظفين — يحمله المشترك في «حجوزاتي».
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
