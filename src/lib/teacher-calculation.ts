import { eligibleMonth, effectiveRate, validMonth } from "./tuition-calculation";

export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export function money(value: number, allowNegative = false) {
  if (!Number.isFinite(value) || Math.abs(value) > 100_000_000 || (!allowNegative && value < 0) || Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) throw new Error("Enter a valid amount with at most two decimal places.");
  return roundMoney(value);
}
export function shiftMonth(month: string, offset: number) {
  if (!validMonth(month)) throw new Error("Choose a valid month.");
  const date = new Date(`${month}-01T00:00:00Z`); date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
export function currentMonth() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
}
export function currentDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
type Dated = { effectiveMonth: string };
export function effective<T extends Dated>(rows: T[], month: string): T | undefined {
  return rows.filter(r => r.effectiveMonth <= month).sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth))[0];
}
export function earning(normalFee: number, mode: string, value: number) {
  money(normalFee); money(value);
  if (mode === "PERCENT" && value <= 100) return roundMoney(normalFee * value / 100);
  if (mode === "FIXED") return value;
  throw new Error("Choose a percentage from 0 to 100, or a fixed amount.");
}
export type TeacherLine = { enrollmentId: string; studentId: string; studentName: string; feePlanId: string; subject: string; level: string; normalFee: number | null; rule: string; rate: number | null; amount: number | null };
export type TeacherCalculation = { teacherId: string; teacherName: string; month: string; mode: string; gross: number; students: number; enrolments: number; lines: TeacherLine[]; issues: string[] };
export type TeacherSource = {
  id: string; name: string; startMonth: string; endMonth: string | null;
  payArrangements: { effectiveMonth: string; mode: string; salary: number }[];
  subjectRates: { feePlanId: string; effectiveMonth: string; mode: string; value: number }[];
  assignments: { startMonth: string; endMonth: string | null; enrollment: {
    id: string; studentId: string; student: { name: string }; startMonth: string; endMonth: string | null;
    feePlan: { id: string; level: string; subject: { name: string }; rates: { effectiveMonth: string; amount: number }[] };
  } }[];
};
export function calculateTeacher(teacher: TeacherSource, month: string): TeacherCalculation {
  if (!validMonth(month)) throw new Error("Choose a valid month.");
  const active = eligibleMonth(teacher.startMonth, teacher.endMonth, month);
  const arrangement = active ? effective(teacher.payArrangements, month) : undefined;
  const issues: string[] = active && !arrangement ? ["Set a pay arrangement for this month."] : [];
  const seen = new Set<string>();
  const lines: TeacherLine[] = !active ? [] : teacher.assignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month) && eligibleMonth(a.enrollment.startMonth, a.enrollment.endMonth, month)).map(a => {
    const e = a.enrollment, p = e.feePlan;
    if (seen.has(e.id)) issues.push(`Duplicate teaching assignment: ${e.student.name}, ${p.subject.name}.`);
    seen.add(e.id);
    const fee = effectiveRate(p.rates, month)?.amount ?? null;
    const rate = effective(teacher.subjectRates.filter(r => r.feePlanId === p.id), month);
    if (arrangement?.mode === "COMMISSION" && (fee === null || !rate)) issues.push(`Missing ${fee === null ? "subject fee" : "commission rule"}: ${p.subject.name} · ${p.level}.`);
    return { enrollmentId: e.id, studentId: e.studentId, studentName: e.student.name, feePlanId: p.id, subject: p.subject.name, level: p.level,
      normalFee: fee, rule: arrangement?.mode === "SALARY" ? "SALARY" : rate?.mode ?? "MISSING", rate: rate?.value ?? null,
      amount: arrangement?.mode === "SALARY" ? 0 : fee !== null && rate ? earning(fee, rate.mode, rate.value) : null };
  }).sort((a, b) => a.subject.localeCompare(b.subject) || a.level.localeCompare(b.level) || a.studentName.localeCompare(b.studentName));
  return { teacherId: teacher.id, teacherName: teacher.name, month, mode: active ? arrangement?.mode ?? "MISSING" : "INACTIVE",
    gross: roundMoney(arrangement?.mode === "SALARY" ? arrangement.salary : lines.reduce((s, l) => s + (l.amount ?? 0), 0)),
    students: new Set(lines.map(l => l.studentId)).size, enrolments: lines.length, lines, issues: [...new Set(issues)] };
}
export function invoiceBalance(invoice: { status: string; items: { amount: number }[]; allocations: { amount: number }[] }) {
  const total = roundMoney(invoice.items.reduce((s, i) => s + i.amount, 0));
  const allocated = roundMoney(invoice.allocations.reduce((s, a) => s + a.amount, 0));
  const paid = invoice.status === "PAID" && !invoice.allocations.length ? total : allocated;
  return { total, paid, due: roundMoney(Math.max(0, total - paid)), legacyPaid: invoice.status === "PAID" && !invoice.allocations.length };
}
export function suggestOldest(budget: number, invoices: { id: string; due: number; month: string | null; issueDate: string }[]) {
  let remaining = money(budget);
  return [...invoices].sort((a, b) => (a.month ?? a.issueDate.slice(0, 7)).localeCompare(b.month ?? b.issueDate.slice(0, 7)) || a.issueDate.localeCompare(b.issueDate)).map(i => {
    const amount = roundMoney(Math.min(remaining, i.due)); remaining = roundMoney(remaining - amount);
    return { invoiceId: i.id, amount };
  });
}
export function settlementAmounts(gross: number, held: number, offset: number) {
  money(gross); money(held); money(offset);
  if (offset > gross || offset > held) throw new Error("Offset cannot exceed either the payable earnings or verified funds still held.");
  return { paidAmount: roundMoney(gross - offset), offsetAmount: offset, remainingHeld: roundMoney(held - offset) };
}
// A backdated handover must not spend funds which were received later, or
// funds already consumed by another handover/offset later in the timeline.
export function retainedAllowance(events: { date: string; amount: number }[], date: string) {
  const days = new Map<string, number>([[date, 0]]);
  for (const event of events) days.set(event.date, roundMoney((days.get(event.date) ?? 0) + event.amount));
  let balance = 0, available = Infinity;
  for (const [day, amount] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    balance = roundMoney(balance + amount);
    if (day >= date) available = Math.min(available, balance);
  }
  return Math.max(0, roundMoney(available));
}
export function delta(value: number, previous: number | null) {
  return previous === null ? { change: null, percent: null } : { change: roundMoney(value - previous), percent: previous === 0 ? null : roundMoney((value - previous) / previous * 100) };
}

/**
 * How much a fund movement reduces the money a teacher holds. Handovers and
 * offsets reduce it; an OPENING movement (parents' money the teacher already
 * held at go-live) adds to it. Every held-money total must go through this.
 */
export function fundMovementOut(m: { kind: string; amount: number }) {
  return m.kind === "OPENING" ? -m.amount : m.amount;
}
