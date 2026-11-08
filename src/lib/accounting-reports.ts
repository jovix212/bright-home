import type { PrismaClient } from "@/generated/prisma/client";
import { round2 } from "./accounting-rules";

/**
 * The Accounts reports: profit and loss, balance sheet, trial balance and
 * general ledger, all read from the journal so they always agree with each
 * other. Ported from threer-lab's reports.ts, with Malaysian day boundaries
 * and database-side totals. Builders are pure; buildAccountsReport reads.
 */

export type Cell = string | number | null;
/** strongRows: row indexes shown in bold (totals). An empty cell is "", never null (null reads "N/A"). */
export type Section = { title: string; columns: string[]; rows: Cell[][]; cellLinks?: (string | null)[][]; strongRows?: number[] };
export type AccountsView = "pl" | "bs" | "tb" | "ledger";
export const ACCOUNT_VIEWS: { id: AccountsView; label: string }[] = [
  { id: "pl", label: "Profit & loss" },
  { id: "bs", label: "Balance sheet" },
  { id: "tb", label: "Trial balance" },
  { id: "ledger", label: "General ledger" },
];
export type AccountsQuery = { view: AccountsView; from: string; to: string; account: string };
export type AccountRow = { code: string; name: string; type: string };
export type AccountNet = AccountRow & { debit: number; credit: number };
export type LedgerItem = { date: Date; memo: string; source: string; sourceId: string | null; debit: number; credit: number };
export type Metric = { label: string; value: number; tone?: "good" | "warning" };
export type AccountsReport = { title: string; subtitle: string; metrics: Metric[]; sections: Section[]; notes: string[] };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const todayMY = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export const dayStart = (day: string) => new Date(`${day}T00:00:00+08:00`);
export const dayEnd = (day: string) => new Date(`${day}T23:59:59.999+08:00`);
const realDay = (day: string) => ISO.test(day) && new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day;
const lastDay = (month: string) => { const [y, m] = month.split("-").map(Number); return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`; };
const prevMonth = (month: string) => { const [y, m] = month.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };

export function parseAccountsQuery(params: URLSearchParams, today = todayMY()): AccountsQuery {
  const view = (params.get("view") ?? "pl") as AccountsView;
  if (!ACCOUNT_VIEWS.some(v => v.id === view)) throw new Error("Choose Profit & loss, Balance sheet, Trial balance or General ledger.");
  const to = params.get("to") || today;
  const from = params.get("from") || `${to.slice(0, 7)}-01`;
  if (!realDay(from) || !realDay(to)) throw new Error("Choose real dates.");
  if (from > to) throw new Error("The start date is after the end date.");
  const account = params.get("account") || "1000";
  if (!/^\d{4}$/.test(account)) throw new Error("Choose an account.");
  return { view, from, to, account };
}

/** Quick periods offered beside the date pickers. */
export function accountsPresets(today = todayMY()) {
  const month = today.slice(0, 7), last = prevMonth(month), year = today.slice(0, 4), lastYear = String(Number(year) - 1);
  return [
    { id: "this-month", label: "This month", from: `${month}-01`, to: today },
    { id: "last-month", label: "Last month", from: `${last}-01`, to: lastDay(last) },
    { id: "this-year", label: "This year", from: `${year}-01-01`, to: today },
    { id: "last-year", label: "Last year", from: `${lastYear}-01-01`, to: `${lastYear}-12-31` },
  ];
}

const net = (a: AccountNet) => round2(a.debit - a.credit);
/** Income, liabilities and equity normally sit on the credit side; show them as positive. */
const natural = (type: string, value: number) => round2(type === "ASSET" || type === "EXPENSE" ? value : -value);
const byCode = <T extends { code: string }>(rows: T[]) => [...rows].sort((a, b) => a.code.localeCompare(b.code));

export function trialBalance(nets: AccountNet[]) {
  const rows = byCode(nets).map(a => ({ ...a, net: net(a) })).filter(a => a.net !== 0)
    .map(a => ({ code: a.code, name: a.name, type: a.type, debit: a.net > 0 ? a.net : 0, credit: a.net < 0 ? -a.net : 0 }));
  const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0)), totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));
  return { rows, totalDebit, totalCredit, balanced: totalDebit === totalCredit,
    section: { title: "Trial balance", columns: ["Code", "Account", "Type", "Debit (RM)", "Credit (RM)"],
      rows: [...rows.map(r => [r.code, r.name, TYPE_LABEL[r.type] ?? r.type, r.debit || "", r.credit || ""]), ["", "Total", "", totalDebit, totalCredit]] as Cell[][], strongRows: [rows.length] } };
}

export function profitAndLoss(nets: AccountNet[]) {
  const lines = (type: string) => byCode(nets.filter(a => a.type === type)).map(a => ({ code: a.code, name: a.name, amount: natural(type, net(a)) })).filter(l => l.amount !== 0);
  const income = lines("INCOME"), expenses = lines("EXPENSE");
  const totalIncome = round2(income.reduce((s, l) => s + l.amount, 0)), totalExpenses = round2(expenses.reduce((s, l) => s + l.amount, 0));
  const netProfit = round2(totalIncome - totalExpenses);
  return { income, expenses, totalIncome, totalExpenses, netProfit, section: { title: "Profit & loss", columns: ["Code", "Account", "Amount (RM)"], rows: [
    ...income.map(l => [l.code, l.name, l.amount]), ["", "Total income", totalIncome],
    ...expenses.map(l => [l.code, l.name, l.amount]), ["", "Total expenses", totalExpenses],
    ["", netProfit >= 0 ? "Net profit" : "Net loss", netProfit],
  ] as Cell[][], strongRows: [income.length, income.length + expenses.length + 1, income.length + expenses.length + 2] } };
}

/** Cumulative to a date. Profit to date (income less expenses) sits in equity until the year is closed. */
export function balanceSheet(nets: AccountNet[]) {
  const lines = (type: string) => byCode(nets.filter(a => a.type === type)).map(a => ({ code: a.code, name: a.name, amount: natural(type, net(a)) })).filter(l => l.amount !== 0);
  const assets = lines("ASSET"), liabilities = lines("LIABILITY"), equity = lines("EQUITY");
  const profit = round2(-nets.filter(a => a.type === "INCOME" || a.type === "EXPENSE").reduce((s, a) => s + net(a), 0));
  if (profit !== 0) equity.push({ code: "3950", name: "Profit to date", amount: profit });
  const total = (xs: { amount: number }[]) => round2(xs.reduce((s, l) => s + l.amount, 0));
  const totalAssets = total(assets), totalLiabilities = total(liabilities), totalEquity = total(equity);
  const block = (title: string, xs: typeof assets, sum: number) => ({ title, columns: ["Code", "Account", "Amount (RM)"], rows: [...xs.map(l => [l.code, l.name, l.amount]), ["", `Total ${title.toLowerCase()}`, sum]] as Cell[][], strongRows: [xs.length] });
  return { totalAssets, totalLiabilities, totalEquity, balanced: totalAssets === round2(totalLiabilities + totalEquity),
    sections: [block("Assets", assets, totalAssets), block("Liabilities", liabilities, totalLiabilities), block("Equity", equity, totalEquity)] };
}

export const SOURCE_LABEL: Record<string, string> = {
  INVOICE: "Invoice", INVOICE_LEGACY_PAYMENT: "Paid (old record)", PAYMENT: "Payment", ALLOCATION: "Credit applied",
  STATEMENT: "Teacher pay", STATEMENT_ADJUSTMENT: "Pay correction", SETTLEMENT: "Payout", HANDOVER: "Handover", EXPENSE: "Expense",
  OPENING: "Opening balance", MANUAL: "Manual entry",
};
const TYPE_LABEL: Record<string, string> = { ASSET: "Asset", LIABILITY: "Liability", EQUITY: "Equity", INCOME: "Income", EXPENSE: "Expense" };

/** One account's movements with a running balance, shown on the account's normal side. */
export function ledger(account: AccountRow, opening: number, items: LedgerItem[], links: Map<string, string> = new Map(), formatDay: (d: Date) => string = d => d.toISOString().slice(0, 10)) {
  let running = opening;
  const rows: Cell[][] = [], cellLinks: (string | null)[][] = [];
  rows.push(["", "Opening balance", "", "", "", natural(account.type, opening)]); cellLinks.push([]);
  for (const item of items) {
    running = round2(running + item.debit - item.credit);
    rows.push([formatDay(item.date), item.memo, SOURCE_LABEL[item.source] ?? item.source, item.debit || "", item.credit || "", natural(account.type, running)]);
    cellLinks.push([null, null, item.sourceId ? links.get(`${item.source}:${item.sourceId}`) ?? null : null]);
  }
  const debits = round2(items.reduce((s, i) => s + i.debit, 0)), credits = round2(items.reduce((s, i) => s + i.credit, 0));
  return { opening: natural(account.type, opening), closing: natural(account.type, running), debits, credits,
    section: { title: `${account.code} ${account.name}`, columns: ["Date", "Details", "Source", "Debit (RM)", "Credit (RM)", "Balance (RM)"], rows, cellLinks, strongRows: [0] } };
}

// ── Reading the journal ─────────────────────────────────────────────────────

async function sums(db: PrismaClient, range: { from?: Date; to?: Date }): Promise<AccountNet[]> {
  const date = { ...(range.from ? { gte: range.from } : {}), ...(range.to ? { lte: range.to } : {}) };
  const [grouped, accounts] = await Promise.all([
    db.journalLine.groupBy({ by: ["accountId"], where: Object.keys(date).length ? { journalEntry: { date } } : {}, _sum: { debit: true, credit: true } }),
    db.account.findMany({ select: { id: true, code: true, name: true, type: true } }),
  ]);
  const byId = new Map(accounts.map(a => [a.id, a]));
  return grouped.flatMap(g => { const a = byId.get(g.accountId); return a ? [{ code: a.code, name: a.name, type: a.type, debit: g._sum.debit ?? 0, credit: g._sum.credit ?? 0 }] : []; });
}

/** Where each ledger line came from, so a click opens the invoice, student, teacher or expense. */
async function sourceLinks(db: PrismaClient, items: LedgerItem[]) {
  const ids = (source: string) => [...new Set(items.filter(i => i.source === source && i.sourceId).map(i => i.sourceId!))];
  const links = new Map<string, string>();
  for (const s of ["INVOICE", "INVOICE_LEGACY_PAYMENT"]) for (const id of ids(s)) links.set(`${s}:${id}`, `/invoices/${id}`);
  for (const id of ids("EXPENSE")) links.set(`EXPENSE:${id}`, `/expenses/${id}`);
  const teacherPay = (teacherId: string, month?: string) => `/teachers/${teacherId}?tab=pay${month ? `&month=${month}` : ""}`;
  const [payments, allocations, statements, adjustments, settlements, handovers] = await Promise.all([
    db.studentPayment.findMany({ where: { id: { in: ids("PAYMENT") } }, select: { id: true, studentId: true } }),
    db.paymentAllocation.findMany({ where: { id: { in: ids("ALLOCATION") } }, select: { id: true, invoiceId: true } }),
    db.teacherStatement.findMany({ where: { id: { in: ids("STATEMENT") } }, select: { id: true, teacherId: true, month: true } }),
    db.teacherStatementAdjustment.findMany({ where: { id: { in: ids("STATEMENT_ADJUSTMENT") } }, select: { id: true, statement: { select: { teacherId: true, month: true } } } }),
    db.teacherSettlement.findMany({ where: { id: { in: ids("SETTLEMENT") } }, select: { id: true, statement: { select: { teacherId: true, month: true } } } }),
    db.teacherFundMovement.findMany({ where: { id: { in: ids("HANDOVER") } }, select: { id: true, teacherId: true } }),
  ]);
  for (const p of payments) links.set(`PAYMENT:${p.id}`, `/students/${p.studentId}?tab=account`);
  for (const a of allocations) links.set(`ALLOCATION:${a.id}`, `/invoices/${a.invoiceId}`);
  for (const s of statements) links.set(`STATEMENT:${s.id}`, teacherPay(s.teacherId, s.month));
  for (const a of adjustments) links.set(`STATEMENT_ADJUSTMENT:${a.id}`, teacherPay(a.statement.teacherId, a.statement.month));
  for (const s of settlements) links.set(`SETTLEMENT:${s.id}`, teacherPay(s.statement.teacherId, s.statement.month));
  for (const h of handovers) links.set(`HANDOVER:${h.id}`, teacherPay(h.teacherId));
  return links;
}

const NOTES = [
  "Accrual basis: fees count when an invoice is issued, on its issue date; teacher pay counts in the month it is for, once approved; expenses on their date.",
  "Reports → Profit & loss groups fees by the month the lessons are for, so a month here can differ from it when invoices are issued early. Totals over all months agree.",
  "Every figure comes from journal entries posted automatically when money is recorded. Nothing here is typed in by hand.",
];

export async function buildAccountsReport(db: PrismaClient, q: AccountsQuery, formatDay: (d: Date) => string): Promise<AccountsReport> {
  const period = `${formatDay(dayStart(q.from))} to ${formatDay(dayStart(q.to))}`;
  if (q.view === "pl") {
    const pl = profitAndLoss(await sums(db, { from: dayStart(q.from), to: dayEnd(q.to) }));
    return { title: "Profit & loss", subtitle: period, sections: [pl.section], notes: NOTES, metrics: [
      { label: "Income", value: pl.totalIncome }, { label: "Expenses", value: pl.totalExpenses },
      { label: pl.netProfit >= 0 ? "Net profit" : "Net loss", value: pl.netProfit, tone: pl.netProfit >= 0 ? "good" : "warning" },
    ] };
  }
  if (q.view === "bs") {
    const bs = balanceSheet(await sums(db, { to: dayEnd(q.to) }));
    return { title: "Balance sheet", subtitle: `As at ${formatDay(dayStart(q.to))}`, sections: bs.sections, metrics: [
      { label: "Assets", value: bs.totalAssets }, { label: "Liabilities", value: bs.totalLiabilities }, { label: "Equity", value: bs.totalEquity, tone: bs.balanced ? "good" : "warning" },
    ], notes: [bs.balanced ? "Assets equal liabilities plus equity." : "Assets do not equal liabilities plus equity. Rebuild the ledger and check again.",
      "No opening balances have been entered yet, so balances count only what has been recorded in the system (the bank balance before that is not included).", ...NOTES] };
  }
  if (q.view === "tb") {
    const tb = trialBalance(await sums(db, { from: dayStart(q.from), to: dayEnd(q.to) }));
    return { title: "Trial balance", subtitle: `Movements ${period}`, sections: [tb.section], metrics: [
      { label: "Total debits", value: tb.totalDebit }, { label: "Total credits", value: tb.totalCredit, tone: tb.balanced ? "good" : "warning" },
    ], notes: [tb.balanced ? "Debits equal credits." : "Debits do not equal credits. Rebuild the ledger and check again.", ...NOTES] };
  }
  const account = await db.account.findUnique({ where: { code: q.account }, select: { id: true, code: true, name: true, type: true } });
  if (!account) throw new Error("That account does not exist.");
  const [before, lines] = await Promise.all([
    db.journalLine.aggregate({ where: { accountId: account.id, journalEntry: { date: { lt: dayStart(q.from) } } }, _sum: { debit: true, credit: true } }),
    db.journalLine.findMany({ where: { accountId: account.id, journalEntry: { date: { gte: dayStart(q.from), lte: dayEnd(q.to) } } },
      select: { debit: true, credit: true, journalEntry: { select: { date: true, memo: true, source: true, sourceId: true } } },
      orderBy: [{ journalEntry: { date: "asc" } }, { journalEntry: { createdAt: "asc" } }] }),
  ]);
  const items: LedgerItem[] = lines.map(l => ({ ...l.journalEntry, debit: l.debit, credit: l.credit }));
  const opening = round2((before._sum.debit ?? 0) - (before._sum.credit ?? 0));
  const gl = ledger(account, opening, items, await sourceLinks(db, items), formatDay);
  return { title: `General ledger · ${account.code} ${account.name}`, subtitle: period, sections: [gl.section], notes: NOTES, metrics: [
    { label: "Opening balance", value: gl.opening }, { label: "Debits", value: gl.debits }, { label: "Credits", value: gl.credits }, { label: "Closing balance", value: gl.closing },
  ] };
}
