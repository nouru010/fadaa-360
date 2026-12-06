import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/staff-shell";

export const metadata: Metadata = {
  title: "الاستقبال | فضاء 360",
  // شاشات داخلية للموظفين: لا تُفهرس في محركات البحث
  robots: { index: false, follow: false },
};

export default function ReceptionLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
