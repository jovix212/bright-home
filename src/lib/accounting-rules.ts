/**
 * Posting rules for the double-entry ledger: which accounts each money record
 * debits and credits, on which date. Pure and dependency-free so every rule is
 * unit-tested; src/lib/accounting.ts writes the entries. See
 * docs/ACCOUNTING_PORT_PLAN.md. Ported from threer-lab's accounting core.
 */

export const ACC = {
  CASH: "1000",
  TEACHER_CASH: "1050",
  RECEIVABLE: "1100",
  STUDENT_CREDIT: "2100",
  TEACHER_PAYABLE: "2200",
  CAPITAL: "3000",
  DRAWINGS: "3100",
  OPENING: "3900",
  TUITION: "4000",
  OTHER_INCOME: "4100",
  TEACHER_PAY: "5000",
} as const;

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
export const CHART_OF_ACCOUNTS: { code: string; name: string; type: AccountType; sortOrder: number }[] = [
  { code: ACC.CASH, name: "Cash & bank", type: "ASSET", sortOrder: 10 },
  { code: ACC.TEACHER_CASH, name: "Cash held by teachers", type: "ASSET", sortOrder: 15 },
  { code: ACC.RECEIVABLE, name: "Fees receivable", type: "ASSET", sortOrder: 20 },
  { code: ACC.STUDENT_CREDIT, name: "Student credit (paid in advance)", type: "LIABILITY", sortOrder: 30 },
  { code: ACC.TEACHER_PAYABLE, name: "Teacher pay payable", type: "LIABILITY", sortOrder: 35 },
  { code: ACC.CAPITAL, name: "Owner capital", type: "EQUITY", sortOrder: 40 },
  { code: ACC.DRAWINGS, name: "Owner drawings", type: "EQUITY", sortOrder: 50 },
  { code: ACC.OPENING, name: "Opening balances", type: "EQUITY", sortOrder: 60 },
  { code: ACC.TUITION, name: "Tuition fees", type: "INCOME", sortOrder: 70 },
  { code: ACC.OTHER_INCOME, name: "Other charges", type: "INCOME", sortOrder: 75 },
  { code: ACC.TEACHER_PAY, name: "Teacher pay", type: "EXPENSE", sortOrder: 80 },
];

/**
 * Balances brought forward at go-live (docs/migration). They are not income,
 * cash received or costs of the new system's months, so they post against
 * Opening balances: an invoice line of kind OPENING (fees still owed), a
 * payment with method OPENING_METHOD (paid in advance), a teacher statement
 * whose snapshot says opening (pay still owed), and a teacher fund movement of
 * kind OPENING (parents' money a teacher held).
 */
export const OPENING_KIND = "OPENING";
export const OPENING_METHOD = "Brought forward";

/** An account is a fixed code, or an expense category (its account is made on first use). */
export type AccountRef = { code: string } | { category: string };
export type Line = { account: AccountRef; debit?: number; credit?: number };
export type Entry = { date: Date; memo: string; lines: Line[] };

export const round2 = (n: number) => Math.round(n * 100) / 100;
const code = (c: string): AccountRef => ({ code: c });

/** Drops zero lines; refuses an entry whose debits and credits differ. Null when nothing to post. */
export function settle(entry: Entry | null): Entry | null {
  if (!entry) return null;
  const lines = entry.lines
    .map(l => ({ account: l.account, debit: round2(l.debit ?? 0), credit: round2(l.credit ?? 0) }))
    .filter(l => l.debit !== 0 || l.credit !== 0);
  const debit = round2(lines.reduce((s, l) => s + l.debit, 0));
  const credit = round2(lines.reduce((s, l) => s + l.credit, 0));
  if (debit !== credit) throw new Error(`Unbalanced journal entry "${entry.memo}": debit ${debit} ≠ credit ${credit}`);
  if (debit === 0) return null;
  for (const l of lines) if (l.debit < 0 || l.credit < 0) throw new Error(`Negative amount in journal entry "${entry.memo}".`);
  return { ...entry, lines };
}

/** Last day of a YYYY-MM month, at the start of that day in Malaysia. */
export function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return new Date(`${month}-${String(last).padStart(2, "0")}T00:00:00+08:00`);
}

type InvoiceLike = { number: number; status: string; issueDate: Date; paidAt?: Date | null; items: { amount: number; kind?: string | null }[]; allocations?: { amount: number }[] };

/** Issued (Unpaid or Paid) invoice: fees owed. Subject lines are tuition; extra and manual lines are other charges. Drafts post nothing. */
export function invoiceEntry(inv: InvoiceLike, who: string): Entry | null {
  if (inv.status !== "SENT" && inv.status !== "PAID") return null;
  const sum = (keep: (kind?: string | null) => boolean) => round2(inv.items.filter(i => keep(i.kind)).reduce((s, i) => s + i.amount, 0));
  const tuition = sum(k => k === "SUBJECT"), opening = sum(k => k === OPENING_KIND), other = sum(k => k !== "SUBJECT" && k !== OPENING_KIND);
  return settle({ date: inv.issueDate, memo: `Invoice #${inv.number} · ${who}`, lines: [
    { account: code(ACC.RECEIVABLE), debit: round2(tuition + other + opening) },
    { account: code(ACC.TUITION), credit: tuition },
    { account: code(ACC.OTHER_INCOME), credit: other },
    { account: code(ACC.OPENING), credit: opening },
  ] });
}

/**
 * Older invoices marked Paid with no payment records count as cash received on
 * the paid date. Same test as invoiceBalance(): any allocation means the
 * payment records are the truth.
 */
export function legacyPaymentEntry(inv: InvoiceLike, who: string): Entry | null {
  if (inv.status !== "PAID" || (inv.allocations ?? []).length) return null;
  const rest = round2(inv.items.reduce((s, i) => s + i.amount, 0));
  if (rest <= 0) return null;
  return settle({ date: inv.paidAt ?? inv.issueDate, memo: `Invoice #${inv.number} marked paid (no payment record) · ${who}`, lines: [
    { account: code(ACC.CASH), debit: rest },
    { account: code(ACC.RECEIVABLE), credit: rest },
  ] });
}

/** Money received. It sits as student credit until it is applied to an invoice. */
export function paymentEntry(p: { amount: number; receivedAt: Date; holder: string; method: string }, receipt: string, who: string, teacher?: string | null): Entry | null {
  const held = p.holder === "TEACHER", opening = p.method === OPENING_METHOD;
  return settle({ date: p.receivedAt, memo: `Receipt ${receipt} · ${who} · ${p.method}${held ? ` · held by ${teacher ?? "teacher"}` : ""}`, lines: [
    // Paid in advance before go-live: that cash is already in the opening bank balance.
    { account: code(opening ? ACC.OPENING : held ? ACC.TEACHER_CASH : ACC.CASH), debit: p.amount },
    { account: code(ACC.STUDENT_CREDIT), credit: p.amount },
  ] });
}

/** Money applied to an invoice, on the day it was applied (credit can be used weeks after it was paid). */
export function allocationEntry(a: { amount: number; createdAt: Date }, receipt: string, invoiceNumber: number, who: string): Entry | null {
  return settle({ date: a.createdAt, memo: `Receipt ${receipt} applied to invoice #${invoiceNumber} · ${who}`, lines: [
    { account: code(ACC.STUDENT_CREDIT), debit: a.amount },
    { account: code(ACC.RECEIVABLE), credit: a.amount },
  ] });
}

/** Approved teacher statement: the month's pay becomes a cost of that month, owed until paid out. */
export function statementEntry(s: { month: string; gross: number }, teacher: string, opening = false): Entry | null {
  return settle({ date: monthEnd(s.month), memo: `Teacher pay ${s.month} · ${teacher}${opening ? " · brought forward" : ""}`, lines: [
    // Pay still owed at go-live was a cost of the old system's months.
    { account: code(opening ? ACC.OPENING : ACC.TEACHER_PAY), debit: s.gross },
    { account: code(ACC.TEACHER_PAYABLE), credit: s.gross },
  ] });
}

/** A dated correction to an approved statement; negative amounts reduce pay. */
export function adjustmentEntry(a: { amount: number; createdAt: Date; reason: string }, month: string, teacher: string): Entry | null {
  const up = a.amount > 0, amt = Math.abs(a.amount);
  return settle({ date: a.createdAt, memo: `Teacher pay correction ${month} · ${teacher} · ${a.reason}`.slice(0, 500), lines: [
    { account: code(ACC.TEACHER_PAY), debit: up ? amt : 0, credit: up ? 0 : amt },
    { account: code(ACC.TEACHER_PAYABLE), debit: up ? 0 : amt, credit: up ? amt : 0 },
  ] });
}

/** Payout: the amount paid leaves the bank; the amount kept comes out of money the teacher was holding. */
export function settlementEntry(s: { paidAmount: number; offsetAmount: number; date: Date; reference: string }, month: string, teacher: string): Entry | null {
  return settle({ date: s.date, memo: `Teacher payout ${month} · ${teacher} · ${s.reference}`.slice(0, 500), lines: [
    { account: code(ACC.TEACHER_PAYABLE), debit: round2(s.paidAmount + s.offsetAmount) },
    { account: code(ACC.CASH), credit: s.paidAmount },
    { account: code(ACC.TEACHER_CASH), credit: s.offsetAmount },
  ] });
}

/** A teacher hands collected money to the centre. Offsets post with their payout instead. */
export function handoverEntry(m: { kind: string; amount: number; date: Date; reference: string }, teacher: string): Entry | null {
  if (m.kind === OPENING_KIND) return settle({ date: m.date, memo: `Parents' money held by ${teacher} at go-live · ${m.reference}`.slice(0, 500), lines: [
    { account: code(ACC.TEACHER_CASH), debit: m.amount },
    { account: code(ACC.OPENING), credit: m.amount },
  ] });
  if (m.kind !== "HANDOVER") return null;
  return settle({ date: m.date, memo: `Handover from ${teacher} · ${m.reference}`.slice(0, 500), lines: [
    { account: code(ACC.CASH), debit: m.amount },
    { account: code(ACC.TEACHER_CASH), credit: m.amount },
  ] });
}

/** Expenses are recorded when paid, so they always leave the bank on their date. */
export function expenseEntry(e: { amount: number; date: Date; category: string; vendor: string }): Entry | null {
  if (!(e.amount > 0)) return null;
  return settle({ date: e.date, memo: `${e.category} · ${e.vendor}`.slice(0, 500), lines: [
    { account: { category: e.category }, debit: e.amount },
    { account: code(ACC.CASH), credit: e.amount },
  ] });
}

// ── Closed months ────────────────────────────────────────────────────────────

/** YYYY-MM of a moment, in Malaysia. */
export const monthOf = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
export const nextMonth = (month: string) => { const [y, m] = month.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };
export const monthStart = (month: string) => new Date(`${month}-01T00:00:00+08:00`);
export const monthLast = (month: string) => new Date(monthStart(nextMonth(month)).getTime() - 1);

/** A date inside a closed month moves to the first day of the next open month. */
export function openDate(date: Date, closed: Set<string>): { date: Date; moved: boolean } {
  let month = monthOf(date);
  if (!closed.has(month)) return { date, moved: false };
  while (closed.has(month)) month = nextMonth(month);
  return { date: monthStart(month), moved: true };
}

export type PostedLine = { accountId: string; debit: number; credit: number };
/**
 * Lines to add so that what is locked in closed months, plus these, equals what
 * the record should now post. Empty when nothing changed. Always balanced when
 * both sides are.
 */
export function correctionLines(locked: PostedLine[], wanted: PostedLine[]): PostedLine[] {
  const net = new Map<string, number>();
  for (const l of wanted) net.set(l.accountId, round2((net.get(l.accountId) ?? 0) + l.debit - l.credit));
  for (const l of locked) net.set(l.accountId, round2((net.get(l.accountId) ?? 0) - l.debit + l.credit));
  return [...net].filter(([, v]) => v !== 0).map(([accountId, v]) => ({ accountId, debit: v > 0 ? v : 0, credit: v < 0 ? -v : 0 }));
}

/** Money in the bank and in hand at go-live, and owner capital if the accountant keeps it apart. */
export function openingEntry(o: { date: Date; cash: number; capital: number }): Entry | null {
  return settle({ date: o.date, memo: "Opening balances at go-live", lines: [
    { account: code(ACC.CASH), debit: o.cash },
    { account: code(ACC.OPENING), credit: o.cash },
    { account: code(ACC.OPENING), debit: o.capital },
    { account: code(ACC.CAPITAL), credit: o.capital },
  ] });
}
