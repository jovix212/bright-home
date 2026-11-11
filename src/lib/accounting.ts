import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { FEATURES } from "@/config/features";
import { receiptNo } from "./receipt-number";
import {
  ACC, CHART_OF_ACCOUNTS, round2, type AccountRef, type Entry,
  invoiceEntry, legacyPaymentEntry, paymentEntry, allocationEntry, statementEntry,
  adjustmentEntry, settlementEntry, handoverEntry, expenseEntry,
  monthOf, openDate, correctionLines, openingEntry, OPENING_KIND, type PostedLine,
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
    return (await tx.account.upsert({ where: { code: def.code }, create: def, update: {}, select: { id: true } })).id;
  }
  // One expense account per expense category, made on first use (5001, 5002, …).
  // The lock makes two saves that each bring a new category take turns, so they
  // never pick the same next code; the second then sees the first's account.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261108)`;
  const name = ref.category.trim() || "Uncategorised";
  const existing = await findAccount(tx, ref);
  if (existing) return existing;
  const used = await tx.account.findMany({ where: { code: { startsWith: "5" } }, select: { code: true } });
  const next = Math.max(5000, ...used.map(a => Number(a.code)).filter(Number.isFinite)) + 1;
  return (await tx.account.create({ data: { code: String(next), name, type: "EXPENSE", subtype: "EXPENSE_CATEGORY", sortOrder: 100 + (next - 5000) }, select: { id: true } })).id;
}

export async function closedMonths(tx: Pick<Tx, "accountingPeriod">): Promise<Set<string>> {
  const periods = await tx.accountingPeriod.findMany({ where: { closed: true }, select: { label: true } });
  return new Set(periods.map(p => p.label));
}

const dayLabel = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }).format(d).replace("Sept", "Sep");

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
  const opening = Boolean((s.snapshot as { opening?: unknown } | null)?.opening);
  await repost(tx, SOURCES.STATEMENT, s.id, statementEntry(s, s.teacher.name, opening));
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

type RebuildStep = { label: string; sources: string[]; ids: (db: PrismaClient) => Promise<string[]>; post: (tx: Tx, id: string) => Promise<unknown> };
const idsOf = (rows: { id: string }[]) => rows.map(r => r.id);
const REBUILD_STEPS: RebuildStep[] = [
  // postInvoice writes both the invoice entry and any old-record payment entry.
  { label: "Invoices", sources: [SOURCES.INVOICE, SOURCES.LEGACY_PAYMENT], post: postInvoice, ids: async db => idsOf(await db.invoice.findMany({ where: { status: { in: ["SENT", "PAID"] } }, select: { id: true } })) },
  { label: "Payments", sources: [SOURCES.PAYMENT], post: postPayment, ids: async db => idsOf(await db.studentPayment.findMany({ select: { id: true } })) },
  { label: "Credit applied", sources: [SOURCES.ALLOCATION], post: postAllocation, ids: async db => idsOf(await db.paymentAllocation.findMany({ select: { id: true } })) },
  { label: "Teacher statements", sources: [SOURCES.STATEMENT], post: postStatement, ids: async db => idsOf(await db.teacherStatement.findMany({ select: { id: true } })) },
  { label: "Statement corrections", sources: [SOURCES.ADJUSTMENT], post: postAdjustment, ids: async db => idsOf(await db.teacherStatementAdjustment.findMany({ select: { id: true } })) },
  { label: "Teacher payouts", sources: [SOURCES.SETTLEMENT], post: postSettlement, ids: async db => idsOf(await db.teacherSettlement.findMany({ select: { id: true } })) },
  { label: "Handovers", sources: [SOURCES.HANDOVER], post: postHandover, ids: async db => idsOf(await db.teacherFundMovement.findMany({ where: { kind: { in: ["HANDOVER", OPENING_KIND] } }, select: { id: true } })) },
  { label: "Expenses", sources: [SOURCES.EXPENSE], post: postExpense, ids: async db => idsOf(await db.expense.findMany({ select: { id: true } })) },
];

/** Where a rebuild stopped: the step, and the last record id it finished (records go in id order). */
export type RebuildCursor = { step: number; after: string };
export type RebuildProgress = { next: RebuildCursor | null; label: string; done: number; total: number };

async function closedRanges(db: PrismaClient) {
  const periods = await db.accountingPeriod.findMany({ where: { closed: true }, select: { startDate: true, endDate: true } });
  return periods.map(p => ({ date: { gte: p.startDate, lte: p.endDate } }));
}

/**
 * Rebuilds part of the ledger from the records, stopping once `budgetMs` has
 * passed, and says where to carry on. Nothing is wiped up front: each record's
 * entry is replaced in place (closed months kept, see repost), so stopping at any
 * point leaves the books no worse than before. When a step finishes, its entries
 * whose record no longer exists are removed. Pass null to start.
 */
export async function rebuildLedgerStep(db: PrismaClient, cursor: RebuildCursor | null, budgetMs = 45_000): Promise<RebuildProgress> {
  const started = Date.now();
  if (!accountingOn()) return { next: null, label: "", done: 0, total: 0 };
  if (!cursor) for (const def of CHART_OF_ACCOUNTS) await db.account.upsert({ where: { code: def.code }, create: def, update: {} });
  const inClosed = await closedRanges(db);
  let step = cursor?.step ?? 0, after = cursor?.after ?? "";
  while (step < REBUILD_STEPS.length) {
    const s = REBUILD_STEPS[step];
    // Records deleted after their month closed still need their reversal, so visit them too.
    const locked = inClosed.length
      ? (await db.journalEntry.findMany({ where: { source: { in: s.sources }, sourceId: { not: null }, OR: inClosed }, select: { sourceId: true }, distinct: ["sourceId"] })).map(e => e.sourceId!)
      : [];
    const all = [...new Set([...await s.ids(db), ...locked])].sort();
    let i = after ? all.findIndex(id => id > after) : 0;
    if (i < 0) i = all.length;
    while (i < all.length) {
      const chunk = all.slice(i, i + 100);
      await db.$transaction(async tx => { for (const id of chunk) await s.post(tx, id); }, { timeout: 120_000, maxWait: 20_000 });
      i += chunk.length; after = chunk.at(-1)!;
      if (i < all.length && Date.now() - started >= budgetMs) return { next: { step, after }, label: s.label, done: i, total: all.length };
    }
    // Entries in open months whose record is gone (a draft, a deleted expense) are stale.
    const keep = new Set(all);
    const stale = (await db.journalEntry.findMany({ where: { source: { in: s.sources }, ...(inClosed.length ? { NOT: { OR: inClosed } } : {}) }, select: { id: true, sourceId: true } }))
      .filter(e => !e.sourceId || !keep.has(e.sourceId)).map(e => e.id);
    for (let j = 0; j < stale.length; j += 500) await db.journalEntry.deleteMany({ where: { id: { in: stale.slice(j, j + 500) } } });
    step += 1; after = "";
    if (step < REBUILD_STEPS.length && Date.now() - started >= budgetMs) return { next: { step, after }, label: REBUILD_STEPS[step].label, done: 0, total: 0 };
  }
  return { next: null, label: "Done", done: 0, total: 0 };
}

/**
 * Rebuilds the whole ledger in one go (scripts, demo resets). The app's button
 * runs rebuildLedgerStep instead, a step at a time, so no request runs long.
 */
export async function rebuildLedger(db: PrismaClient, log: (line: string) => void = () => {}) {
  if (!accountingOn()) return { entries: 0 };
  let cursor: RebuildCursor | null = null;
  do {
    const progress = await rebuildLedgerStep(db, cursor, Infinity);
    cursor = progress.next;
  } while (cursor);
  for (const s of REBUILD_STEPS) log(`${s.label}: done`);
  return { entries: await db.journalEntry.count({ where: { source: { in: Object.values(SOURCES) as string[] } } }) };
}

/** Bank and cash at go-live, and owner capital. One entry, replaced if loaded again. */
export async function postOpeningBalances(tx: Tx, input: { date: Date; cash: number; capital: number }) {
  if (!ledgerReady(tx)) return;
  await repost(tx, "OPENING", "start", openingEntry(input));
}

/** Net debit-minus-credit per account code, optionally up to a date. */
export async function accountBalances(db: PrismaClient, asAt?: Date) {
  const lines = await db.journalLine.groupBy({ by: ["accountId"], where: asAt ? { journalEntry: { date: { lte: asAt } } } : {}, _sum: { debit: true, credit: true } });
  const accounts = await db.account.findMany({ select: { id: true, code: true, name: true, type: true } });
  const byId = new Map(accounts.map(a => [a.id, a]));
  return lines.map(l => ({ ...byId.get(l.accountId)!, net: round2((l._sum.debit ?? 0) - (l._sum.credit ?? 0)) }));
}

export { ACC };
