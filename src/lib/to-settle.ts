/**
 * "To settle" readers for the Students and Teachers workspace home pages.
 * Every item is computed from saved records; nothing here writes. Each item is
 * shown only to staff who hold the permission for the page it links to.
 */
import { myMonth } from "./malaysia-date";
import { prisma } from "./db";
import { hasPermission } from "./auth";
import { formatRM as rm } from "./format";

type SessionUser = { id: string; role: string };
import { FEATURES } from "@/config/features";
import { previewMonthlyBatch } from "./tuition-billing";
import { studentsForBillingMonth, eligibleMonth } from "./tuition-calculation";
import { invoiceBalance, roundMoney, shiftMonth, currentDate } from "./teacher-calculation";
import { teacherInclude, teacherMonth } from "./teacher-service";
import { unreadRemarks } from "./remarks";
import { BEHIND_FILTER, familiesBehind, familyKey } from "./outstanding";

/** Service month of a manual invoice: its issue month in Malaysian time. */
export function serviceMonthOf(d: Date) {
  return myMonth(d);
}

export type SettleTone = "danger" | "warning" | "brand" | "info";
export type SettleItem = { key: string; group: string; tone: SettleTone; count: number; title: string; detail: string; action: string; href: string; primary?: boolean };
export type SettleClear = { key: string; text: string };

export type PayState = "setup" | "approve" | "unpaid" | "paid" | "running" | "projected";
/**
 * One pay state per teacher month, in the order month-end work happens. The
 * month still under way is "running": its earnings are only so far, so it is
 * not offered for approval in lists (the statement keeps an explicit early path).
 */
export function teacherPayState(now: { issues: unknown[]; approved: { settlement: unknown } | null }, month: string, thisMonth: string): PayState {
  return now.issues.length ? "setup" : now.approved?.settlement ? "paid" : now.approved ? "unpaid" : month > thisMonth ? "projected" : month === thisMonth ? "running" : "approve";
}

const days = (n: number) => new Date(Date.now() - n * 864e5);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function studentPermissions(user: SessionUser) {
  const staff = user.role !== "TEACHER";
  const [monthly, accounts, outstanding, report] = await Promise.all([
    FEATURES.tuitionBilling ? hasPermission(user, "invoice.monthly.create") : false,
    FEATURES.studentAccounts && staff ? hasPermission(user, "account.manage") : false,
    FEATURES.studentAccounts ? hasPermission(user, "student.outstanding.view") : false,
    hasPermission(user, "report.view"),
  ]);
  return { staff, monthly, accounts, outstanding: outstanding || (staff && (accounts || report)) };
}

export async function studentsToSettle(user: SessionUser, month: string) {
  const can = await studentPermissions(user);
  const staffCanRegister = can.staff && await hasPermission(user, "student.create");
  const students = await prisma.student.findMany({ where: { active: true }, select: {
    id: true, phoneKey: true, status: true, registeredOn: true, createdAt: true,
    enrollments: { select: { startMonth: true, endMonth: true } },
    invoices: { where: { billingMonth: { not: null } }, select: { billingMonth: true } },
  } });
  const monthStudents = studentsForBillingMonth(students.map(s => ({ ...s, invoicedMonths: s.invoices.flatMap(i => i.billingMonth ? [i.billingMonth] : []) })), month);
  const [previews, remarks] = await Promise.all([can.monthly ? previewMonthlyBatch(monthStudents.map(s => s.id), month) : [], unreadRemarks(user)]);
  const registrations = staffCanRegister ? await prisma.registrationRequest.count({ where: { status: "PENDING" } }) : 0;
  const blocked = previews.filter(p => p.error), ready = previews.filter(p => !p.error && !p.existingId), invoiced = previews.filter(p => p.existingId);
  const readyTotal = roundMoney(ready.reduce((s, p) => s + p.total, 0));
  const noPrice = blocked.filter(p => /No fee set|switched off/.test(p.error ?? "")).length, twice = blocked.filter(p => /same subject twice/i.test(p.error ?? "")).length;
  const noSubjects = students.filter(s => !s.enrollments.length).length;
  const weekAgo = new Date(`${currentDate()}T12:00:00+08:00`); weekAgo.setUTCDate(weekAgo.getUTCDate() - 7);
  const since = weekAgo.toISOString().slice(0, 10);
  const newcomers = students.filter(s => s.status === "NEW" && ((s.registeredOn ?? "") >= since || s.createdAt >= days(7))).length;

  // Money owed: families with an unpaid service month two or more months back.
  // The amount is each such family's whole unpaid balance, the same figure
  // Unpaid fees shows for them, not only the overdue months.
  const [openInvoices, monthInvoices] = can.outstanding ? await Promise.all([
    prisma.invoice.findMany({ where: { status: { notIn: ["DRAFT", "PAID"] } }, select: { billingMonth: true, issueDate: true, status: true, student: { select: { id: true, phoneKey: true } }, items: { select: { amount: true } }, allocations: { select: { amount: true } } } }),
    prisma.invoice.findMany({ where: { billingMonth: month, status: { not: "DRAFT" } }, select: { status: true, items: { select: { amount: true } }, allocations: { select: { amount: true } } } }),
  ]) : [[], []];
  const behind = familiesBehind(openInvoices.map(i => ({ family: familyKey(i.student), month: i.billingMonth ?? serviceMonthOf(i.issueDate), due: invoiceBalance(i).due })), month);
  const families = behind.families, owedTotal = roundMoney(behind.total), oldest = behind.oldest;
  const billed = roundMoney(monthInvoices.reduce((s, i) => s + invoiceBalance(i).total, 0));
  const collected = roundMoney(monthInvoices.reduce((s, i) => s + invoiceBalance(i).paid, 0));

  const items: SettleItem[] = [];
  if (can.monthly && blocked.length) items.push({ key: "blocked", group: "Stops billing", tone: "danger", count: blocked.length, title: `${blocked.length === 1 ? "Student" : "Students"} can’t be billed for ${monthName(month)}`,
    detail: [noPrice && `${noPrice} ${noPrice === 1 ? "has" : "have"} no fee set for a subject`, twice && `${twice} ${twice === 1 ? "has" : "have"} the same subject twice`, blocked.length - noPrice - twice > 0 && `${blocked.length - noPrice - twice} other`].filter(Boolean).join(" · "),
    action: "Fix now", href: `/invoices/monthly?month=${month}&fix=1` });
  if (can.monthly && ready.length) items.push({ key: "ready", group: "Ready to go", tone: "brand", count: ready.length, title: `${ready.length === 1 ? "Invoice" : "Invoices"} ready to issue · ${rm(readyTotal)}`,
    detail: invoiced.length ? `${plural(invoiced.length, "student")} already invoiced for ${monthName(month)}` : `Nobody is invoiced for ${monthName(month)} yet`, action: "Review and issue", href: `/invoices/monthly?month=${month}` });
  if (can.outstanding && families) items.push({ key: "owed", group: "Money owed", tone: "danger", count: families, title: `${families === 1 ? "Family is" : "Families are"} overdue by 2 months or more · ${rm(owedTotal)}`,
    detail: `Full balance across their children · oldest unpaid month ${monthName(oldest)}`, action: "See who owes", href: `/invoices/outstanding?age=${BEHIND_FILTER}` });
  if (registrations) items.push({ key: "registrations", group: "To check", tone: "info", count: registrations, title: `Online ${registrations === 1 ? "registration" : "registrations"} from parents`, detail: "Approve to add the student, or decline", action: "Review", href: "/students/registrations" });
  if (noSubjects) items.push({ key: "subjects", group: "To check", tone: "warning", count: noSubjects, title: `Active ${noSubjects === 1 ? "student" : "students"} with no subjects`, detail: "They won’t be billed until subjects are added", action: "Add subjects", href: "/students?status=current&subjectId=none" });
  if (newcomers) items.push({ key: "new", group: "To check", tone: "info", count: newcomers, title: `New ${newcomers === 1 ? "student" : "students"} this week`, detail: "Confirm their details and parent contact", action: "Check", href: "/students?added=week" });
  if (remarks.total) items.push({ key: "remarks", group: "To read", tone: "info", count: remarks.total, title: `New ${remarks.total === 1 ? "remark" : "remarks"} on ${plural(remarks.students, "student")}`,
    detail: `Latest from ${remarks.latest[0].authorName} about ${remarks.latest[0].studentName}`, action: "Read",
    href: remarks.students === 1 ? `/students/${remarks.latest[0].studentId}?tab=remarks` : "#new-remarks" });
  if (items.length) items[0].primary = true;

  const clear: SettleClear[] = [];
  if (can.monthly && !blocked.length) clear.push({ key: "blocked", text: `Every enrolled student can be billed for ${monthName(month)}.` });
  if (can.monthly && !ready.length && monthStudents.length) clear.push({ key: "ready", text: `All ${monthName(month)} invoices are issued.` });

  return { can, items, clear, remarks: remarks.latest, cycle: {
    enrolled: monthStudents.length, invoiced: invoiced.length, ready: ready.length, blocked: blocked.length,
    billed, collected, owedThisMonth: roundMoney(billed - collected),
  } };
}

export async function studentActivityToday(limit = 6) {
  const today = currentDate();
  const start = new Date(`${today}T00:00:00+08:00`);
  const rows = await prisma.auditLog.findMany({ where: { createdAt: { gte: start }, OR: [{ entity: "Payment", action: "CREATE" }, { entity: "Invoice", action: "CREATE" }, { entity: "Student", action: "CREATE" }] }, orderBy: { createdAt: "desc" }, take: limit, select: { id: true, entity: true, entityId: true, summary: true, createdAt: true, studentId: true } });
  const [students, cancelled] = await Promise.all([
    prisma.student.findMany({ where: { id: { in: rows.flatMap(r => r.studentId ? [r.studentId] : []) } }, select: { id: true, name: true } }),
    // A payment cancelled later today still shows, marked as cancelled, so the feed never claims money that was reversed.
    prisma.auditLog.findMany({ where: { entity: "Payment", action: "DELETE", entityId: { in: rows.filter(r => r.entity === "Payment").map(r => r.entityId) } }, select: { entityId: true } }),
  ]);
  const names = new Map(students.map(s => [s.id, s.name]));
  const gone = new Set(cancelled.map(c => c.entityId));
  return rows.map(r => ({ id: r.id, studentId: r.studentId, studentName: r.studentId ? names.get(r.studentId) ?? null : null,
    ...activityLine(r.entity, r.summary), cancelled: r.entity === "Payment" && gone.has(r.entityId),
    time: r.createdAt.toLocaleTimeString("en-MY", { timeZone: "Asia/Kuala_Lumpur", hour: "numeric", minute: "2-digit" }) }));
}

/** One short line per event instead of the full audit sentence (which stays in the activity log). */
export function activityLine(entity: string, summary: string): { what: string; detail: string } {
  const rm = (text: string) => text.replace(/\.00\b/, "");
  if (entity === "Payment") {
    const m = summary.match(/Recorded (.+?) payment of (RM\s?[\d,.]+)/);
    const family = summary.match(/family payment of (RM\s?[\d,.]+)/);
    const applied = [...summary.matchAll(/to #(\d+)/g)].map(x => `#${x[1]}`);
    return { what: m ? `${rm(m[2])} paid · ${m[1]}` : "Payment recorded", detail: [family ? `Part of a family payment of ${rm(family[1])}` : "", applied.length ? `For invoice ${applied.join(", ")}` : "Kept as credit"].filter(Boolean).join(" · ") };
  }
  const cut = summary.search(/: |; | \(/);
  return { what: entity === "Invoice" ? "Invoice issued" : "Student registered", detail: cut > 0 ? summary.slice(0, cut) : summary };
}

export async function teachersToSettle(user: SessionUser, payMonth: string, thisMonth: string) {
  const canStatements = await hasPermission(user, "teacher.statement.manage");
  const teachers = await prisma.teacher.findMany({ include: teacherInclude, orderBy: { name: "asc" } });
  const rows = teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, payMonth)).map(t => ({ teacher: t, now: teacherMonth(t, payMonth) }));
  const by = (state: PayState) => rows.filter(r => teacherPayState(r.now, payMonth, thisMonth) === state);
  const sum = (list: typeof rows) => roundMoney(list.reduce((s, r) => s + r.now.payable, 0));
  const setup = by("setup"), approve = by("approve"), unpaid = by("unpaid"), paid = by("paid");
  const earned = sum(rows), paidOut = roundMoney(paid.reduce((s, r) => s + (r.now.approved?.settlement?.paidAmount ?? 0) + (r.now.approved?.settlement?.offsetAmount ?? 0), 0));
  const approvedCount = unpaid.length + paid.length;

  const items: SettleItem[] = [];
  if (setup.length) items.push({ key: "setup", group: "Stops pay", tone: "danger", count: setup.length, title: `${setup.length === 1 ? "Teacher has" : "Teachers have"} incomplete pay rules`,
    detail: `${setup.slice(0, 2).map(r => r.teacher.name).join(", ")}${setup.length > 2 ? ` and ${setup.length - 2} more` : ""} · earnings can’t be calculated until rules are set`,
    action: "Set pay rules", href: setup.length === 1 ? `/teachers/${setup[0].teacher.id}?month=${payMonth}&tab=setup&section=rules` : `/teachers?month=${payMonth}&pay=setup` });
  if (approve.length) items.push({ key: "approve", group: "Month-end pay", tone: "warning", count: approve.length, title: `${monthName(payMonth)} ${approve.length === 1 ? "statement" : "statements"} to approve · ${rm(sum(approve))}`,
    detail: "Check each teacher’s students and earnings, then approve", action: canStatements ? "Review and approve" : "View statements", href: `/teachers?month=${payMonth}&pay=approve` });
  if (unpaid.length) items.push({ key: "unpaid", group: "Month-end pay", tone: "brand", count: unpaid.length, title: `Approved, waiting for payout · ${rm(sum(unpaid))}`,
    detail: "Record each payout once the money has been paid", action: canStatements ? "Record payouts" : "View statements", href: `/teachers?month=${payMonth}&pay=unpaid` });
  if (items.length) items[0].primary = true;
  const clear: SettleClear[] = [];
  if (!setup.length && rows.length) clear.push({ key: "setup", text: "Every teacher has pay rules for this month." });
  if (!unpaid.length && approvedCount) clear.push({ key: "unpaid", text: "No approved statements are waiting for payout." });

  return { canStatements, items, clear, cycle: { teachers: rows.length, approved: approvedCount, toApprove: approve.length, toApproveSum: sum(approve), paid: paid.length, earned, paidOut } };
}

/** Distinct students taught in a month vs the month before (one student counts once). */
export async function centreHeadcount(month: string) {
  const prev = shiftMonth(month, -1);
  const rows = await prisma.teachingAssignment.findMany({ select: { startMonth: true, endMonth: true, enrollment: { select: { studentId: true, startMonth: true, endMonth: true } } } });
  const live = (m: string) => new Set(rows.filter(r => eligibleMonth(r.startMonth, r.endMonth, m) && eligibleMonth(r.enrollment.startMonth, r.enrollment.endMonth, m)).map(r => r.enrollment.studentId));
  const before = live(prev), now = live(month);
  return { prev, month, opening: before.size, closing: now.size, joined: [...now].filter(id => !before.has(id)).length, left: [...before].filter(id => !now.has(id)).length };
}

export async function classesThisWeek(limit = 6) {
  const today = new Date(`${currentDate()}T12:00:00+08:00`);
  const monday = new Date(today); monday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
  const from = monday.toISOString().slice(0, 10), to = sunday.toISOString().slice(0, 10);
  const sessions = await prisma.classSession.findMany({ where: { date: { gte: from, lte: to } }, orderBy: [{ date: "asc" }, { startTime: "asc" }], take: limit,
    select: { id: true, date: true, status: true, taughtBy: { select: { name: true } }, feePlan: { select: { label: true } }, records: { select: { status: true } } } });
  return { from, to, sessions: sessions.map(s => ({ ...s, attended: s.records.filter(r => r.status === "PRESENT" || r.status === "LATE").length, marked: s.records.length })) };
}

export function monthName(month: string | undefined) {
  if (!month) return "";
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "long", year: "numeric", timeZone: "UTC" });
}
