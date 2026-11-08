import type { PrismaClient } from "@/generated/prisma/client";
import { monthOf, monthStart, monthLast, nextMonth } from "./accounting-rules";
import { reconcileLedger } from "./accounting-check";
import { writeAudit, type AuditActor } from "./audit-log";

/**
 * Closing a month freezes its books: its journal entries are never changed
 * again, and later corrections post in the current month (see repost in
 * accounting.ts). Closing needs the books to agree with the records.
 */
export type MonthRow = { month: string; entries: number; closed: boolean; canClose: boolean };

const validMonth = (m: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** Every month from the first journal entry to last month, newest first, with its status. */
export async function accountingMonths(db: PrismaClient, today = new Date()): Promise<MonthRow[]> {
  const [first, periods] = await Promise.all([
    db.journalEntry.findFirst({ orderBy: { date: "asc" }, select: { date: true } }),
    db.accountingPeriod.findMany({ select: { label: true, closed: true } }),
  ]);
  if (!first) return [];
  const current = monthOf(today), closed = new Set(periods.filter(p => p.closed).map(p => p.label));
  const months: string[] = [];
  for (let m = monthOf(first.date); m < current; m = nextMonth(m)) months.push(m);
  const counts = await Promise.all(months.map(m => db.journalEntry.count({ where: { date: { gte: monthStart(m), lte: monthLast(m) } } })));
  return months.map((month, i) => ({ month, entries: counts[i], closed: closed.has(month), canClose: !closed.has(month) })).reverse();
}

export async function closeMonth(db: PrismaClient, month: string, actor: AuditActor, today = new Date()) {
  if (!validMonth(month)) throw new Error("Choose a month.");
  if (month >= monthOf(today)) throw new Error("Only a month that has ended can be closed.");
  const failed = (await reconcileLedger(db as never)).filter(c => !c.ok);
  if (failed.length) throw new Error(`The books don't agree with the records (${failed.map(c => c.name).join("; ")}). Ask your developer to rebuild the ledger before closing.`);
  await db.$transaction(async tx => {
    const period = await tx.accountingPeriod.findFirst({ where: { label: month } });
    if (period?.closed) throw new Error(`${month} is already closed.`);
    if (period) await tx.accountingPeriod.update({ where: { id: period.id }, data: { closed: true } });
    else await tx.accountingPeriod.create({ data: { label: month, startDate: monthStart(month), endDate: monthLast(month), closed: true } });
    await tx.journalEntry.updateMany({ where: { date: { gte: monthStart(month), lte: monthLast(month) } }, data: { locked: true } });
    await writeAudit(tx, { entity: "AccountingPeriod", entityId: month, action: "CLOSE", actor, summary: `Closed the books for ${month}`, changes: [{ field: "status", label: "Status", from: "Open", to: "Closed" }] });
  }, { isolationLevel: "Serializable" });
}

export async function reopenMonth(db: PrismaClient, month: string, reason: string, actor: AuditActor) {
  if (!validMonth(month)) throw new Error("Choose a month.");
  const why = reason.trim();
  if (why.length < 5) throw new Error("Give a reason of at least 5 characters, so the accountant understands why.");
  await db.$transaction(async tx => {
    const period = await tx.accountingPeriod.findFirst({ where: { label: month } });
    if (!period?.closed) throw new Error(`${month} is not closed.`);
    await tx.accountingPeriod.update({ where: { id: period.id }, data: { closed: false } });
    await tx.journalEntry.updateMany({ where: { date: { gte: monthStart(month), lte: monthLast(month) } }, data: { locked: false } });
    await writeAudit(tx, { entity: "AccountingPeriod", entityId: month, action: "REOPEN", actor, reason: why, summary: `Reopened the books for ${month}`, changes: [{ field: "status", label: "Status", from: "Closed", to: "Open" }] });
  }, { isolationLevel: "Serializable" });
}
