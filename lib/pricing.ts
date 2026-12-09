import type { PlanBilling, PublicPlan, Space } from "@/lib/api-client";

/** عرض الأسعار بالدينار الليبي — الأرقام نفسها تأتي من جدول plans فقط */
const priceFmt = new Intl.NumberFormat("ar-LY", { maximumFractionDigits: 2 });
export const formatPrice = (n: number) => `${priceFmt.format(n)} د.ل`;

export const billingUnit: Record<PlanBilling, string> = { per_day: "لليوم", monthly: "شهريًا" };
export const billingLabel: Record<PlanBilling, string> = { per_day: "حجز يومي", monthly: "اشتراك شهري" };

export const spaceTypeLabel: Record<Space["type"], string> = {
  desk: "مكتب",
  seat: "مقعد مشترك",
  meeting_room: "غرفة اجتماعات",
};

/** زر الباقة: اليومية تمر بنموذج الحجز، والشهرية بطلب الاشتراك */
export const planHref = (p: Pick<PublicPlan, "id" | "billing">) =>
  p.billing === "monthly" ? `/subscribe?plan=${p.id}` : `/book?plan=${p.id}`;
export const planCta = (p: Pick<PublicPlan, "billing">) => (p.billing === "monthly" ? "اشترك الآن" : "احجز الآن");
