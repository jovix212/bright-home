import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { FEATURES } from "@/config/features";
import { receiptNo } from "./receipt-number";
import {
  ACC, CHART_OF_ACCOUNTS, round2, type AccountRef, type Entry,
  invoiceEntry, legacyPaymentEntry, paymentEntry, allocationEntry, statementEntry,
  adjustmentEntry, settlementEntry, handoverEntry, expenseEntry,
  monthOf, openDate, correctionLines, type PostedLine,
} from "./accounting-rules";

/**
 * Writes the ledger. Every function takes the caller's transaction, so an entry
 * commits or rolls back with the record it describes. All are no-ops when the
 * `accounting` module is switched off. Rules live in accounting-rules.ts.
 */
type Tx = Prisma.TransactionClient;
export const SOURCES = {
  INVOICE: "INVOICE", LEGACY_PAYMENT: "INVOICE_LEGACY_PAYMENT", PAYMENT: "PAYMENT", ALLOCATION: "ALLOCATION",
  STATEMENT: "STATEMENT", ADJUSTMENT: "STATEMENT_ADJUSTMENT", SETTLEMENT: "SETTLEMENT", HANDOVER: "HANDOVER", EXPENSE: "EXPENSE",
} as const;
export const accountingOn = () => FEATURES.accounting;
/** Same rule as writeAudit: test doubles without the ledger tables are skipped; the real client always has them. */
const ledgerReady = (tx: Tx) => accountingOn() && typeof (tx as unknown as { journalEntry?: { deleteMany?: unknown } }).journalEntry?.deleteMany === "function";

/**
 * Accounts are never deleted, so an id once read from the database is safe to
 * remember for the life of the server. Ids created in this transaction are not
 * remembered until a later lookup finds them committed.
 */
const knownAccounts = new Map<string, string>();
async function accountId(tx: Tx, ref: AccountRef): Promise<string> {
  const key = "code" in ref ? `code:${ref.code}` : `category:${ref.category.trim() || "Uncategorised"}`;
  const known = knownAccounts.get(key);
  if (known) return known;
  const found = await findAccount(tx, ref);
  if (found) { knownAccounts.set(key, found); return found; }
  return createAccount(tx, ref);
}
async function findAccount(tx: Tx, ref: AccountRef): Promise<string | null> {
  if ("code" in ref) return (await tx.account.findUnique({ where: { code: ref.code }, select: { id: true } }))?.id ?? null;
  const name = ref.category.trim() || "Uncategorised";
  return (await tx.account.findFirst({ where: { type: "EXPENSE", subtype: "EXPENSE_CATEGORY", name }, select: { id: true } }))?.id ?? null;
}
async function createAccount(tx: Tx, ref: AccountRef): Promise<string> {
  if ("code" in ref) {
    // The migration seeds the fixed chart; this heals a database created another way.
    const def = CHART_OF_ACCOUNTS.find(a => a.code === ref.code);
    if (!def) throw new Error(`Unknown account code ${ref.code}.`);
    return (await tx.account.create({ data: def, select: { id: true } })).id;
  }
  // One expense account per expense category, made on first use (5001, 5002, …).
  const name = ref.category.trim() || "Uncategorised";
  const used = await tx.account.findMany({ where: { code: { startsWith: "5" } }, select: { code: true } });
  const next = Math.max(5000, ...used.map(a => Number(a.code)).filter(Number.isFinite)) + 1;
  return (await tx.account.create({ data: { code: String(next), name, type: "EXPENSE", subtype: "EXPENSE_CATEGORY", sortOrder: 100 + (next - 5000) }, select: { id: true } })).id;
}

export async function closedMonths(tx: Pick<Tx, "accountingPeriod">): Promise<Set<string>> {
  const periods = await tx.accountingPeriod.findMany({ where: { closed: true }, select: { label: true } });
  return new Set(periods.map(p => p.label));
}

const dayLabel = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }).format(d);

/**
 * Makes the ledger show what one source record should post now. Entries in
 * open months are replaced. Entries in closed months are never touched: any
 * change is posted as a correction dated today, and a removed record gets a
 * reversal. An entry that belongs in a closed month moves to the next open one.
 */
async function repost(tx: Tx, source: string, sourceId: string, entry: Entry | null) {
  const closed = await closedMonths(tx);
  const existing = closed.size
    ? await tx.journalEntry.findMany({ where: { source, sourceId }, select: { id: true, date: true, memo: true, lines: { select: { accountId: true, debit: true, credit: true } } } })
    : [];
  const locked = existing.filter(e => closed.has(monthOf(e.date)));
  if (!locked.length) await tx.journalEntry.deleteMany({ where: { source, sourceId } });
  else await tx.journalEntry.deleteMany({ where: { id: { in: existing.filter(e => !locked.includes(e)).map(e => e.id) } } });

  const wanted: PostedLine[] = [];
  if (entry) for (const l of entry.lines) wanted.push({ accountId: await accountId(tx, l.account), debit: round2(l.debit ?? 0), credit: round2(l.credit ?? 0) });
  const create = (date: Date, memo: string, lines: PostedLine[]) => tx.journalEntry.create({ data: { date, memo: memo.slice(0, 500), source, sourceId, lines: { create: lines } } });

  if (!locked.length) {
    if (!entry) return;
    const at = openDate(entry.date, closed);
    await create(at.date, at.moved ? `${entry.memo} · belongs to ${dayLabel(entry.date)} (month closed)` : entry.memo, wanted);
    return;
  }
  const lines = correctionLines(locked.flatMap(e => e.lines), wanted);
  if (!lines.length) return;
  await create(openDate(new Date(), closed).date, `${entry ? "Correction" : "Reversal"} to a closed month · ${entry?.memo ?? locked[0].memo}`, lines);
}

/** The record is gone: entries in open months go, closed months get a reversal. */
export async function removeSource(tx: Tx, source: string, sourceIds: string[]) {
  if (!ledgerReady(tx) || !sourceIds.length) return;
  for (const id of sourceIds) await repost(tx, source, id, null);
}

const studentLabel = (s: { name: string; studentCode?: string | null }) => s.studentCode ? `${s.name} (${s.studentCode})` : s.name;

/** Fees owed when issued; plus, for old invoices marked Paid without payment records, the cash received. */
export async function postInvoice(tx: Tx, invoiceId: string) {
  if (!ledgerReady(tx)) return;
  const inv = await tx.invoice.findUnique({ where: { id: invoiceId }, include: { items: { select: { amount: true, kind: true } }, allocations: { select: { amount: true } }, student: { select: { name: true, studentCode: true } } } });
  if (!inv) { await removeSource(tx, SOURCES.INVOICE, [invoiceId]); await removeSource(tx, SOURCES.LEGACY_PAYMENT, [invoiceId]); return; }
  const who = studentLabel(inv.student);
  await repost(tx, SOURCES.INVOICE, inv.id, invoiceEntry(inv, who));
  await repost(tx, SOURCES.LEGACY_PAYMENT, inv.id, legacyPaymentEntry(inv, who));
}

export async function postPayment(tx: Tx, paymentId: string) {
  if (!ledgerReady(tx)) return;
  const p = await tx.studentPayment.findUnique({ where: { id: paymentId }, include: { student: { select: { name: true, studentCode: true } }, teacher: { select: { name: true } } } });
  if (!p) return removeSource(tx, SOURCES.PAYMENT, [paymentId]);
  await repost(tx, SOURCES.PAYMENT, p.id, paymentEntry(p, receiptNo(p), studentLabel(p.student), p.teacher?.name));
}

export async function postAllocation(tx: Tx, allocationId: string) {
  if (!ledgerReady(tx)) return;
  const a = await tx.paymentAllocation.findUnique({ where: { id: allocationId }, include: { payment: { select: { id: true, receiptNumber: true } }, invoice: { select: { number: true, student: { select: { name: true, studentCode: true } } } } } });
  if (!a) return removeSource(tx, SOURCES.ALLOCATION, [allocationId]);
  await repost(tx, SOURCES.ALLOCATION, a.id, allocationEntry(a, receiptNo(a.payment), a.invoice.number, studentLabel(a.invoice.student)));
}

export async function postStatement(tx: Tx, statementId: string) {
  if (!ledgerReady(tx)) return;
  const s = await tx.teacherStatement.findUnique({ where: { id: statementId }, include: { teacher: { select: { name: true } } } });
  if (!s) return removeSource(tx, SOURCES.STATEMENT, [statementId]);
  await repost(tx, SOURCES.STATEMENT, s.id, statementEntry(s, s.teacher.name));
}

export async function postAdjustment(tx: Tx, adjustmentId: string) {
  if (!ledgerReady(tx)) return;
  const a = await tx.teacherStatementAdjustment.findUnique({ where: { id: adjustmentId }, include: { statement: { select: { month: true, teacher: { select: { name: true } } } } } });
  if (!a) return removeSource(tx, SOURCES.ADJUSTMENT, [adjustmentId]);
  await repost(tx, SOURCES.ADJUSTMENT, a.id, adjustmentEntry(a, a.statement.month, a.statement.teacher.name));
}

export async function postSettlement(tx: Tx, settlementId: string) {
  if (!ledgerReady(tx)) return;
  const s = await tx.teacherSettlement.findUnique({ where: { id: settlementId }, include: { statement: { select: { month: true, teacher: { select: { name: true } } } } } });
  if (!s) return removeSource(tx, SOURCES.SETTLEMENT, [settlementId]);
  await repost(tx, SOURCES.SETTLEMENT, s.id, settlementEntry(s, s.statement.month, s.statement.teacher.name));
}

export async function postHandover(tx: Tx, movementId: string) {
  if (!ledgerReady(tx)) return;
  const m = await tx.teacherFundMovement.findUnique({ where: { id: movementId }, include: { teacher: { select: { name: true } } } });
  if (!m) return removeSource(tx, SOURCES.HANDOVER, [movementId]);
  await repost(tx, SOURCES.HANDOVER, m.id, handoverEntry(m, m.teacher.name));
}

export async function postExpense(tx: Tx, expenseId: string) {
  if (!ledgerReady(tx)) return;
  const e = await tx.expense.findUnique({ where: { id: expenseId } });
  if (!e) return removeSource(tx, SOURCES.EXPENSE, [expenseId]);
  await repost(tx, SOURCES.EXPENSE, e.id, expenseEntry(e));
}

/**
 * Rebuilds the whole ledger from the records: the initial backfill, and the
 * repair tool after demo resets or direct database work. Idempotent. Runs in
 * batches so a large history does not hold one long transaction.
 */
export async function rebuildLedger(db: PrismaClient, log: (line: string) => void = () => {}) {
  if (!accountingOn()) return { entries: 0 };
  const sourceList = Object.values(SOURCES) as string[];
  // Closed months are never rebuilt: only entries in open months are cleared.
  const periods = await db.accountingPeriod.findMany({ where: { closed: true }, select: { startDate: true, endDate: true } });
  const inClosed = periods.map(p => ({ date: { gte: p.startDate, lte: p.endDate } }));
  await db.journalEntry.deleteMany({ where: { source: { in: sourceList }, ...(inClosed.length ? { NOT: { OR: inClosed } } : {}) } });
  // Records deleted after their month closed still need their reversal, so visit them too.
  const lockedIds = async (source: string) => inClosed.length
    ? (await db.journalEntry.findMany({ where: { source, sourceId: { not: null }, OR: inClosed }, select: { sourceId: true }, distinct: ["sourceId"] })).map(e => e.sourceId!)
    : [];
  for (const def of CHART_OF_ACCOUNTS) await db.account.upsert({ where: { code: def.code }, create: def, update: {} });
  const batch = async (label: string, source: string, records: string[], post: (tx: Tx, id: string) => Promise<unknown>) => {
    const ids = [...new Set([...records, ...await lockedIds(source)])];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      await db.$transaction(async tx => { for (const id of chunk) await post(tx, id); }, { timeout: 120_000, maxWait: 20_000 });
    }
    log(`${label}: ${ids.length}`);
  };
  const ids = (rows: { id: string }[]) => rows.map(r => r.id);
  const invoiceIds = ids(await db.invoice.findMany({ where: { status: { in: ["SENT", "PAID"] } }, select: { id: true }, orderBy: { number: "asc" } }));
  await batch("Invoices", SOURCES.INVOICE, invoiceIds, postInvoice);
  // postInvoice also writes the old-record payment entry; visit invoices locked only under that source too.
  await batch("Old paid invoices", SOURCES.LEGACY_PAYMENT, [], postInvoice);
  await batch("Payments", SOURCES.PAYMENT, ids(await db.studentPayment.findMany({ select: { id: true } })), postPayment);
  await batch("Allocations", SOURCES.ALLOCATION, ids(await db.paymentAllocation.findMany({ select: { id: true } })), postAllocation);
  await batch("Teacher statements", SOURCES.STATEMENT, ids(await db.teacherStatement.findMany({ select: { id: true } })), postStatement);
  await batch("Statement corrections", SOURCES.ADJUSTMENT, ids(await db.teacherStatementAdjustment.findMany({ select: { id: true } })), postAdjustment);
  await batch("Teacher payouts", SOURCES.SETTLEMENT, ids(await db.teacherSettlement.findMany({ select: { id: true } })), postSettlement);
  await batch("Handovers", SOURCES.HANDOVER, ids(await db.teacherFundMovement.findMany({ where: { kind: "HANDOVER" }, select: { id: true } })), postHandover);
  await batch("Expenses", SOURCES.EXPENSE, ids(await db.expense.findMany({ select: { id: true } })), postExpense);
  return { entries: await db.journalEntry.count({ where: { source: { in: sourceList } } }) };
}

/** Net debit-minus-credit per account code, optionally up to a date. */
export async function accountBalances(db: PrismaClient, asAt?: Date) {
  const lines = await db.journalLine.groupBy({ by: ["accountId"], where: asAt ? { journalEntry: { date: { lte: asAt } } } : {}, _sum: { debit: true, credit: true } });
  const accounts = await db.account.findMany({ select: { id: true, code: true, name: true, type: true } });
  const byId = new Map(accounts.map(a => [a.id, a]));
  return lines.map(l => ({ ...byId.get(l.accountId)!, net: round2((l._sum.debit ?? 0) - (l._sum.credit ?? 0)) }));
}

export { ACC };
