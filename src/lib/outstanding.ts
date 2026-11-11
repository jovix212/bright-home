/** Outstanding-fee ageing by service month (manual invoices use their issue month). */

export const AGE_BUCKETS = ["current", "1", "2", "3", "long"] as const;
export type AgeBucket = typeof AGE_BUCKETS[number];
export const AGE_LABELS: Record<AgeBucket, string> = { current: "This month or later", "1": "1 month overdue", "2": "2 months overdue", "3": "3 months overdue", long: "Over 3 months" };
// Money owed is always calendar red (DESIGN.md "Red Is Owed"); the label, not the colour, says how old it is.
export const AGE_TONES: Record<AgeBucket, "info" | "warning" | "danger"> = { current: "danger", "1": "danger", "2": "danger", "3": "danger", long: "danger" };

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

/** Filter value for "families who owe for two months or more". */
export const BEHIND_FILTER = "2plus";

/** Siblings share the parent mobile key; a student without one is their own family. */
export function familyKey(student: { id: string; phoneKey?: string | null }) {
  return student.phoneKey || student.id;
}

/**
 * Families with at least one unpaid service month `minMonths` or more before
 * `current`. The total is each such family's whole unpaid balance (every month,
 * every child), not only the overdue slice, so the figure matches what the
 * parent actually has to pay.
 */
export function familiesBehind<T extends { family: string; month: string; due: number }>(lines: T[], current: string, minMonths = 2) {
  const owing = lines.filter(l => l.due > 0);
  const behind = new Set(owing.filter(l => monthsBetween(l.month, current) >= minMonths).map(l => l.family));
  const kept = owing.filter(l => behind.has(l.family));
  return {
    families: behind.size,
    total: Math.round(kept.reduce((s, l) => s + l.due, 0) * 100) / 100,
    oldest: kept.map(l => l.month).sort()[0] as string | undefined,
    lines: kept,
  };
}
