import { prisma } from "./db";
import { teacherInclude, teacherMonth } from "./teacher-service";
import { currentDate, currentMonth, shiftMonth, invoiceBalance, roundMoney, delta, fundMovementOut } from "./teacher-calculation";
import { eligibleMonth, effectiveRate, validMonth } from "./tuition-calculation";
import type { ReportSection } from "@/components/operations/ReportTable";

export const REPORT_KINDS = ["overview", "enrolment", "teachers", "billing", "finance", "teacher"] as const;
export type ReportKind = typeof REPORT_KINDS[number];
export type ReportInput = { kind: ReportKind; month: string; subjectId?: string; level?: string; teacherId?: string; window?: "6" | "12"; period?: "day" | "year" };
export const FINANCE_PERIODS = [{ id: "day", label: "Daily" }, { id: "month", label: "Monthly" }, { id: "year", label: "Yearly" }] as const;
export type TuitionReport = { title: string; month: string; generatedAt: string; basis: string[]; scope: string; comparison: string; metrics: { label: string; value: number | null; money?: boolean; change?: number | null; percent?: number | null; note?: string }[]; chart: { month: string; students: number | null; enrolments: number | null; teachers: number | null; partial: boolean }[]; sections: ReportSection[] };
export function parseReport(params: URLSearchParams): ReportInput {
  const kind = params.get("kind") || "overview", month = params.get("month") || currentMonth();
  if (!(REPORT_KINDS as readonly string[]).includes(kind) || !validMonth(month)) throw new Error("Choose a valid report and month.");
  const window = params.get("window") || "6";
  if (window !== "6" && window !== "12") throw new Error("Choose a six- or twelve-month trend.");
  const input: ReportInput = { window, kind: kind as ReportKind, month, subjectId: params.get("subjectId") || undefined, level: params.get("level") || undefined, teacherId: params.get("teacherId") || undefined };
  if (["overview", "billing", "finance"].includes(kind) && (input.subjectId || input.level || input.teacherId)) throw new Error("Subject, form and teacher filters apply to enrolment and teaching reports. Centre finances use the whole centre.");
  if (kind === "teacher" && (!input.teacherId || input.subjectId || input.level)) throw new Error("Choose one teacher for the individual report.");
  const period = params.get("period") || "month";
  if (!["day", "month", "year"].includes(period)) throw new Error("Choose a daily, monthly or yearly view.");
  if (kind === "finance" && period !== "month") input.period = period as "day" | "year";
  return input;
}
const monthShort = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "short", year: "numeric", timeZone: "UTC" });
const monthLong = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "long", year: "numeric", timeZone: "UTC" });
function sum(rows: { amount: number }[]) { return roundMoney(rows.reduce((s, r) => s + r.amount, 0)); }
function dateMonth(date: Date) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).format(date).slice(0, 7); }
function dateLabel(date: Date) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(date); }
export async function buildTuitionReport(input: ReportInput): Promise<TuitionReport> {
  const { month, kind } = input;
  if (!validMonth(month)) throw new Error("Choose a valid month.");
  const data = await prisma.$transaction(async tx => {
    const [teachers, enrollments, invoices, payments, expenses, movements] = await Promise.all([
      tx.teacher.findMany({ where: input.kind === "teacher" ? { id: input.teacherId } : undefined, include: teacherInclude, orderBy: { name: "asc" } }),
      input.kind === "teacher" ? Promise.resolve([]) : tx.studentEnrollment.findMany({ include: { student: true, feePlan: { include: { subject: true, rates: true } }, teachingAssignments: { include: { teacher: true } } } }),
      input.kind === "teacher" ? Promise.resolve([]) : tx.invoice.findMany({ include: { student: true, items: true, allocations: true }, orderBy: { number: "asc" } }),
      tx.studentPayment.findMany({ where: input.kind === "teacher" ? { teacherId: input.teacherId } : undefined, include: { student: true, allocations: true, teacher: true }, orderBy: { receivedAt: "asc" } }),
      ["finance", "overview"].includes(input.kind) ? tx.expense.findMany({ orderBy: { date: "asc" } }) : Promise.resolve([]),
      tx.teacherFundMovement.findMany({ where: input.kind === "teacher" ? { teacherId: input.teacherId } : undefined, include: { teacher: true }, orderBy: { date: "asc" } }),
    ]);
    return { teachers, enrollments, invoices, payments, expenses, movements };
  }, { isolationLevel: "RepeatableRead", timeout: 30000 });
  const { teachers, enrollments, invoices, payments, expenses, movements } = data;
  if (input.teacherId && !teachers.some(t => t.id === input.teacherId)) throw new Error("Teacher not found.");
  const previousMonth = shiftMonth(month, -1), today = currentDate(), partial = month === currentMonth();
  const labels = { overview: "Centre overview", enrolment: "Enrolment & subject demand", teachers: "Teaching workload by subject", billing: "Billing & collections", finance: "Profit & loss · management view", teacher: "Teacher monthly report" };
  const basis = ["Monthly subject enrolments; one student may have several subjects. End month is exclusive. Attendance is not used.", "Historical counts are reconstructed from saved dated enrolments and teaching assignments. Periods before the first saved enrolment are N/A."];
  const report: TuitionReport = { title: labels[kind], month, generatedAt: new Date().toISOString(), scope: "Whole centre", comparison: kind === "enrolment" ? `Subject demand compares against ${previousMonth}. Current-month counts are live; future periods are not observed results.` : "Counts follow the selected service month. Trend tables use saved dated records; the current month is live and future periods are not observed results.", basis, metrics: [], chart: [], sections: [] };
  if (kind === "teacher") {
    const t = teachers[0], calc = teacherMonth(t, month), before = previousMonth >= t.startMonth && previousMonth <= currentMonth() ? teacherMonth(t, previousMonth) : null;
    const held = roundMoney(sum(payments.filter(p => p.holder === "TEACHER")) - movements.reduce((s, m) => s + fundMovementOut(m), 0));
    report.scope = t.name; report.title = `${t.name} — monthly teaching report`;
    report.metrics = [{ label: "Unique students", value: calc.students, ...delta(calc.students, before?.students ?? null) }, { label: "Subject enrolments", value: calc.enrolments }, { label: "Teacher earnings", value: calc.issues.length ? null : calc.payable, money: true }, { label: "Verified funds still held · now", value: held, money: true }];
    report.basis.push("Percentage commission uses normal subject fees, before discounts, regardless of parent payment. Salary is not allocated to individual subjects.", calc.approved ? `Earnings and student roster use the approved statement snapshot dated ${dateLabel(calc.approved.approvedAt)}. Explicit adjustments remain separate.` : "Earnings are a preview. Complete setup and approve the monthly statement to preserve it.", "Fund custody balance covers all dates as of generation; payment and movement rows below use the selected calendar month.");
    report.sections.push({ title: "Monthly subject enrolments", columns: ["Student", "Subject", "Form", "Normal fee (RM)", "Rule", "Rule value", "Earnings (RM)"], rows: calc.lines.map(l => [l.studentName, l.subject, l.level, l.normalFee, l.rule, l.rate, calc.mode === "SALARY" ? null : l.amount]) });
    report.sections.push({ title: "Statement", columns: ["Item", "Amount (RM)", "Details"], rows: [["Gross earnings", calc.issues.length ? null : calc.gross, calc.mode], ...(calc.approved?.adjustments.map(a => ["Adjustment", a.amount, a.reason]) ?? []), ["Total payable", calc.issues.length ? null : calc.payable, calc.approved ? "Approved" : "Preview"], ["Collection offset", calc.approved?.settlement?.offsetAmount ?? null, calc.approved?.settlement?.reference ?? "Unsettled"], ["Paid to teacher", calc.approved?.settlement?.paidAmount ?? null, calc.approved?.settlement ? dateLabel(calc.approved.settlement.date) : "Unsettled"]] });
    const yearMonths = Array.from({ length: 12 }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`);
    const yearValues = yearMonths.map(m => m < t.startMonth || m > currentMonth() ? null : teacherMonth(t, m));
    const planIds = [...new Set(yearValues.flatMap(c => c?.lines.map(l => l.feePlanId) ?? []))];
    report.sections.push({ title: "Yearly subject enrolment trend", columns: ["Subject", "Form", ...yearMonths], rows: planIds.map(planId => { const l = yearValues.flatMap(c => c?.lines ?? []).find(l => l.feePlanId === planId)!; return [l.subject, l.level, ...yearValues.map(c => c ? c.lines.filter(l => l.feePlanId === planId).length : null)]; }) });
    report.sections.push({ title: "Verified payments collected this month", columns: ["Date", "Student", "Method", "Amount (RM)", "Destination", "Reference"], rows: payments.filter(p => dateMonth(p.receivedAt) === month).map(p => [dateLabel(p.receivedAt), p.student.name, p.method, p.amount, p.holder === "TEACHER" ? "Teacher-held" : "Direct to centre", p.reference ?? ""]) });
    report.sections.push({ title: "Collection handovers and offsets this month", columns: ["Date", "Movement", "Amount (RM)", "Reference"], rows: movements.filter(m => dateMonth(m.date) === month).map(m => [dateLabel(m.date), m.kind, m.amount, m.reference]) });
    return report;
  }
  const firstMonth = [...enrollments.map(e => e.startMonth)].sort()[0];
  const financialFirstMonth = [...enrollments.map(e => e.startMonth), ...invoices.map(i => i.billingMonth ?? dateMonth(i.issueDate)), ...expenses.map(e => dateMonth(e.date))].sort()[0];
  const matches = (e: typeof enrollments[number], m: string) => (!input.subjectId || e.feePlan.subjectId === input.subjectId) && (!input.level || e.feePlan.level === input.level) && (!input.teacherId || e.teachingAssignments.some(a => a.teacherId === input.teacherId && eligibleMonth(a.startMonth, a.endMonth, m)));
  const inMonth = (m: string) => enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, m) && matches(e, m));
  const current = inMonth(month), previous = inMonth(previousMonth), knownBefore = Boolean(firstMonth && previousMonth >= firstMonth && previousMonth <= currentMonth());
  const studentCount = new Set(current.map(e => e.studentId)).size;
  if (kind === "enrolment" || kind === "teachers") report.scope = [input.subjectId ? enrollments.find(e => e.feePlan.subjectId === input.subjectId)?.feePlan.subject.name ?? "Selected subject" : "All subjects", input.level || "All forms", input.teacherId ? teachers.find(t => t.id === input.teacherId)?.name : "All teachers"].filter(Boolean).join(" · ");
  if (month > currentMonth()) report.basis.push("Future service month: enrolments and earnings are planned values; trend observations are N/A.");
  const window = input.window === "12" ? 12 : 6;
  const months = Array.from({ length: window }, (_, i) => shiftMonth(month, i - window + 1));
  report.chart = months.map(m => { const rows = inMonth(m), known = Boolean(firstMonth && m >= firstMonth && m <= currentMonth()); return { month: m, students: known ? new Set(rows.map(e => e.studentId)).size : null, enrolments: known ? kind === "teachers" ? rows.filter(e => e.teachingAssignments.some(a => eligibleMonth(a.startMonth, a.endMonth, m) && eligibleMonth(a.teacher.startMonth, a.teacher.endMonth, m))).length : rows.length : null, teachers: known ? new Set(rows.flatMap(e => e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, m) && eligibleMonth(a.teacher.startMonth, a.teacher.endMonth, m)).map(a => a.teacherId))).size : null, partial: m === currentMonth() }; });
  const selectedTeachers = teachers.filter(t => (!input.teacherId || t.id === input.teacherId) && eligibleMonth(t.startMonth, t.endMonth, month));
  const calculations = selectedTeachers.map(t => ({ teacher: t, calc: teacherMonth(t, month) }));
  const scopedLines = (c: typeof calculations[number]["calc"]) => c.lines.filter(l => (!input.subjectId || enrollments.some(e => e.feePlanId === l.feePlanId && e.feePlan.subjectId === input.subjectId)) && (!input.level || l.level === input.level));
  /** Enrolments in a month with no fee, or not exactly one teacher. Their teacher pay is not counted. */
  const setupGaps = (m: string) => inMonth(m).filter(e => !effectiveRate(e.feePlan.rates, m) || e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, m) && eligibleMonth(a.teacher.startMonth, a.teacher.endMonth, m)).length !== 1).length;
  const missing = current.filter(e => !effectiveRate(e.feePlan.rates, month) || e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month) && eligibleMonth(a.teacher.startMonth, a.teacher.endMonth, month)).length !== 1);

  /** One service month of the management P&L: issued fees less teacher earnings and expenses. */
  function financeMonth(m: string) {
    if (!financialFirstMonth || m < financialFirstMonth || m > currentMonth()) return null;
    const fees = roundMoney(issued.filter(i => (i.billingMonth ?? dateMonth(i.issueDate)) === m).reduce((s, i) => s + sum(i.items), 0));
    const costs = teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, m)).map(t => teacherMonth(t, m));
    const incomplete = costs.some(c => c.issues.length), gaps = setupGaps(m);
    const teacherPay = incomplete ? null : roundMoney(costs.reduce((s, c) => s + c.payable, 0)), spent = sum(expenses.filter(e => dateMonth(e.date) === m));
    return { fees, teacherPay, spent, gaps, net: teacherPay === null ? null : roundMoney(fees - teacherPay - spent),
      status: [m === currentMonth() ? "In progress" : teacherPay === null ? "Teacher pay setup incomplete" : costs.some(c => !c.approved) ? "Includes unapproved teacher pay" : "Complete", gaps ? `leaves out ${gaps} enrolment${gaps === 1 ? "" : "s"} missing setup` : ""].filter(Boolean).join(" · ") };
  }
  function financeYear() {
    const year = month.slice(0, 4), yearMonths = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
    const rows = yearMonths.map(m => ({ m, f: financeMonth(m) })), seen = rows.filter(r => r.f), counted = seen.filter(r => r.f!.net !== null);
    const fees = roundMoney(seen.reduce((s, r) => s + r.f!.fees, 0)), spent = roundMoney(seen.reduce((s, r) => s + r.f!.spent, 0));
    const pay = roundMoney(counted.reduce((s, r) => s + r.f!.teacherPay!, 0)), net = roundMoney(counted.reduce((s, r) => s + r.f!.net!, 0));
    const left = seen.filter(r => r.f!.net === null).map(r => monthShort(r.m));
    const monthsNote = left.length ? ` · leaves out ${left.join(", ")}` : "";
    const gapMonths = counted.filter(r => r.f!.gaps).map(r => monthShort(r.m));
    const gapNote = gapMonths.length ? `Leaves out enrolments still missing a fee or teacher in ${gapMonths.join(", ")}` : undefined;
    const byCategory = [...expenses.filter(e => dateMonth(e.date).startsWith(year)).reduce((map, e) => map.set(e.category, (map.get(e.category) ?? 0) + e.amount), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
    return { title: `Profit & loss · ${year}`, period: year, comparison: "Each month uses its service month for fees and teacher pay, and the expense date for expenses.",
      metrics: [{ label: `Fees issued · ${year}`, value: fees, money: true }, { label: `Teacher pay${monthsNote}`, value: counted.length ? pay : null, money: true, note: gapNote }, { label: `Other expenses · ${year}`, value: spent, money: true }, { label: `Net profit / loss${monthsNote}`, value: counted.length ? net : null, money: true, note: gapNote }],
      sections: [
        { title: `Month by month · ${year}`, columns: ["Month", "Fees issued (RM)", "Teacher pay (RM)", "Other expenses (RM)", "Net profit / loss (RM)", "Status"], rows: [
          ...seen.map(({ m, f }) => [monthShort(m), f!.fees, f!.teacherPay, f!.spent, f!.net, f!.status]),
          ["Total", fees, counted.length ? pay : null, spent, counted.length ? net : null, left.length ? `Leaves out ${left.join(", ")}` : ""],
        ] },
        { title: `Other expenses by category · ${year}`, columns: ["Category", "Amount (RM)"], rows: byCategory.map(([c, a]) => [c, roundMoney(a)]) },
      ] as ReportSection[],
      basis: ["Profit & loss = fees issued − teacher pay − other expenses. This is a management view for the centre, not audited accounts.", "Months before the first saved fee, enrolment or expense, and months still to come, are not listed.", "Teacher pay uses approved statements, or the calculated amount where a month is not approved yet. A month whose teacher pay can’t be calculated is left out of the yearly teacher pay and profit totals."] };
  }
  function financeDays() {
    const day = (d: Date) => dateLabel(d), inThisMonth = (d: Date) => dateMonth(d) === month;
    const paid = payments.filter(p => inThisMonth(p.receivedAt));
    const payouts = teachers.flatMap(t => t.statements.flatMap(st => st.settlement && inThisMonth(st.settlement.date) ? [{ teacher: t.name, statementMonth: st.month, ...st.settlement }] : []));
    const spentRows = expenses.filter(e => inThisMonth(e.date));
    const dates = [...new Set([...paid.map(p => day(p.receivedAt)), ...payouts.map(p => day(p.date)), ...spentRows.map(e => day(e.date))])].sort();
    const totals = { in: sum(paid), pay: roundMoney(payouts.reduce((s, p) => s + p.paidAmount + p.offsetAmount, 0)), spent: sum(spentRows) };
    const net = roundMoney(totals.in - totals.pay - totals.spent);
    const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-MY", { weekday: "short", timeZone: "UTC" });
    return { title: `Profit & loss · daily, ${monthLong(month)}`, period: month, comparison: "Daily figures follow the date money was received or paid out.",
      metrics: [{ label: "Money received from parents", value: totals.in, money: true }, { label: "Teacher pay paid out", value: totals.pay, money: true }, { label: "Other expenses", value: totals.spent, money: true }, { label: "Net for the month", value: net, money: true }],
      sections: [
        { title: `Day by day · ${monthLong(month)}`, columns: ["Date", "Day", "Received (RM)", "Teacher pay (RM)", "Other expenses (RM)", "Net (RM)"], rows: [
          ...dates.map(d => { const i = sum(paid.filter(p => day(p.receivedAt) === d)), t = roundMoney(payouts.filter(p => day(p.date) === d).reduce((s, p) => s + p.paidAmount + p.offsetAmount, 0)), x = sum(spentRows.filter(e => day(e.date) === d)); return [d, weekday(d), i, t, x, roundMoney(i - t - x)]; }),
          ["Total", "", totals.in, totals.pay, totals.spent, net],
        ] },
        { title: "Money received from parents", columns: ["Date", "Student", "Method", "Amount (RM)", "Who has it", "Reference"], rows: paid.map(p => [day(p.receivedAt), p.student.name, p.method, p.amount, p.holder === "TEACHER" ? `Teacher (${p.teacher?.name ?? "unknown"})` : "Centre", p.reference ?? ""]) },
        { title: "Teacher pay paid out", columns: ["Date", "Teacher", "For month", "Paid (RM)", "Kept from parent money (RM)", "Reference"], rows: payouts.map(p => [day(p.date), p.teacher, monthShort(p.statementMonth), p.paidAmount, p.offsetAmount, p.reference]) },
        { title: "Other expenses", columns: ["Date", "Vendor", "Category", "Description", "Amount (RM)"], rows: spentRows.map(e => [day(e.date), e.vendor, e.category, e.description ?? "", e.amount]) },
      ] as ReportSection[],
      basis: ["Daily view counts money on the day it moved: parent payments when received, teacher pay when paid out, expenses on their date. Fees invoiced but not yet paid are not counted here; see the monthly view for that.", "Money a teacher collected counts as received on the day the parent paid. If the teacher keeps it as pay, it is counted as teacher pay on the payout date.", "Days with no money in or out are left out."] };
  }
  if (kind === "enrolment") {
    const planIds = [...new Set([...current, ...previous].map(e => e.feePlanId))];
    report.sections.push({ title: "Subject and form demand", columns: ["Subject", "Form", "This month", "Previous month", "Change", "Change (%)", "Teachers", "Normal fee (RM)"], rows: planIds.map(id => {
      const e = [...current, ...previous].find(e => e.feePlanId === id)!, now = current.filter(e => e.feePlanId === id), before = previous.filter(e => e.feePlanId === id), d = delta(now.length, knownBefore ? before.length : null);
      return [e.feePlan.subject.name, e.feePlan.level, now.length, knownBefore ? before.length : null, d.change, d.percent, new Set(now.flatMap(e => e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month)).map(a => a.teacherId))).size, effectiveRate(e.feePlan.rates, month)?.amount ?? null];
    }) });
    report.sections.push({ title: "Monthly student roster", columns: ["Student", "Subject", "Form", "Teacher", "First month", "First inactive month"], rows: current.sort((a, b) => a.student.name.localeCompare(b.student.name)).map(e => [e.student.name, e.feePlan.subject.name, e.feePlan.level, e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month)).map(a => a.teacher.name).join(", ") || "Unassigned", e.startMonth, e.endMonth]) });
    report.sections.push({ title: "Enrolment movements (subject level)", columns: ["Student", "Subject", "Form", "Movement", "Effective month"], rows: enrollments.filter(e => matches(e, month) && (e.startMonth === month || e.endMonth === month)).map(e => [e.student.name, e.feePlan.subject.name, e.feePlan.level, e.startMonth === month ? "Subject starts" : "Subject ends before this month", e.startMonth === month ? e.startMonth : e.endMonth]) });
    report.sections.find(s => s.title === "Monthly student roster")!.cellLinks = current.map(e => [`/students/${e.studentId}`]);
    report.sections.find(s => s.title === "Subject and form demand")!.cellLinks = planIds.map(id => {
      const e = [...current, ...previous].find(e => e.feePlanId === id)!;
      const query = new URLSearchParams({ kind: "enrolment", month, window: String(window), subjectId: e.feePlan.subjectId, level: e.feePlan.level, ...(input.teacherId ? { teacherId: input.teacherId } : {}) });
      const teachingQuery = new URLSearchParams(query); teachingQuery.set("kind", "teachers");
      return [null, null, `/reports?${query}#monthly-roster`, null, null, null, `/reports?${teachingQuery}`];
    });
    report.basis.push("Teacher salaries are not allocated to subjects/forms. Filtered salary costs are N/A. Subject movement rows do not imply a student left or joined the centre.");
  }
  if (kind === "overview") {
    // Overview is a concise centre snapshot; detailed registers belong to their own tabs.
    report.chart = [];
    report.sections = [];
    report.metrics = [
      { label: "Enrolled students", value: studentCount },
      { label: "Subjects running", value: new Set(current.map(e => e.subjectId)).size },
      { label: "Teaching this month", value: calculations.length },
      { label: "Enrolments needing setup", value: missing.length },
    ];
  } else if (kind === "enrolment") {
    report.metrics = [
      { label: "Enrolled students", value: studentCount },
      { label: "Subject enrolments", value: current.length },
      { label: "Subjects starting", value: current.filter(e => e.startMonth === month).length },
      { label: "Subjects ending", value: enrollments.filter(e => matches(e, month) && e.endMonth === month).length },
    ];
  } else if (kind === "teachers") {
    const workload = calculations.map(({ teacher, calc }) => ({ teacher, calc, lines: scopedLines(calc) }))
      .filter(c => !input.subjectId && !input.level || c.lines.length > 0);
    report.metrics = [
      { label: "Teachers with assigned students", value: workload.filter(c => c.lines.length > 0).length },
      { label: "Subjects covered", value: new Set(workload.flatMap(c => c.lines.map(l => l.feePlanId))).size },
      { label: "Unassigned enrolments", value: current.filter(e => !e.teachingAssignments.some(a => eligibleMonth(a.startMonth, a.endMonth, month) && eligibleMonth(a.teacher.startMonth, a.teacher.endMonth, month))).length },
    ];
    report.sections = [{ title: "Teacher workload by subject and form", columns: ["Teacher", "Subject", "Form", "Students", "Pay basis", "Statement"],
      rows: workload.flatMap(({ teacher, calc, lines }) => {
        const keys = [...new Set(lines.map(l => l.feePlanId))];
        return keys.map(key => { const group = lines.filter(l => l.feePlanId === key), first = group[0];
          return [teacher.name, first.subject, first.level, new Set(group.map(l => l.studentId)).size, calc.mode === "SALARY" ? "Monthly salary" : "Subject commission", calc.approved?.settlement ? "Settled" : calc.approved ? "Approved" : "Preview"];
        });
      }) }];
    const teacherHistory = teachers.filter(t => !input.teacherId || t.id === input.teacherId).map(teacher => ({ teacher, values: months.map(m => firstMonth && m >= firstMonth && m >= teacher.startMonth && m <= currentMonth() ? teacherMonth(teacher, m) : null) }));
    const trendRows = teacherHistory.flatMap(({ teacher, values }) => {
      const keys = [...new Set(values.flatMap(value => value ? scopedLines(value).map(l => l.feePlanId) : []))];
      return keys.map(key => { const first = values.flatMap(value => value?.lines ?? []).find(l => l.feePlanId === key)!;
        return [teacher.name, first.subject, first.level, ...values.map(value => value ? value.lines.filter(l => l.feePlanId === key).length : null)];
      });
    });
    report.sections.unshift({ title: `${window}-month teaching workload trend`, columns: ["Teacher", "Subject", "Form", ...months], rows: trendRows });
    report.chart = [];
  } else report.chart = [];
  const issued = invoices.filter(i => i.status !== "DRAFT"), monthlyInvoices = issued.filter(i => (i.billingMonth ?? dateMonth(i.issueDate)) === month);
  if (["overview", "billing"].includes(kind)) {
    const unpaid = issued.map(i => ({ i, b: invoiceBalance(i) })).filter(r => r.b.due > 0);
    const billedStudents = new Set(monthlyInvoices.filter(i => i.billingMonth === month).map(i => i.studentId));
    const uncovered = [...new Map(current.filter(e => !billedStudents.has(e.studentId)).map(e => [e.studentId, e])).values()];
    const monthPayments = payments.filter(p => dateMonth(p.receivedAt) === month);
    const credits = payments.map(p => ({ p, credit: roundMoney(p.amount - p.allocations.reduce((s, a) => s + a.amount, 0)) })).filter(r => r.credit > 0);
    if (kind === "billing") report.metrics = [{ label: "Issued fees · selected service month", value: roundMoney(monthlyInvoices.reduce((s, i) => s + sum(i.items), 0)), money: true }, { label: "Verified cash received · selected month", value: sum(monthPayments), money: true }, { label: "All unpaid issued invoices · now", value: roundMoney(unpaid.reduce((s, r) => s + r.b.due, 0)), money: true }, { label: "Unused student credit · now", value: roundMoney(credits.reduce((s, r) => s + r.credit, 0)), money: true }];
    report.sections.push({ title: "Billing coverage — eligible students without a monthly invoice", columns: ["Student", "Parent", "Phone", "Subject enrolments", "Service month"], rows: uncovered.map(e => [e.student.name, e.student.parentName, e.student.parentPhone, current.filter(x => x.studentId === e.studentId).length, month]) });
    report.sections.push({ title: "Outstanding invoices and ageing — current balances, all service months", columns: ["Invoice", "Student", "Parent phone", "Service month", "Due date", "Invoice (RM)", "Paid (RM)", "Outstanding (RM)", "Ageing"], rows: unpaid.map(({ i, b }) => { const due = i.dueDate ? dateLabel(i.dueDate) : null, days = due ? Math.max(0, Math.floor((Date.parse(today) - Date.parse(due)) / 86400000)) : null; return [`#${i.number}`, i.student.name, i.student.parentPhone, i.billingMonth ?? dateMonth(i.issueDate), due, b.total, b.paid, b.due, days === null ? "No due date" : due! >= today ? "Not overdue" : days <= 30 ? "1–30 days" : days <= 60 ? "31–60 days" : days <= 90 ? "61–90 days" : "90+ days"]; }) });
    report.sections.push({ title: "Verified payments received — selected calendar month", columns: ["Date", "Student", "Method", "Received (RM)", "Destination", "Teacher", "Reference"], rows: monthPayments.map(p => [dateLabel(p.receivedAt), p.student.name, p.method, p.amount, p.holder, p.teacher?.name ?? "", p.reference ?? ""]) });
    report.sections.find(s => s.title === "Outstanding invoices and ageing — current balances, all service months")!.cellLinks = unpaid.map(({ i }) => [`/invoices/${i.id}`, `/students/${i.studentId}#student-account`]);
    report.sections.push({ title: "Student credit — current unused balances", columns: ["Student", "Payment date", "Method", "Unused credit (RM)"], rows: credits.map(({ p, credit }) => [p.student.name, dateLabel(p.receivedAt), p.method, credit]) });
    report.basis.push("Billing uses service month (manual invoices use issue month); draft invoices are excluded. Cash uses actual recorded payment dates. Debt, ageing and credit show current balances across all months, not reconstructed historical balances.", "Previously paid invoices without ledger payments stay settled; they are not fabricated as new cash received. Recording ledger payments begins with this module.");
  }
  if (kind === "finance" && input.period) {
    const view = input.period === "year" ? financeYear() : financeDays();
    report.title = view.title; report.month = view.period; report.comparison = view.comparison;
    report.metrics = view.metrics; report.sections = view.sections; report.basis.push(...view.basis);
    if (partial || (input.period === "year" && month.slice(0, 4) === currentMonth().slice(0, 4))) report.basis.push(`Figures are as at ${today}; the current ${input.period === "year" ? "year" : "month"} is still in progress.`);
    return report;
  }
  if (["overview", "finance"].includes(kind)) {
    const billed = roundMoney(monthlyInvoices.reduce((s, i) => s + sum(i.items), 0)), teacherIncomplete = calculations.some(c => c.calc.issues.length), teacherCost = teacherIncomplete ? null : roundMoney(calculations.reduce((s, c) => s + c.calc.payable, 0));
    const expenseRows = expenses.filter(e => dateMonth(e.date) === month), expenseTotal = sum(expenseRows);
    const gap = missing.length ? `Leaves out ${missing.length} subject enrolment${missing.length === 1 ? "" : "s"} still missing a fee or teacher (listed below)` : undefined;
    if (kind === "finance") report.metrics = [{ label: "Issued fees · service month", value: billed, money: true }, { label: "Teacher earnings · approved + preview", value: teacherCost, money: true, note: gap }, { label: "Recorded expenses · calendar month", value: expenseTotal, money: true }, { label: "Net profit / loss · fees less teacher pay and expenses", value: teacherCost === null ? null : roundMoney(billed - teacherCost - expenseTotal), money: true, note: gap }];
    report.sections.push({ title: "Issued fee lines — selected service month", columns: ["Invoice", "Student", "Line", "Type", "Amount (RM)"], rows: monthlyInvoices.flatMap(i => i.items.map(l => [`#${i.number}`, i.student.name, l.description, l.kind, l.amount])) });
    report.sections.push({ title: "Teacher costs — selected service month", columns: ["Teacher", "Basis", "Gross (RM)", "Adjustments (RM)", "Total (RM)", "Status"], rows: calculations.map(({ teacher: t, calc: c }) => [t.name, c.mode, c.issues.length ? null : c.gross, c.adjustment, c.issues.length ? null : c.payable, c.issues.length ? "Setup incomplete" : c.approved ? "Approved" : "Preview estimate"]) });
    report.sections.push({ title: "Recorded expenses — selected calendar month", columns: ["Date", "Vendor", "Category", "Description", "Amount (RM)"], rows: expenseRows.map(e => [dateLabel(e.date), e.vendor, e.category, e.description ?? "", e.amount]) });
    report.sections.push({ title: "Financial comparison", columns: ["Measure", "Amount (RM)", "Basis"], rows: [["Issued fees", billed, "Service month; drafts excluded"], ["Teacher earnings", teacherCost, "Approved snapshots plus preview estimates; independent of parent payment"], ["Recorded expenses", expenseTotal, "Expense entry dates"], ["Fees less recorded costs", teacherCost === null ? null : roundMoney(billed - teacherCost - expenseTotal), "Management comparison only; not formal P&L"], ["Verified cash received", sum(payments.filter(p => dateMonth(p.receivedAt) === month)), "Ledger payment dates; excludes old paid statuses without payment records"]] });
    report.sections.push({ title: `${window}-month fees and costs trend`, columns: ["Month", "Issued fees (RM)", "Change in fees (%)", "Teacher earnings (RM)", "Expenses (RM)", "Fees less recorded costs (RM)", "Status"], rows: months.map(m => {
      if (!financialFirstMonth || m < financialFirstMonth || m > currentMonth()) return [m, null, null, null, null, null, "No observed history"];
      const monthFees = roundMoney(issued.filter(i => (i.billingMonth ?? dateMonth(i.issueDate)) === m).reduce((s, i) => s + sum(i.items), 0));
      const beforeMonth = shiftMonth(m, -1), beforeFees = beforeMonth >= financialFirstMonth ? roundMoney(issued.filter(i => (i.billingMonth ?? dateMonth(i.issueDate)) === beforeMonth).reduce((s, i) => s + sum(i.items), 0)) : null;
      const costs = teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, m)).map(t => teacherMonth(t, m)), incomplete = costs.some(c => c.issues.length), gaps = setupGaps(m), teacherTotal = incomplete ? null : roundMoney(costs.reduce((s, c) => s + c.payable, 0)), expenseAmount = sum(expenses.filter(e => dateMonth(e.date) === m));
      return [m, monthFees, m === currentMonth() ? null : delta(monthFees, beforeFees).percent, teacherTotal, expenseAmount, teacherTotal === null ? null : roundMoney(monthFees - teacherTotal - expenseAmount), [m === currentMonth() ? "Partial current month" : costs.some(c => !c.approved) ? "Completed month; teacher estimates included" : "Completed month", gaps ? `leaves out ${gaps} enrolment${gaps === 1 ? "" : "s"} missing setup` : ""].filter(Boolean).join(" · ")];
    }) });
    report.basis.push("Management comparison only, not formal P&L: issued service-month fees less teacher earnings and dated expense entries. Expense completeness and accounting recognition have not been established. Record teacher remuneration in Teachers only; an expense entry for the same payout would double-count it.", "Teacher salary offsets and handovers move funds; they are neither a second expense nor another student payment. Current-month finances are partial, so no percentage comparison with a complete prior month is presented.");
  }
  if (["overview", "enrolment", "teachers", "billing", "finance"].includes(kind) && (kind !== "finance" || missing.length)) report.sections.push({ title: "Setup gaps — eligible subject enrolments", columns: ["Student", "Subject", "Form", "Issue"], rows: missing.map(e => [e.student.name, e.feePlan.subject.name, e.feePlan.level, [!effectiveRate(e.feePlan.rates, month) ? "Missing subject fee" : "", e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month) && eligibleMonth(a.teacher.startMonth, a.teacher.endMonth, month)).length !== 1 ? "Missing or overlapping teacher assignment" : ""].filter(Boolean).join("; ")]) });
  if (partial) report.basis.push(`Current month is in progress as at ${today}. Financial totals are partial; monthly enrolment counts reflect currently saved assignments.`);
  if (kind === "overview") report.sections = report.sections.filter(s => ["Subject and form demand", "Teacher workload and earnings", "Billing coverage — eligible students without a monthly invoice", "Financial comparison", "Setup gaps — eligible subject enrolments"].includes(s.title));
  if (kind === "overview") {
    const due = issued.reduce((total, i) => total + invoiceBalance(i).due, 0);
    const uncovered = new Set(current.filter(e => !monthlyInvoices.some(i => i.billingMonth === month && i.studentId === e.studentId)).map(e => e.studentId)).size;
    const teacherCost = calculations.some(c => c.calc.issues.length) ? null : roundMoney(calculations.reduce((total, c) => total + c.calc.payable, 0));
    report.sections = [
      { title: "Monthly operations", columns: ["Measure", "Count"], rows: [["Students ready for monthly billing without an issued invoice", uncovered], ["Issued invoices for this service month", monthlyInvoices.length], ["Teachers with incomplete pay setup", calculations.filter(c => c.calc.issues.length).length], ["Subject enrolments missing a fee or teacher (left out of teacher earnings)", missing.length]] },
      { title: "Financial snapshot", columns: ["Measure", "Amount (RM)", "Period"], rows: [["Issued fees", roundMoney(monthlyInvoices.reduce((total, i) => total + sum(i.items), 0)), month], ["Verified payments received", sum(payments.filter(p => dateMonth(p.receivedAt) === month)), month], ["Teacher earnings", teacherCost, month], ["Recorded expenses", sum(expenses.filter(e => dateMonth(e.date) === month)), month], ["Outstanding issued invoices", roundMoney(due), "Current balance · all months"]] },
    ];
  }
  return report;
}
