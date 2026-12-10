"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CircleAlert, CreditCard, FlaskConical, Loader2 } from "lucide-react";
import { ApiError, apiFetch } from "@/lib/api-client";
import { formatPrice } from "@/lib/pricing";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** نموذج بطاقة محاكى: لا يرسل بيانات البطاقة لأي مكان، فقط OTP للمحاكي */
export function MockCardForm({ id, amount, paid, returnUrl }: { id: string; amount: number; paid: boolean; returnUrl: string }) {
  const [card, setCard] = useState("6394 9843 4902 3404");
  const [expiry, setExpiry] = useState("11/28");
  const [otp, setOtp] = useState("");

  const pay = useMutation({
    mutationFn: () => apiFetch(`/api/payments/mock/${id}/pay`, { method: "POST", body: JSON.stringify({ otp }) }),
    onSuccess: () => window.location.assign(returnUrl),
  });

  if (paid) {
    window.location.assign(returnUrl);
    return null;
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="text-primary size-5" />
          الدفع بالبطاقة المصرفية
        </CardTitle>
        <CardDescription>المبلغ: {formatPrice(amount)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant="warning">
          <FlaskConical />
          <AlertTitle>صفحة محاكاة للعرض: لا تُدخل بطاقة حقيقية ولا يُخصم أي مال. الرمز 111111 ينجح و222222 يُرفض.</AlertTitle>
        </Alert>
        {pay.error && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{pay.error instanceof ApiError ? pay.error.body.message : "تعذّر الدفع"}</AlertTitle>
          </Alert>
        )}
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pay.isPending) pay.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="mock-card">رقم البطاقة</Label>
            <Input id="mock-card" dir="ltr" className="text-end font-mono" value={card} onChange={(e) => setCard(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="mock-expiry">تاريخ الانتهاء</Label>
              <Input id="mock-expiry" dir="ltr" className="text-end" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="mock-otp">رمز التحقق (OTP)</Label>
              <Input
                id="mock-otp"
                dir="ltr"
                className="text-center font-mono tracking-widest"
                inputMode="numeric"
                maxLength={8}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                autoFocus
              />
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" disabled={pay.isPending}>
              {pay.isPending && <Loader2 className="animate-spin" />}
              ادفع {formatPrice(amount)}
            </Button>
            <Button type="button" variant="outline" onClick={() => window.location.assign(returnUrl)}>
              إلغاء والعودة
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
