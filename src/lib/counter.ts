/**
 * Readers for the Counter (staff home): find the family at the desk, show what
 * each child owes by month, this week's takings, and who is two or more months
 * behind. Everything is read from saved records; nothing here writes.
 */
import { prisma } from "./db";
import { invoiceBalance, roundMoney, currentDate, currentMonth } from "./teacher-calculation";
import { familiesBehind, familyKey } from "./outstanding";
import { phoneKey } from "./student-lifecycle";

const KL = "Asia/Kuala_Lumpur";
const unpaid = { status: { notIn: ["DRAFT", "PAID"] } };
export function serviceMonth(billingMonth: string | null, issueDate: Date) {
  return billingMonth ?? new Intl.DateTimeFormat("en-CA", { timeZone: KL, year: "numeric", month: "2-digit" }).format(issueDate).slice(0, 7);
}
const klDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: KL, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export type FamilyMatch = { key: string; parentName: string; parentPhone: string; children: string[]; owes: number };

/** Families whose child, parent, mobile or student ID matches the search. */
export async function findFamilies(query: string): Promise<FamilyMatch[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const digits = phoneKey(q);
  const matches = await prisma.student.findMany({
    where: { OR: [
      { name: { contains: q, mode: "insensitive" } }, { chineseName: { contains: q } }, { parentName: { contains: q, mode: "insensitive" } },
      { studentCode: { equals: q.toUpperCase() } },
      ...(digits.length >= 4 ? [{ phoneKey: { contains: digits } }, { contacts: { some: { phoneKey: { contains: digits } } } }] : []),
    ] },
    select: { id: true, phoneKey: true }, take: 60,
  });
  const keys = [...new Set(matches.map(familyKey))].slice(0, 8);
  const students = await prisma.student.findMany({
    where: { OR: [{ phoneKey: { in: keys } }, { id: { in: keys } }] },
    select: { id: true, name: true, phoneKey: true, parentName: true, parentPhone: true, status: true, invoices: { where: unpaid, include: { items: true, allocations: true } } },
    orderBy: { name: "asc" },
  });
  return keys.map(key => {
    const kids = students.filter(s => familyKey(s) === key);
    return { key, parentName: kids[0]?.parentName ?? "", parentPhone: kids[0]?.parentPhone ?? "", children: kids.map(k => k.name),
      owes: roundMoney(kids.reduce((s, k) => s + k.invoices.reduce((t, i) => t + invoiceBalance(i).due, 0), 0)) };
  }).filter(f => f.children.length);
}

export type SlipMonth = { month: string; state: "owed" | "paid" | "part" | "none"; amount: number; due: number; paidOn: string | null };
export type SlipChild = { id: string; name: string; code: string | null; level: string | null; status: string; owes: number; credit: number; months: SlipMonth[] };

/** One family's slip: every child, the months that matter, and what is owed. */
export async function familySlip(key: string) {
  const month = currentMonth();
  const students = await prisma.student.findMany({
    where: { OR: [{ phoneKey: key }, { id: key }] },
    select: { id: true, name: true, studentCode: true, schoolLevel: true, status: true, parentName: true, parentPhone: true, phoneKey: true,
      payments: { select: { amount: true, allocations: { select: { amount: true } } } },
      invoices: { where: { status: { not: "DRAFT" } }, include: { items: true, allocations: { include: { payment: { select: { receivedAt: true } } } } }, orderBy: [{ issueDate: "asc" }, { number: "asc" }] } },
    orderBy: { name: "asc" },
  });
  const kids = students.filter(s => familyKey(s) === key);
  if (!kids.length) return null;
  const lines = kids.flatMap(k => k.invoices.map(i => ({ studentId: k.id, invoice: i, month: serviceMonth(i.billingMonth, i.issueDate), ...invoiceBalance(i) })));
  // Columns: every month still owed, plus the current month, oldest first (at most six).
  const months = [...new Set([...lines.filter(l => l.due > 0).map(l => l.month), month])].sort().slice(-6);
  const children: SlipChild[] = kids.map(k => {
    const mine = lines.filter(l => l.studentId === k.id);
    return { id: k.id, name: k.name, code: k.studentCode, level: k.schoolLevel, status: k.status,
      owes: roundMoney(mine.reduce((s, l) => s + l.due, 0)),
      // Money received and not yet used on an invoice.
      credit: roundMoney(k.payments.reduce((s, p) => s + p.amount - p.allocations.reduce((t, a) => t + a.amount, 0), 0)),
      months: months.map(m => {
        const here = mine.filter(l => l.month === m);
        if (!here.length) return { month: m, state: "none" as const, amount: 0, due: 0, paidOn: null };
        const total = roundMoney(here.reduce((s, l) => s + l.total, 0)), due = roundMoney(here.reduce((s, l) => s + l.due, 0));
        const last = here.flatMap(l => l.invoice.allocations.map(a => a.payment.receivedAt)).sort((a, b) => b.getTime() - a.getTime())[0];
        return { month: m, state: due <= 0 ? "paid" as const : due < total ? "part" as const : "owed" as const, amount: total, due, paidOn: last ? klDate(last) : null };
      }) };
  });
  const open = lines.filter(l => l.due > 0);
  return { key, parentName: kids[0].parentName, parentPhone: kids[0].parentPhone, months, children,
    owes: roundMoney(children.reduce((s, c) => s + c.owes, 0)), credit: roundMoney(children.reduce((s, c) => s + c.credit, 0)), oldest: open.map(l => l.month).sort()[0] ?? null };
}

/** Monday to Sunday of the current week, with money taken on each day so far. */
export async function weekTakings() {
  const today = currentDate();
  const noon = new Date(`${today}T12:00:00+08:00`);
  const monday = new Date(noon); monday.setUTCDate(noon.getUTCDate() - ((noon.getUTCDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setUTCDate(monday.getUTCDate() + i); return d.toISOString().slice(0, 10); });
  const payments = await prisma.studentPayment.findMany({
    where: { receivedAt: { gte: new Date(`${days[0]}T00:00:00+08:00`), lt: new Date(new Date(`${days[6]}T00:00:00+08:00`).getTime() + 864e5) } },
    select: { id: true, amount: true, method: true, receivedAt: true, createdAt: true, student: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" },
  });
  const byDay = days.map(date => {
    const list = payments.filter(p => klDate(p.receivedAt) === date);
    return { date, total: roundMoney(list.reduce((s, p) => s + p.amount, 0)), count: list.length, past: date <= today, today: date === today };
  });
  const todays = payments.filter(p => klDate(p.receivedAt) === today).map(p => ({ id: p.id, name: p.student.name, studentId: p.student.id, amount: p.amount, method: p.method,
    time: p.createdAt.toLocaleTimeString("en-GB", { timeZone: KL, hour: "numeric", minute: "2-digit", hour12: true }) }));
  return { days: byDay, week: roundMoney(byDay.reduce((s, d) => s + d.total, 0)), today: todays };
}

/** Families two or more service months behind, whole balances, oldest first. */
export async function familiesTwoMonthsBehind(limit = 6) {
  const invoices = await prisma.invoice.findMany({ where: unpaid, include: { items: true, allocations: true, student: { select: { id: true, name: true, phoneKey: true, parentName: true } } } });
  const lines = invoices.map(i => ({ family: familyKey(i.student), month: serviceMonth(i.billingMonth, i.issueDate), due: invoiceBalance(i).due, student: i.student }));
  const behind = familiesBehind(lines, currentMonth());
  const groups = new Map<string, typeof behind.lines>();
  for (const l of behind.lines) groups.set(l.family, [...(groups.get(l.family) ?? []), l]);
  return [...groups.entries()].map(([key, ls]) => ({
    key, parentName: ls[0].student.parentName, children: [...new Set(ls.map(l => l.student.name))],
    months: [...new Set(ls.map(l => l.month))].sort(), owes: roundMoney(ls.reduce((s, l) => s + l.due, 0)),
  })).sort((a, b) => a.months[0].localeCompare(b.months[0]) || b.owes - a.owes).slice(0, limit);
}
