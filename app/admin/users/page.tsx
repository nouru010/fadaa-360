import type { Metadata } from "next";
import { UsersManager } from "@/components/admin/users-manager";

export const metadata: Metadata = { title: "المستخدمون والصلاحيات | فضاء 360" };

export default function AdminUsersPage() {
  return <UsersManager />;
}
