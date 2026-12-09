import type { Metadata } from "next";
import { PlansManager } from "@/components/admin/plans-manager";

export const metadata: Metadata = { title: "الباقات والأسعار | فضاء 360" };

export default function AdminPlansPage() {
  return <PlansManager />;
}
