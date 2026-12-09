"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Loader2, Pencil, Plus, Power, ServerCrash, Star, Tags, X } from "lucide-react";
import { ApiError, type AdminPlan, type PlanBilling, type Space } from "@/lib/api-client";
import { billingLabel, billingUnit, formatPrice, spaceTypeLabel } from "@/lib/pricing";
import { staffFetch } from "@/lib/staff-session";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

const KEY = ["admin-plans"] as const;

type Draft = {
  name: string;
  description: string;
  price: string;
  billing: PlanBilling;
  spaceType: Space["type"] | "";
  features: string;
  sortOrder: string;
  highlighted: boolean;
  isActive: boolean;
};
const emptyDraft: Draft = {
  name: "",
  description: "",
  price: "",
  billing: "per_day",
  spaceType: "",
  features: "",
  sortOrder: "0",
  highlighted: false,
  isActive: true,
};

/** الباقات والأسعار: مصدرها قاعدة البيانات وتظهر فورًا في /pricing والصفحة الرئيسية */
export function PlansManager() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminPlan | "new" | null>(null);

  const query = useQuery({
    queryKey: KEY,
    queryFn: () => staffFetch<{ plans: AdminPlan[] }>("/api/admin/plans").then((r) => r.plans),
  });

  const toggle = useMutation({
    mutationFn: (p: AdminPlan) =>
      staffFetch(`/api/admin/plans/${p.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !p.isActive }) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });

  const plans = query.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">الباقات والأسعار</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            تُعرض الباقات النشطة في صفحة «الأسعار» والصفحة الرئيسية. تغيير السعر لا يمسّ الحجوزات والاشتراكات السابقة.
          </p>
        </div>
        <Button onClick={() => setEditing("new")} disabled={editing === "new"}>
          <Plus />
          باقة جديدة
        </Button>
      </div>

      {editing && (
        <PlanForm key={editing === "new" ? "new" : editing.id} plan={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}

      {toggle.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{toggle.error instanceof ApiError ? toggle.error.body.message : "تعذّر تحديث الباقة"}</AlertTitle>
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
              <AlertTitle>تعذّر تحميل الباقات</AlertTitle>
              <AlertDescription>
                <Button size="sm" variant="outline" className="mt-1" onClick={() => query.refetch()}>
                  إعادة المحاولة
                </Button>
              </AlertDescription>
            </Alert>
          ) : plans.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">لا توجد باقات بعد. أضف أول باقة.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الباقة</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>السعر</TableHead>
                    <TableHead>اشتراكات فعّالة</TableHead>
                    <TableHead>الترتيب</TableHead>
                    <TableHead>الحالة</TableHead>
                    <TableHead className="text-end">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plans.map((p) => (
                    <TableRow key={p.id} className={cn(!p.isActive && "opacity-60")}>
                      <TableCell>
                        <div className="flex items-center gap-1.5 font-medium">
                          {p.name}
                          {p.highlighted && <Star className="size-3.5 fill-current text-[color:var(--warning)]" aria-label="مميّزة" />}
                        </div>
                        {p.description && <div className="text-muted-foreground max-w-xs truncate text-xs">{p.description}</div>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {billingLabel[p.billing]}
                        {p.spaceType && <div className="text-muted-foreground text-xs">{spaceTypeLabel[p.spaceType]}</div>}
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatPrice(p.price)} <span className="text-muted-foreground text-xs">{billingUnit[p.billing]}</span>
                      </TableCell>
                      <TableCell className="tabular-nums">{p.billing === "monthly" ? p.activeSubscriptions : "—"}</TableCell>
                      <TableCell className="tabular-nums">{p.sortOrder}</TableCell>
                      <TableCell>
                        {p.isActive ? <Badge variant="success">ظاهرة</Badge> : <Badge variant="outline">مخفية</Badge>}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>
                            <Pencil />
                            تعديل
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggle.mutate(p)}
                            disabled={toggle.isPending && toggle.variables?.id === p.id}
                            title={p.isActive ? "يخفي الباقة من صفحة الأسعار؛ الاشتراكات القائمة تبقى صالحة" : undefined}
                          >
                            {toggle.isPending && toggle.variables?.id === p.id ? <Loader2 className="animate-spin" /> : <Power />}
                            {p.isActive ? "إخفاء" : "إظهار"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          <p className="text-muted-foreground mt-4 text-xs">
            الإخفاء بدل الحذف: يحفظ سجل الحجوزات والاشتراكات المرتبطة بالباقة. الباقة الشهرية تُطلب من «/subscribe» وتُفعَّل من شاشة
            الاشتراكات بعد الدفع؛ الباقة اليومية تُحجز من «/book».
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function PlanForm({ plan, onClose }: { plan: AdminPlan | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(
    plan
      ? {
          name: plan.name,
          description: plan.description ?? "",
          price: String(plan.price),
          billing: plan.billing,
          spaceType: plan.spaceType ?? "",
          features: plan.features.join("\n"),
          sortOrder: String(plan.sortOrder),
          highlighted: plan.highlighted,
          isActive: plan.isActive,
        }
      : emptyDraft
  );

  const save = useMutation({
    mutationFn: (d: Draft) => {
      const body = JSON.stringify({
        name: d.name,
        description: d.description || null,
        price: d.price === "" ? undefined : Number(d.price),
        billing: d.billing,
        spaceType: d.billing === "monthly" || !d.spaceType ? null : d.spaceType,
        features: d.features
          .split("\n")
          .map((f) => f.trim())
          .filter(Boolean),
        sortOrder: d.sortOrder === "" ? 0 : Number(d.sortOrder),
        highlighted: d.highlighted,
        isActive: d.isActive,
      });
      // تعديل كامل (PUT) حتى لا تُستبدل الحقول غير المرسلة بالقيم الافتراضية
      return plan
        ? staffFetch(`/api/admin/plans/${plan.id}`, { method: "PUT", body })
        : staffFetch("/api/admin/plans", { method: "POST", body });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEY });
      onClose();
    },
  });

  const err = save.error instanceof ApiError ? save.error : null;
  const fe = err?.body.fieldErrors ?? {};
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));
  const check = (k: "highlighted" | "isActive") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.checked }));
  const fieldErr = (k: string) => fe[k]?.[0] && <p className="text-destructive text-xs">{fe[k][0]}</p>;

  return (
    <Card className="border-primary/40">
      <CardHeader className="flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Tags className="size-4" />
            {plan ? `تعديل «${plan.name}»` : "باقة جديدة"}
          </CardTitle>
          <CardDescription>السعر بالدينار الليبي. المزايا: ميزة في كل سطر (حتى 8).</CardDescription>
        </div>
        <Button variant="ghost" size="icon" aria-label="إغلاق" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!save.isPending) save.mutate(draft);
          }}
        >
          {err && !err.body.fieldErrors && (
            <p className="text-destructive text-sm sm:col-span-2" role="alert">
              {err.body.message}
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="plan-name">اسم الباقة</Label>
            <Input id="plan-name" value={draft.name} onChange={set("name")} aria-invalid={!!fe.name} autoFocus />
            {fieldErr("name")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-price">السعر (د.ل)</Label>
            <Input
              id="plan-price"
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              dir="ltr"
              className="text-end"
              value={draft.price}
              onChange={set("price")}
              aria-invalid={!!fe.price}
            />
            {fieldErr("price")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-billing">طريقة الاحتساب</Label>
            <NativeSelect id="plan-billing" value={draft.billing} onChange={set("billing")}>
              {Object.entries(billingLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
            {fieldErr("billing")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-space">نوع المساحة</Label>
            <NativeSelect id="plan-space" value={draft.billing === "monthly" ? "" : draft.spaceType} onChange={set("spaceType")} disabled={draft.billing === "monthly"}>
              <option value="">{draft.billing === "monthly" ? "كل المساحات المشتركة" : "أي مساحة"}</option>
              {Object.entries(spaceTypeLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
            {fieldErr("spaceType")}
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="plan-desc">وصف قصير (اختياري)</Label>
            <Input id="plan-desc" value={draft.description} onChange={set("description")} aria-invalid={!!fe.description} />
            {fieldErr("description")}
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="plan-features">المزايا</Label>
            <Textarea id="plan-features" rows={4} value={draft.features} onChange={set("features")} aria-invalid={!!fe.features} />
            {fieldErr("features")}
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-sort">الترتيب (الأصغر أولًا)</Label>
            <Input id="plan-sort" type="number" inputMode="numeric" dir="ltr" className="text-end" value={draft.sortOrder} onChange={set("sortOrder")} />
            {fieldErr("sortOrder")}
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:mt-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-primary size-4" checked={draft.highlighted} onChange={check("highlighted")} />
              مميّزة («الأكثر طلبًا»)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-primary size-4" checked={draft.isActive} onChange={check("isActive")} />
              ظاهرة في صفحة الأسعار
            </label>
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              إلغاء
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />}
              حفظ
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
