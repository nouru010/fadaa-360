import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { plans } from "@/db/schema";
import type { PublicPlan } from "@/lib/api-client";

export type { PublicPlan };

/** الحقول العامة للباقة — ما يراه الزائر في /pricing والصفحة الرئيسية */
const publicColumns = {
  id: plans.id,
  name: plans.name,
  description: plans.description,
  price: plans.price,
  billing: plans.billing,
  spaceType: plans.spaceType,
  features: plans.features,
  highlighted: plans.highlighted,
};


/** الباقات النشطة بالترتيب الذي يحدده الأدمن (مصدر الأسعار الوحيد: جدول plans) */
export async function listActivePlans(): Promise<PublicPlan[]> {
  return db
    .select(publicColumns)
    .from(plans)
    .where(eq(plans.isActive, true))
    .orderBy(asc(plans.sortOrder), asc(plans.createdAt));
}

/** باقة نشطة واحدة (لصفحتي /book?plan= و /subscribe?plan=) أو null */
export async function getActivePlan(id: string): Promise<PublicPlan | null> {
  const [row] = await db
    .select(publicColumns)
    .from(plans)
    .where(and(eq(plans.id, id), eq(plans.isActive, true)));
  return row ?? null;
}
