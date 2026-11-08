import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { FEATURES } from "@/config/features";
import { receiptNo } from "./receipt-number";
import {
  ACC, CHART_OF_ACCOUNTS, round2, type AccountRef, type Entry,
  invoiceEntry, legacyPaymentEntry, paymentEntry, allocationEntry, statementEntry,
  adjustmentEntry, settlementEntry, handoverEntry, expenseEntry,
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

async function accountId(tx: Tx, ref: AccountRef): Promise<string> {
  if ("code" in ref) {
    const found = await tx.account.findUnique({ where: { code: ref.code }, select: { id: true } });
    if (found) return found.id;
    // The migration seeds the fixed chart; this heals a database created another way.
    const def = CHART_OF_ACCOUNTS.find(a => a.code === ref.code);
    if (!def) throw new Error(`Unknown account code ${ref.code}.`);
    return (await tx.account.create({ data: def, select: { id: true } })).id;
  }
  // One expense account per expense category, made on first use (5001, 5002, …).
  const name = ref.category.trim() || "Uncategorised";
  const existing = await tx.account.findFirst({ where: { type: "EXPENSE", subtype: "EXPENSE_CATEGORY", name }, select: { id: true } });
  if (existing) return existing.id;
  const used = await tx.account.findMany({ where: { code: { startsWith: "5" } }, select: { code: true } });
  const next = Math.max(5000, ...used.map(a => Number(a.code)).filter(Number.isFinite)) + 1;
  return (await tx.account.create({ data: { code: String(next), name, type: "EXPENSE", subtype: "EXPENSE_CATEGORY", sortOrder: 100 + (next - 5000) }, select: { id: true } })).id;
}

/** Replaces the entry for one source record. Null removes it. */
async function repost(tx: Tx, source: string, sourceId: string, entry: Entry | null) {
  await tx.journalEntry.deleteMany({ where: { source, sourceId } });
  if (!entry) return;
  const lines = [];
  for (const l of entry.lines) lines.push({ accountId: await accountId(tx, l.account), debit: round2(l.debit ?? 0), credit: round2(l.credit ?? 0) });
  await tx.journalEntry.create({ data: { date: entry.date, memo: entry.memo.slice(0, 500), source, sourceId, lines: { create: lines } } });
}

export async function removeSource(tx: Tx, source: string, sourceIds: string[]) {
  if (!ledgerReady(tx) || !sourceIds.length) return;
  await tx.journalEntry.deleteMany({ where: { source, sourceId: { in: sourceIds } } });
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
  await db.journalEntry.deleteMany({ where: { source: { in: sourceList } } });
  for (const def of CHART_OF_ACCOUNTS) await db.account.upsert({ where: { code: def.code }, create: def, update: {} });
  const batch = async (label: string, ids: string[], post: (tx: Tx, id: string) => Promise<unknown>) => {
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      await db.$transaction(async tx => { for (const id of chunk) await post(tx, id); }, { timeout: 120_000, maxWait: 20_000 });
    }
    log(`${label}: ${ids.length}`);
  };
  const ids = (rows: { id: string }[]) => rows.map(r => r.id);
  await batch("Invoices", ids(await db.invoice.findMany({ where: { status: { in: ["SENT", "PAID"] } }, select: { id: true }, orderBy: { number: "asc" } })), postInvoice);
  await batch("Payments", ids(await db.studentPayment.findMany({ select: { id: true } })), postPayment);
  await batch("Allocations", ids(await db.paymentAllocation.findMany({ select: { id: true } })), postAllocation);
  await batch("Teacher statements", ids(await db.teacherStatement.findMany({ select: { id: true } })), postStatement);
  await batch("Statement corrections", ids(await db.teacherStatementAdjustment.findMany({ select: { id: true } })), postAdjustment);
  await batch("Teacher payouts", ids(await db.teacherSettlement.findMany({ select: { id: true } })), postSettlement);
  await batch("Handovers", ids(await db.teacherFundMovement.findMany({ where: { kind: "HANDOVER" }, select: { id: true } })), postHandover);
  await batch("Expenses", ids(await db.expense.findMany({ select: { id: true } })), postExpense);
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
