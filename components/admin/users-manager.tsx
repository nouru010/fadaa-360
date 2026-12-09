"use client";

import { useDeferredValue, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Loader2, Search, ServerCrash } from "lucide-react";
import { ApiError, type AdminUser, type UserRole } from "@/lib/api-client";
import { roleLabel } from "@/lib/roles";
import { staffFetch } from "@/lib/staff-session";
import { useStaff } from "@/components/staff/staff-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const ROLES: UserRole[] = ["member", "reception", "admin"];

export function UsersManager() {
  const me = useStaff();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());

  const query = useQuery({
    queryKey: ["admin-users", q],
    queryFn: () => staffFetch<{ users: AdminUser[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`).then((r) => r.users),
    placeholderData: keepPreviousData,
  });

  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) =>
      staffFetch(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify({ role }) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">المستخدمون والصلاحيات</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          كل من يسجّل يبدأ «مشتركًا». امنح دور الاستقبال أو الإدارة من هنا؛ يسري التغيير فورًا على الطلب التالي.
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2" />
        <Input
          type="search"
          placeholder="ابحث بالاسم أو البريد…"
          className="ps-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="بحث في المستخدمين"
        />
      </div>

      {setRole.isError && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertTitle>{setRole.error instanceof ApiError ? setRole.error.body.message : "تعذّر تغيير الدور"}</AlertTitle>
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
              <AlertTitle>تعذّر تحميل المستخدمين</AlertTitle>
              <AlertDescription>
                <Button size="sm" variant="outline" className="mt-1" onClick={() => query.refetch()}>
                  إعادة المحاولة
                </Button>
              </AlertDescription>
            </Alert>
          ) : query.data.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">لا يوجد مستخدمون مطابقون.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>الاسم</TableHead>
                    <TableHead>البريد الإلكتروني</TableHead>
                    <TableHead>الدور</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.map((u) => {
                    const pending = setRole.isPending && setRole.variables?.id === u.id;
                    const isMe = u.id === me.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">
                          {u.name} {isMe && <Badge variant="secondary">أنت</Badge>}
                        </TableCell>
                        <TableCell>
                          <span dir="ltr" className="text-sm">
                            {u.email}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <NativeSelect
                              aria-label={`دور ${u.name}`}
                              className="w-36"
                              value={pending ? setRole.variables!.role : u.role}
                              disabled={pending || isMe}
                              title={isMe ? "لا يمكنك تغيير دورك بنفسك" : undefined}
                              onChange={(e) => setRole.mutate({ id: u.id, role: e.target.value as UserRole })}
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {roleLabel[r]}
                                </option>
                              ))}
                            </NativeSelect>
                            {pending && <Loader2 className="text-muted-foreground size-4 animate-spin" />}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
