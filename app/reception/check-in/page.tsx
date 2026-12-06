import type { Metadata } from "next";
import { CheckInBoard } from "@/components/reception/check-in-board";

export const metadata: Metadata = { title: "تسجيل الحضور | فضاء 360" };

export default function CheckInPage() {
  return <CheckInBoard />;
}
