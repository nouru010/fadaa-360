/** تاريخ اليوم بتوقيت ليبيا بصيغة YYYY-MM-DD (يُستخدم في الخادم والواجهة) */
export function todayInLibya(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tripoli" }).format(new Date());
}
