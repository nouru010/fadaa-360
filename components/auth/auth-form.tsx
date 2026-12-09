"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, KeyRound, Loader2, UserPlus } from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { homeFor, safeNext } from "@/lib/roles";
import type { UserRole } from "@/lib/api-client";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "login" | "register";

/** رسائل عربية لرموز أخطاء Better Auth الشائعة؛ لا تُعرض رسائل تقنية للمستخدم */
function messageFor(code: string | undefined, status: number | undefined, mode: Mode): string {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_USERNAME_OR_PASSWORD":
      return mode === "login" ? "اسم المستخدم/البريد أو كلمة المرور غير صحيحة." : "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
    case "INVALID_USERNAME":
    case "USERNAME_TOO_SHORT":
    case "USERNAME_TOO_LONG":
      return "اسم المستخدم غير صالح.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "هذا البريد مسجّل مسبقًا. سجّل الدخول بدلًا من ذلك.";
    case "PASSWORD_TOO_SHORT":
      return "كلمة المرور يجب أن تكون 8 أحرف على الأقل.";
    case "PASSWORD_TOO_LONG":
      return "كلمة المرور طويلة جدًا.";
    case "INVALID_EMAIL":
      return "البريد الإلكتروني غير صالح.";
  }
  if (status === 429) return "محاولات كثيرة. انتظر دقيقة ثم حاول مجددًا.";
  if (!status || status >= 500) return "تعذّر الاتصال بالخادم، حاول بعد لحظات.";
  return mode === "login" ? "تعذّر تسجيل الدخول." : "تعذّر إنشاء الحساب.";
}

export function AuthForm({ mode, next }: { mode: Mode; next?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const target = safeNext(next);
  const otherHref = `${mode === "login" ? "/register" : "/login"}${target ? `?next=${encodeURIComponent(target)}` : ""}`;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (mode === "register" && name.trim().length < 2) return setError("الاسم حرفان على الأقل.");
    if (password.length < 8) return setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل.");
    setBusy(true);
    try {
      const res =
        mode === "login"
          ? // حقل واحد: وجود @ يعني بريدًا، وإلا فهو اسم مستخدم (حسابات الموظفين)
            email.includes("@")
            ? await signIn.email({ email: email.trim(), password })
            : await signIn.username({ username: email.trim(), password })
          : await signUp.email({ name: name.trim(), email: email.trim(), password });
      if (res.error) {
        setError(messageFor(res.error.code, res.error.status, mode));
        return;
      }
      const role = ((res.data?.user as { role?: UserRole } | undefined)?.role ?? "member") as UserRole;
      router.replace(target ?? (mode === "register" ? "/book" : homeFor(role)));
      router.refresh();
    } catch {
      setError(messageFor(undefined, undefined, mode));
    } finally {
      setBusy(false);
    }
  };

  const Icon = mode === "login" ? KeyRound : UserPlus;

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="items-center text-center">
        <span className="bg-primary/10 text-primary mb-2 grid size-12 place-items-center rounded-full">
          <Icon className="size-6" />
        </span>
        <CardTitle className="text-xl">{mode === "login" ? "تسجيل الدخول" : "إنشاء حساب مشترك"}</CardTitle>
        <CardDescription>
          {mode === "login" ? "للمشتركين وموظفي الاستقبال والإدارة." : "احجز مساحتك واحصل على رمز QR للدخول."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={onSubmit} noValidate aria-busy={busy}>
          {error && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>
                <p role="alert">{error}</p>
              </AlertDescription>
            </Alert>
          )}
          {mode === "register" && (
            <div className="space-y-2">
              <Label htmlFor="name">الاسم الكامل</Label>
              <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">{mode === "login" ? "اسم المستخدم أو البريد الإلكتروني" : "البريد الإلكتروني"}</Label>
            <Input
              id="email"
              type={mode === "login" ? "text" : "email"}
              dir="ltr"
              className="text-end"
              autoComplete={mode === "login" ? "username" : "email"}
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">كلمة المرور</Label>
            <Input
              id="password"
              type="password"
              dir="ltr"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
            {mode === "register" && <p className="text-muted-foreground text-xs">8 أحرف على الأقل.</p>}
          </div>
          <Button type="submit" className="w-full" disabled={busy || !email.trim() || !password}>
            {busy && <Loader2 className="animate-spin" />}
            {mode === "login" ? "دخول" : "إنشاء الحساب"}
          </Button>
          <p className="text-muted-foreground text-center text-sm">
            {mode === "login" ? "ليس لديك حساب؟ " : "لديك حساب؟ "}
            <Link href={otherHref} className="text-primary font-medium underline-offset-4 hover:underline">
              {mode === "login" ? "أنشئ حسابًا" : "سجّل الدخول"}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
