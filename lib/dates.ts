/** تاريخ اليوم بتوقيت ليبيا بصيغة YYYY-MM-DD (يُستخدم في الخادم والواجهة) */
export function todayInLibya(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tripoli" }).format(new Date());
}

/** تاريخ YYYY-MM-DD بعد (أو قبل) عدد من الأيام */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
