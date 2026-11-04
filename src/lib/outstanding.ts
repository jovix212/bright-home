/** Outstanding-fee ageing by service month (manual invoices use their issue month). */

export const AGE_BUCKETS = ["current", "1", "2", "3", "long"] as const;
export type AgeBucket = typeof AGE_BUCKETS[number];
export const AGE_LABELS: Record<AgeBucket, string> = { current: "Current month", "1": "1 month overdue", "2": "2 months overdue", "3": "3 months overdue", long: "Over 3 months" };
export const AGE_TONES: Record<AgeBucket, "info" | "warning" | "danger"> = { current: "info", "1": "warning", "2": "warning", "3": "danger", long: "danger" };

export function monthsBetween(from: string, to: string) {
  return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
}
export function ageBucket(serviceMonth: string, currentMonth: string): AgeBucket {
  const age = Math.max(0, monthsBetween(serviceMonth, currentMonth));
  return age === 0 ? "current" : age === 1 ? "1" : age === 2 ? "2" : age === 3 ? "3" : "long";
}
export function isAgeBucket(v: unknown): v is AgeBucket {
  return typeof v === "string" && (AGE_BUCKETS as readonly string[]).includes(v);
}
