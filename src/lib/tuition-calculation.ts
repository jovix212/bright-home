export function validMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) >= 1900;
}

export function eligibleMonth(start: string, end: string | null, month: string): boolean {
  return validMonth(month) && start <= month && (!end || month < end);
}

export function studentsForBillingMonth<T extends {
  enrollments: { startMonth: string; endMonth: string | null }[];
  invoicedMonths?: string[];
}>(students: T[], month: string): T[] {
  if (!validMonth(month)) return [];
  return students.filter(student =>
    student.enrollments.some(enrollment => eligibleMonth(enrollment.startMonth, enrollment.endMonth, month)) ||
    student.invoicedMonths?.includes(month),
  );
}

export function monthsOverlap(start: string, end: string | null, otherStart: string, otherEnd: string | null): boolean {
  return (!end || otherStart < end) && (!otherEnd || start < otherEnd);
}

export function lineAmount(price: number, quantity: number): number {
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price * quantity * 100)) {
    throw new Error("Each extra needs a finite non-negative price and a positive quantity.");
  }
  return Math.round(price * quantity * 100) / 100;
}

export function effectiveRate<T extends { effectiveMonth: string; amount: number }>(rates: T[], month: string): T | undefined {
  if (!validMonth(month)) throw new Error("Choose a valid billing month.");
  return rates.filter(r => r.effectiveMonth <= month).sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth))[0];
}

export const TEACHER_BILLING_KEYS = ["invoice.monthly.create", "invoice.misc.add", "student.outstanding.view"] as const;
