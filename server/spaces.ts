import { and, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bookings, spaces } from "@/db/schema";

/** المساحات النشطة + إشغال يوم معيّن (تستخدمها الصفحة الرئيسية مباشرة و GET /api/spaces) */
export async function listPublicSpaces(date: string) {
  const booked = db
    .select({ spaceId: bookings.spaceId, n: count().as("n") })
    .from(bookings)
    .where(and(eq(bookings.bookingDate, date), eq(bookings.status, "confirmed")))
    .groupBy(bookings.spaceId)
    .as("booked");
  const rows = await db
    .select({
      id: spaces.id,
      name: spaces.name,
      type: spaces.type,
      capacity: spaces.capacity,
      booked: sql<number>`coalesce(${booked.n}, 0)::int`,
    })
    .from(spaces)
    .leftJoin(booked, eq(booked.spaceId, spaces.id))
    .where(eq(spaces.isActive, true))
    .orderBy(spaces.createdAt);
  return rows.map((r) => ({ ...r, remaining: Math.max(0, r.capacity - r.booked) }));
}
