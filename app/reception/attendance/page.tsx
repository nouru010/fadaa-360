import type { Metadata } from "next";
import { AttendanceReport } from "@/components/reception/attendance-report";

export const metadata: Metadata = { title: "تقرير الحضور | فضاء 360" };

export default function AttendancePage() {
  return <AttendanceReport />;
}
