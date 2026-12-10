import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MemberHeader } from "@/components/member/member-header";
import { PaymentReturn } from "@/components/payment/payment-return";
import { requireViewer } from "@/lib/server-session";

export const metadata: Metadata = { title: "نتيجة الدفع | فضاء 360", robots: { index: false } };

/**
 * زر «متابعة» في صفحة البطاقات المصرفية يعود إلى هنا (return_url).
 * الوصول لهذه الصفحة لا يثبت الدفع: الواجهة تطلب من الخادم سؤال البوابة.
 */
export default async function PaymentReturnPage({ searchParams }: { searchParams: Promise<{ subscription?: string | string[] }> }) {
  const { subscription: raw } = await searchParams;
  const subscriptionId = typeof raw === "string" && z.uuid().safeParse(raw).success ? raw : "";
  if (!subscriptionId) redirect("/my-bookings");
  const viewer = await requireViewer(`/payments/return?subscription=${subscriptionId}`);
  return (
    <div className="min-h-dvh">
      <MemberHeader viewer={viewer} />
      <main className="mx-auto max-w-xl px-4 py-10">
        <PaymentReturn subscriptionId={subscriptionId} />
      </main>
    </div>
  );
}
