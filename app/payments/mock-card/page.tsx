import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MockCardForm } from "@/components/payment/mock-card-form";
import { dafaConfig, isMockAllowed } from "@/server/dafa";
import { mockPeek } from "@/server/dafa-mock";

export const metadata: Metadata = { title: "صفحة دفع تجريبية | فضاء 360", robots: { index: false } };

/** بديل صفحة البطاقات المصرفية لدى «دفع» في وضع المحاكاة فقط (DAFA_MOCK=true، تطوير محلي فقط) */
export default async function MockCardPage({ searchParams }: { searchParams: Promise<{ id?: string; return?: string }> }) {
  if (!isMockAllowed() || !dafaConfig()?.mock) notFound();
  const { id, return: ret } = await searchParams;
  const tx = typeof id === "string" ? mockPeek(id) : null;
  if (!id || !tx) notFound();

  // رابط العودة يجب أن يكون داخل موقعنا (منع التحويل المفتوح)
  let returnUrl = "/my-bookings";
  try {
    const base = new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
    // الرابط الكامل المتحقق منه، لا المسار وحده: مسار مثل «//evil.com» يُفهم في المتصفح كموقع خارجي
    const target = typeof ret === "string" ? new URL(ret, base) : null;
    if (target && target.origin === base.origin) returnUrl = target.href;
  } catch {}

  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center px-4 py-10">
      <MockCardForm id={id} amount={tx.amount} paid={tx.isPaid} returnUrl={returnUrl} />
    </main>
  );
}
