import type { Metadata } from "next";
import { MemberHeader } from "@/components/member/member-header";
import { MyBookings } from "@/components/member/my-bookings";
import { requireViewer } from "@/lib/server-session";

export const metadata: Metadata = { title: "حجوزاتي | فضاء 360", robots: { index: false } };

export default async function MyBookingsPage() {
  const viewer = await requireViewer("/my-bookings");
  return (
    <div className="min-h-dvh">
      <MemberHeader viewer={viewer} />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <MyBookings />
      </main>
    </div>
  );
}
