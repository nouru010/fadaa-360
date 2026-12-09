"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, CameraOff, ImageUp, Loader2 } from "lucide-react";
import type { Html5Qrcode } from "html5-qrcode";
import { Button } from "@/components/ui/button";

type Props = {
  /** يُستدعى لكل رمز مقروء (التكرار المتتالي لنفس الرمز يُصفّى هنا) */
  onScan: (text: string) => void;
  /** أثناء معالجة رمز: نتجاهل القراءات الجديدة حتى تظهر النتيجة */
  paused?: boolean;
};

const SAME_CODE_COOLDOWN_MS = 4000;

/**
 * ماسح QR بالكاميرا عبر html5-qrcode (Apache-2.0) — يعمل كليًا في المتصفح، بلا خدمة خارجية.
 * الكاميرا تتطلب سياقًا آمنًا: https أو http://localhost.
 * بديل بلا كاميرا: قراءة الرمز من صورة (مثل الصورة التي حمّلها المشترك).
 */
export function QrScanner({ onScan, paused = false }: Props) {
  const regionId = `qr-region-${useId().replace(/:/g, "")}`;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastRef = useRef<{ text: string; at: number } | null>(null);
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "starting" | "running" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);

  useEffect(() => {
    onScanRef.current = onScan;
    pausedRef.current = paused;
  });

  const emit = (text: string) => {
    if (pausedRef.current) return;
    const now = Date.now();
    const last = lastRef.current;
    // الكاميرا تقرأ نفس الرمز عدة مرات في الثانية: نرسله مرة واحدة فقط
    if (last && last.text === text && now - last.at < SAME_CODE_COOLDOWN_MS) return;
    lastRef.current = { text, at: now };
    onScanRef.current(text);
  };

  async function getScanner(): Promise<Html5Qrcode> {
    if (scannerRef.current) return scannerRef.current;
    // تحميل المكتبة عند الحاجة فقط (لا تُرسل لمن لا يفتح الماسح ولا تعمل على الخادم)
    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
    scannerRef.current = new Html5Qrcode(regionId, {
      verbose: false,
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      useBarCodeDetectorIfSupported: true,
    });
    return scannerRef.current;
  }

  async function start() {
    setError(null);
    setState("starting");
    try {
      const scanner = await getScanner();
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: (w, h) => ({ width: Math.min(w, h) * 0.7, height: Math.min(w, h) * 0.7 }) },
        (text) => emit(text),
        () => undefined // «لا رمز في هذا الإطار» يتكرر كل إطار: نتجاهله
      );
      setState("running");
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      setError(
        /NotAllowed|Permission/i.test(msg)
          ? "رُفض إذن الكاميرا. اسمح للمتصفح باستخدام الكاميرا ثم أعد المحاولة."
          : /NotFound|Requested device not found|no camera/i.test(msg)
            ? "لا توجد كاميرا متصلة بهذا الجهاز. استخدم «قراءة من صورة» أو البحث اليدوي."
            : !window.isSecureContext
              ? "الكاميرا تعمل فقط عبر https أو localhost."
              : "تعذّر تشغيل الكاميرا. استخدم البحث اليدوي."
      );
      setState("error");
    }
  }

  async function stop() {
    const s = scannerRef.current;
    if (s?.isScanning) await s.stop().catch(() => undefined);
    setState("idle");
  }

  async function scanImage(file: File) {
    setFileBusy(true);
    setError(null);
    try {
      if (scannerRef.current?.isScanning) await stop();
      const scanner = await getScanner();
      const text = await scanner.scanFile(file, false);
      lastRef.current = null; // قراءة صورة إجراء مقصود: لا تبريد
      emit(text);
    } catch {
      setError("لم نجد رمز QR واضحًا في هذه الصورة.");
    } finally {
      setFileBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // إيقاف الكاميرا عند مغادرة الصفحة أو إخفاء الماسح
  useEffect(() => {
    return () => {
      const s = scannerRef.current;
      if (s?.isScanning) s.stop().catch(() => undefined);
    };
  }, []);

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-xl border bg-black/90">
        <div id={regionId} className="size-full [&_video]:!size-full [&_video]:object-cover" />
        {state !== "running" && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/80">
            {state === "starting" ? (
              <Loader2 className="size-8 animate-spin" />
            ) : (
              <div className="space-y-2">
                <Camera className="mx-auto size-10 opacity-70" />
                <p>{state === "error" ? "الكاميرا متوقفة" : "شغّل الكاميرا ووجّهها نحو رمز المشترك"}</p>
              </div>
            )}
          </div>
        )}
        {state === "running" && paused && (
          <div className="absolute inset-0 grid place-items-center bg-black/40">
            <Loader2 className="size-10 animate-spin text-white" />
          </div>
        )}
      </div>

      {error && (
        <p className="text-destructive text-center text-sm" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {state === "running" ? (
          <Button type="button" variant="outline" onClick={stop}>
            <CameraOff />
            إيقاف الكاميرا
          </Button>
        ) : (
          <Button type="button" onClick={start} disabled={state === "starting"}>
            <Camera />
            {state === "error" ? "إعادة المحاولة" : "تشغيل الكاميرا"}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={fileBusy}>
          {fileBusy ? <Loader2 className="animate-spin" /> : <ImageUp />}
          قراءة من صورة
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) scanImage(f);
          }}
        />
      </div>
    </div>
  );
}
