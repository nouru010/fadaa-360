import type { Metadata } from "next";
import { SubscriptionsBoard } from "@/components/reception/subscriptions-board";

export const metadata: Metadata = { title: "الاشتراكات | فضاء 360" };

export default function SubscriptionsPage() {
  return <SubscriptionsBoard />;
}
