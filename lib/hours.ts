/**
 * ساعات العمل وفترات الحجز — مصدر واحد للخادم والواجهة.
 * الحجز يحجز مقعدًا لليوم (السعة يومية)، ووقت البدء يخبر الاستقبال متى يتوقّع المشترك.
 */
export const OPENING_HOUR = 8; // 08:00
export const CLOSING_HOUR = 20; // 20:00 — آخر بداية ممكنة 19:30
export const SLOT_MINUTES = 30;

const pad = (n: number) => String(n).padStart(2, "0");

/** كل أوقات البدء المتاحة: 08:00، 08:30 … 19:30 */
export const TIME_SLOTS: string[] = Array.from(
  { length: ((CLOSING_HOUR - OPENING_HOUR) * 60) / SLOT_MINUTES },
  (_, i) => {
    const m = OPENING_HOUR * 60 + i * SLOT_MINUTES;
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  }
);

/** الوقت الحالي بتوقيت ليبيا HH:MM */
export function nowInLibyaHHMM(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Tripoli",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

/** الفترات التي ما زال حجزها ممكنًا في تاريخ معيّن (اليوم: ما بعد الآن فقط) */
export function availableSlots(date: string, today: string, now: string = nowInLibyaHHMM()): string[] {
  return date === today ? TIME_SLOTS.filter((t) => t > now) : TIME_SLOTS;
}

const timeFormatter = new Intl.DateTimeFormat("ar-LY", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
/** "14:30" ← "2:30 م" */
export function formatSlot(hhmm: string): string {
  return timeFormatter.format(new Date(`1970-01-01T${hhmm}:00Z`));
}
