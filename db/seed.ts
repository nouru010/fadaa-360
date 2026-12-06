import "dotenv/config";
import { db, pool } from "./index";
import { spaces } from "./schema";

const seedSpaces = [
  { name: "المساحة المشتركة — الطابق الأول", type: "seat" as const, capacity: 20 },
  { name: "غرفة الاجتماعات «بنغازي»", type: "meeting_room" as const, capacity: 8 },
  // سعة صغيرة عمدًا لاختبار حالة الامتلاء (409)
  { name: "ركن المكاتب الهادئ", type: "desk" as const, capacity: 3 },
];

async function main() {
  const existing = await db.select({ id: spaces.id }).from(spaces).limit(1);
  if (existing.length > 0) {
    console.log("المساحات موجودة مسبقًا — تم تخطي الزرع.");
  } else {
    await db.insert(spaces).values(seedSpaces);
    console.log(`تم زرع ${seedSpaces.length} مساحات.`);
  }
  const rows = await db.select({ id: spaces.id, name: spaces.name, capacity: spaces.capacity }).from(spaces);
  console.table(rows);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
