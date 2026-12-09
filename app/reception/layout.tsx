import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/staff-shell";
import { Forbidden } from "@/components/staff/forbidden";
import { requireViewer } from "@/lib/server-session";
import { homeFor } from "@/lib/roles";

export const metadata: Metadata = {
  title: "الاستقبال | فضاء 360",
  // شاشات داخلية للموظفين: لا تُفهرس في محركات البحث
  robots: { index: false, follow: false },
};

export default async function ReceptionLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer("/reception");
  if (viewer.role === "member") return <Forbidden homeHref={homeFor(viewer.role)} />;
  return <StaffShell viewer={viewer}>{children}</StaffShell>;
}
