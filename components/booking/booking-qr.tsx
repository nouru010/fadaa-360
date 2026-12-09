"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Loader2, Share2 } from "lucide-react";
import { bookingQrPayload } from "@/lib/qr";
import { Button } from "@/components/ui/button";

type Props = {
  /** qr_token السري من قاعدة البيانات — هو ما يُشفَّر في الرمز */
  qrToken: string;
  code: string;
  bookingDate: string;
  startTime?: string | null;
  spaceName: string;
  size?: number;
  /** رمز حجز يومي (افتراضي) أو اشتراك شهري — للنصوص فقط؛ الخادم يميّز الرمز بنفسه */
  kind?: "booking" | "subscription";
  /** نص التاريخ على البطاقة بدل «التاريخ الوقت» (مثل فترة الاشتراك) */
  caption?: string;
};

/**
 * رمز QR للحجز، يُولَّد بالكامل في المتصفح بمكتبة qrcode (MIT) — لا خدمة خارجية ولا كلفة.
 * الصورة المحمَّلة تحمل أيضًا رمز الحجز القصير والتاريخ مكتوبين، فتنفع للبحث اليدوي
 * إن تعذّر المسح.
 */
export function BookingQr({ qrToken, code, bookingDate, startTime, spaceName, size = 220, kind = "booking", caption }: Props) {
  const when = caption ?? (startTime ? `${bookingDate} ${startTime}` : bookingDate);
  const noun = kind === "subscription" ? "اشتراك" : "حجز";
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(bookingQrPayload(qrToken), { errorCorrectionLevel: "M", margin: 2, width: 512 })
      .then((url) => !cancelled && setQrUrl(url))
      .catch(() => !cancelled && setFailed(true));
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    return () => {
      cancelled = true;
    };
  }, [qrToken]);

  const fileName = `fadaa360-${code}-${bookingDate}.png`;

  /** يرسم بطاقة PNG: الرمز + رقم الحجز + التاريخ (أرقام لاتينية تعمل مع أي خط) */
  async function renderCard(): Promise<Blob> {
    const canvas = document.createElement("canvas");
    const W = 600;
    canvas.width = W;
    canvas.height = 720;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, canvas.height);
    const qr = document.createElement("canvas");
    await QRCode.toCanvas(qr, bookingQrPayload(qrToken), { errorCorrectionLevel: "M", margin: 2, width: 520 });
    ctx.drawImage(qr, 40, 30);
    ctx.fillStyle = "#111111";
    ctx.textAlign = "center";
    ctx.font = "bold 44px monospace";
    ctx.fillText(`#${code}`, W / 2, 610);
    ctx.font = "28px sans-serif";
    ctx.fillText(`FADAA 360 · ${when}`, W / 2, 660);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"));
  }

  async function download() {
    const blob = await renderCard();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function share() {
    const blob = await renderCard();
    const file = new File([blob], fileName, { type: "image/png" });
    const data: ShareData = { title: `${noun} فضاء 360 #${code}`, text: `${spaceName} · ${when}`, files: [file] };
    try {
      if (navigator.canShare?.(data)) await navigator.share(data);
      else await download();
    } catch {
      // ألغى المستخدم المشاركة: لا شيء
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className="grid place-items-center rounded-xl border bg-white p-2"
        style={{ width: size + 16, height: size + 16 }}
        aria-label={`رمز QR لل${noun} ${code}`}
        role="img"
      >
        {qrUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- صورة data: مولّدة محليًا
          <img src={qrUrl} alt="" width={size} height={size} />
        ) : failed ? (
          <span className="text-destructive text-sm">تعذّر توليد الرمز</span>
        ) : (
          <Loader2 className="size-6 animate-spin text-neutral-500" />
        )}
      </div>
      <div className="font-mono text-lg font-bold" dir="ltr">
        #{code}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={download} disabled={!qrUrl}>
          <Download />
          تحميل الصورة
        </Button>
        {canShare && (
          <Button type="button" size="sm" variant="outline" onClick={share} disabled={!qrUrl}>
            <Share2 />
            مشاركة / حفظ
          </Button>
        )}
      </div>
    </div>
  );
}
