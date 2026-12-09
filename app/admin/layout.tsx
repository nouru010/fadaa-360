import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/staff-shell";
import { Forbidden } from "@/components/staff/forbidden";
import { requireViewer } from "@/lib/server-session";
import { homeFor } from "@/lib/roles";

export const metadata: Metadata = { title: "الإدارة | فضاء 360", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer("/admin");
  if (viewer.role !== "admin") return <Forbidden homeHref={homeFor(viewer.role)} />;
  return <StaffShell viewer={viewer}>{children}</StaffShell>;
}
