import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import { BookingForm } from "@/components/booking/booking-form";
import { MemberHeader } from "@/components/member/member-header";
import { requireViewer } from "@/lib/server-session";
import { getActivePlan } from "@/server/plans";

export const metadata: Metadata = {
  title: "احجز مساحة | فضاء 360",
  description: "احجز مكتبًا أو مقعدًا أو غرفة اجتماعات في فضاء 360 — تنمية 360 بنغازي",
};

type Search = { space?: string | string[]; plan?: string | string[] };
const uuidOrEmpty = (v: string | string[] | undefined) => (typeof v === "string" && z.uuid().safeParse(v).success ? v : "");

export default async function BookPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  // ?space=<uuid> من زر «احجز» في الصفحة الرئيسية يختار المساحة مسبقًا
  const initialSpaceId = uuidOrEmpty(params.space);
  // ?plan=<uuid> من زر باقة يومية في صفحة الأسعار
  const planId = uuidOrEmpty(params.plan);

  // الحجز مربوط بحساب المشترك؛ بعد الدخول يعود لنفس المساحة/الباقة
  const qs = new URLSearchParams();
  if (planId) qs.set("plan", planId);
  if (initialSpaceId) qs.set("space", initialSpaceId);
  const viewer = await requireViewer(qs.size ? `/book?${qs}` : "/book");

  const plan = planId ? await getActivePlan(planId) : null;
  // الباقة الشهرية لا تُحجز بيوم: تذهب لطلب الاشتراك
  if (plan?.billing === "monthly") redirect(`/subscribe?plan=${plan.id}`);

  return (
    <div className="min-h-dvh">
      <MemberHeader viewer={viewer} />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <BookingForm viewer={viewer} initialSpaceId={initialSpaceId} plan={plan} planMissing={!!planId && !plan} />
      </main>
    </div>
  );
}
