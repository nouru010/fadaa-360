import type { Metadata } from "next";
import { SpacesManager } from "@/components/admin/spaces-manager";

export const metadata: Metadata = { title: "إدارة المساحات | فضاء 360" };

export default function AdminSpacesPage() {
  return <SpacesManager />;
}
