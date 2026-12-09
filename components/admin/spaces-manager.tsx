"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CircleAlert, Loader2, Pencil, Plus, Power, ServerCrash, X } from "lucide-react";
import { ApiError, type AdminSpace, type Space } from "@/lib/api-client";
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

const typeLabel: Record<Space["type"], string> = { desk: "مكتب", seat: "مقعد مشترك", meeting_room: "غرفة اجتماعات" };
const KEY = ["admin-spaces"] as const;

type Draft = { name: string; type: Space["type"]; capacity: string };
const emptyDraft: Draft = { name: "", type: "seat", capacity: "" };

export function SpacesManager() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminSpace | "new" | null>(null);

  const query = useQuery({
    queryKey: KEY,
    queryFn: () => staffFetch<{ spaces: AdminSpace[] }>("/api/admin/spaces").then((r) => r.spaces),
  });

  const toggle = useMutation({
    mutationFn: (s: AdminSpace) =>
      staffFetch(`/api/admin/spaces/${s.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !s.isActive }) }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: KEY });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
    },
  });

  const spaces = query.data ?? [];
  const active = spaces.filter((s) => s.isActive);
  const totalCapacity = active.reduce((n, s) => n + s.capacity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">المساحات والسعات</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {query.data
              ? `${active.length} مساحة نشطة · سعة يومية إجمالية ${totalCapacity} مقعدًا`
              : "تُدار من قاعدة البيانات، لا من الكود."}
          </p>
        </div>
        <Button onClick={() => setEditing("new")} disabled={editing === "new"}>
          <Plus />
          مساحة جديدة
        </Button>
      </div>

      {editing && (
        <SpaceForm
          key={editing === "new" ? "new" : editing.id}
          space={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}

      {toggle.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{toggle.error instanceof ApiError ? toggle.error.body.message : "تعذّر تحديث المساحة"}</AlertTitle>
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
              <AlertTitle>تعذّر تحميل المساحات</AlertTitle>
              <AlertDescription>
                <Button size="sm" variant="outline" className="mt-1" onClick={() => query.refetch()}>
                  إعادة المحاولة
                </Button>
              </AlertDescription>
            </Alert>
          ) : spaces.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">لا توجد مساحات بعد. أضف أول مساحة.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>المساحة</TableHead>
                    <TableHead>النوع</TableHead>
                    <TableHead>السعة اليومية</TableHead>
                    <TableHead>حجوزات قادمة</TableHead>
                    <TableHead>الحالة</TableHead>
                    <TableHead className="text-end">إجراءات</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {spaces.map((s) => (
                    <TableRow key={s.id} className={cn(!s.isActive && "opacity-60")}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell>{typeLabel[s.type]}</TableCell>
                      <TableCell className="tabular-nums">{s.capacity}</TableCell>
                      <TableCell className="tabular-nums">{s.upcomingBookings}</TableCell>
                      <TableCell>
                        {s.isActive ? <Badge variant="success">نشطة</Badge> : <Badge variant="outline">معطّلة</Badge>}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>
                            <Pencil />
                            تعديل
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggle.mutate(s)}
                            disabled={toggle.isPending && toggle.variables?.id === s.id}
                            title={s.isActive ? "يخفي المساحة من نموذج الحجز؛ الحجوزات القائمة تبقى" : undefined}
                          >
                            {toggle.isPending && toggle.variables?.id === s.id ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <Power />
                            )}
                            {s.isActive ? "تعطيل" : "تفعيل"}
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
            التعطيل بدل الحذف: يحفظ سجل الحجوزات والحضور. لا يمكن تقليل السعة تحت عدد حجوزات أي يوم قادم.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function SpaceForm({ space, onClose }: { space: AdminSpace | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(
    space ? { name: space.name, type: space.type, capacity: String(space.capacity) } : emptyDraft
  );

  const save = useMutation({
    mutationFn: (d: Draft) => {
      const body = JSON.stringify({ name: d.name, type: d.type, capacity: d.capacity === "" ? undefined : Number(d.capacity) });
      return space
        ? staffFetch(`/api/admin/spaces/${space.id}`, { method: "PATCH", body })
        : staffFetch("/api/admin/spaces", { method: "POST", body });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEY });
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      onClose();
    },
  });

  const err = save.error instanceof ApiError ? save.error : null;
  const fe = err?.body.fieldErrors ?? {};
  const set = (k: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setDraft((d) => ({ ...d, [k]: e.target.value }));

  return (
    <Card className="border-primary/40">
      <CardHeader className="flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4" />
            {space ? `تعديل «${space.name}»` : "مساحة جديدة"}
          </CardTitle>
          <CardDescription>السعة = عدد الحجوزات المسموحة في اليوم الواحد.</CardDescription>
        </div>
        <Button variant="ghost" size="icon" aria-label="إغلاق" onClick={onClose}>
          <X className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-start"
          onSubmit={(e) => {
            e.preventDefault();
            if (!save.isPending) save.mutate(draft);
          }}
        >
          {err && !err.body.fieldErrors && (
            <p className="text-destructive text-sm sm:col-span-4" role="alert">
              {err.body.message}
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="space-name">الاسم</Label>
            <Input id="space-name" value={draft.name} onChange={set("name")} aria-invalid={!!fe.name} autoFocus />
            {fe.name?.[0] && <p className="text-destructive text-xs">{fe.name[0]}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="space-type">النوع</Label>
            <NativeSelect id="space-type" value={draft.type} onChange={set("type")}>
              {Object.entries(typeLabel).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
            {fe.type?.[0] && <p className="text-destructive text-xs">{fe.type[0]}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="space-capacity">السعة</Label>
            <Input
              id="space-capacity"
              type="number"
              inputMode="numeric"
              min={1}
              dir="ltr"
              className="text-end"
              value={draft.capacity}
              onChange={set("capacity")}
              aria-invalid={!!fe.capacity}
            />
            {fe.capacity?.[0] && <p className="text-destructive text-xs">{fe.capacity[0]}</p>}
          </div>
          <Button type="submit" className="sm:mt-[1.375rem]" disabled={save.isPending}>
            {save.isPending && <Loader2 className="animate-spin" />}
            حفظ
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
