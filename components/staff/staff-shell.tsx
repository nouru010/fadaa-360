"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, KeyRound, Loader2, LogOut, Orbit, ScanLine, ServerCrash, ShieldCheck } from "lucide-react";
import { ApiError, apiFetch, type Staff } from "@/lib/api-client";
import { authHeader, clearStaffToken, getStaffToken, setStaffToken, staffFetch, STAFF_LOGOUT_EVENT } from "@/lib/staff-session";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const StaffContext = createContext<Staff | null>(null);

/** الموظف الحالي — متاح لكل صفحة داخل /reception */
export function useStaff(): Staff {
  const staff = useContext(StaffContext);
  if (!staff) throw new Error("useStaff must be used inside <StaffShell>");
  return staff;
}

const roleLabel: Record<Staff["role"], string> = { reception: "استقبال", admin: "إدارة" };

export function StaffShell({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  // undefined = لم نقرأ sessionStorage بعد (لا يتوفر أثناء العرض على الخادم)
  const [token, setToken] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    setToken(getStaffToken());
    const onLogout = () => {
      setToken(null);
      // لا تبقى بيانات المشتركين في ذاكرة الصفحة بعد الخروج
      queryClient.removeQueries({ queryKey: ["attendance"] });
      queryClient.removeQueries({ queryKey: ["staff-me"] });
    };
    window.addEventListener(STAFF_LOGOUT_EVENT, onLogout);
    return () => window.removeEventListener(STAFF_LOGOUT_EVENT, onLogout);
  }, [queryClient]);

  const me = useQuery({
    queryKey: ["staff-me", token],
    queryFn: () => staffFetch<{ staff: Staff }>("/api/staff/me").then((r) => r.staff),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
  });

  if (token === undefined || (token && me.isPending)) {
    return (
      <div className="text-muted-foreground grid min-h-dvh place-items-center">
        <Loader2 className="size-6 animate-spin" aria-label="جارٍ التحقق من الجلسة" />
      </div>
    );
  }

  if (!token) return <StaffLogin onLoggedIn={setToken} />;

  if (me.isError || !me.data) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4">
        <Alert variant="destructive">
          <ServerCrash />
          <AlertTitle>تعذّر التحقق من الجلسة</AlertTitle>
          <AlertDescription>
            <p>الخادم غير متاح حاليًا. حاول بعد لحظات.</p>
            <Button size="sm" variant="outline" className="mt-1" onClick={() => me.refetch()}>
              إعادة المحاولة
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <StaffContext.Provider value={me.data}>
      <div className="min-h-dvh">
        <StaffHeader staff={me.data} />
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      </div>
    </StaffContext.Provider>
  );
}

function StaffHeader({ staff }: { staff: Staff }) {
  const pathname = usePathname();
  const links = [
    // تسجيل الحضور للاستقبال فقط (design.md §3)، والتقرير للاستقبال والإدارة
    ...(staff.role === "reception" ? [{ href: "/reception/check-in", label: "تسجيل الحضور", icon: ScanLine }] : []),
    { href: "/reception/attendance", label: "تقرير الحضور", icon: ClipboardList },
  ];
  return (
    <header className="bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
        <Link href="/" className="me-2 flex items-center gap-2 font-bold">
          <span className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-lg">
            <Orbit className="size-5" />
          </span>
          <span className="hidden sm:inline">فضاء 360</span>
        </Link>
        <nav className="flex items-center gap-1" aria-label="أقسام الاستقبال">
          {links.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Button key={href} asChild variant={active ? "secondary" : "ghost"} size="sm">
                <Link href={href} aria-current={active ? "page" : undefined}>
                  <Icon />
                  {label}
                </Link>
              </Button>
            );
          })}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
            <ShieldCheck className="size-3.5" />
            <span dir="ltr">{staff.username}</span> · {roleLabel[staff.role]}
          </Badge>
          <Button variant="ghost" size="icon" aria-label="تسجيل الخروج" title="تسجيل الخروج" onClick={clearStaffToken}>
            <LogOut className="size-4" />
          </Button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

function StaffLogin({ onLoggedIn }: { onLoggedIn: (token: string) => void }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");

  const login = useMutation({
    mutationFn: (token: string) =>
      apiFetch<{ staff: Staff }>("/api/staff/me", { headers: authHeader(token) }).then((r) => ({ token, staff: r.staff })),
    onSuccess: ({ token, staff }) => {
      setStaffToken(token);
      queryClient.setQueryData(["staff-me", token], staff);
      onLoggedIn(token);
    },
  });

  const error = login.error instanceof ApiError ? login.error : null;

  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <span className="bg-primary/10 text-primary mb-2 grid size-12 place-items-center rounded-full">
            <KeyRound className="size-6" />
          </span>
          <CardTitle className="text-xl">دخول الموظفين</CardTitle>
          <CardDescription>شاشات الاستقبال والتقارير للموظفين المخوَّلين فقط.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.trim() && !login.isPending) login.mutate(value.trim());
            }}
          >
            {error && (
              <Alert variant="destructive">
                <AlertDescription>
                  <p>
                    {error.status === 401
                      ? "رمز الدخول غير صحيح."
                      : error.status === 0
                        ? "تعذّر الاتصال بالخادم."
                        : "حدث خطأ غير متوقع، حاول مرة أخرى."}
                  </p>
                </AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="staff-token">رمز الدخول</Label>
              <Input
                id="staff-token"
                type="password"
                dir="ltr"
                autoComplete="current-password"
                autoFocus
                value={value}
                onChange={(e) => setValue(e.target.value)}
                disabled={login.isPending}
                aria-invalid={error?.status === 401}
              />
            </div>
            <Button type="submit" className="w-full" disabled={login.isPending || !value.trim()}>
              {login.isPending ? <Loader2 className="animate-spin" /> : null}
              دخول
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

