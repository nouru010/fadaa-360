import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MemberHeader } from "@/components/member/member-header";
import { SubscribeForm } from "@/components/subscription/subscribe-form";
import { requireViewer } from "@/lib/server-session";
import { getActivePlan } from "@/server/plans";
import { dafaConfig } from "@/server/dafa";

export const metadata: Metadata = { title: "اشترك | فضاء 360", robots: { index: false } };

export default async function SubscribePage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  const { plan: raw } = await searchParams;
  const planId = typeof raw === "string" && z.uuid().safeParse(raw).success ? raw : "";
  if (!planId) redirect("/pricing");

  // الاشتراك مربوط بحساب المشترك؛ بعد الدخول يعود لنفس الباقة
  const viewer = await requireViewer(`/subscribe?plan=${planId}`);
  const plan = await getActivePlan(planId);
  // باقة معطّلة أو غير موجودة ⇒ صفحة الأسعار؛ الباقة اليومية ⇒ نموذج الحجز
  if (!plan) redirect("/pricing");
  if (plan.billing !== "monthly") redirect(`/book?plan=${plan.id}`);
  const dafa = dafaConfig();
  const onlinePayment = dafa ? { test: dafa.environment === "test" } : null;

  return (
    <div className="min-h-dvh">
      <MemberHeader viewer={viewer} />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <SubscribeForm viewer={viewer} plan={plan} onlinePayment={onlinePayment} />
      </main>
    </div>
  );
}
