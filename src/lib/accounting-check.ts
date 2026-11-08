import { prisma } from "./db";
import { accountBalances } from "./accounting";
import { ACC, round2, OPENING_KIND, OPENING_METHOD } from "./accounting-rules";
import { fundMovementOut } from "./teacher-calculation";
import { invoiceBalance } from "./teacher-calculation";

export type LedgerCheck = { name: string; ledger: number; records: number; ok: boolean };

/**
 * Compares every ledger balance with the same figure worked out directly from
 * the records. Any mismatch means a money write was not posted (or posted
 * twice). Used by scripts/ledger.ts and, in phase 2, by the Accounts screens.
 */
export async function reconcileLedger(db: typeof prisma): Promise<LedgerCheck[]> {
  const balances = await accountBalances(db);
  const net = (code: string) => balances.find(b => b.code === code)?.net ?? 0;
  const byType = (type: string) => round2(balances.filter(b => b.type === type).reduce((s, b) => s + b.net, 0));

  const [invoices, payments, movements, statements, settlements, expenses, openingCash] = await Promise.all([
    db.invoice.findMany({ where: { status: { in: ["SENT", "PAID"] } }, select: { status: true, items: { select: { amount: true, kind: true } }, allocations: { select: { amount: true } } } }),
    db.studentPayment.findMany({ select: { amount: true, holder: true, method: true, allocations: { select: { amount: true } } } }),
    db.teacherFundMovement.findMany({ select: { kind: true, amount: true } }),
    db.teacherStatement.findMany({ select: { gross: true, snapshot: true, adjustments: { select: { amount: true } }, settlement: { select: { id: true } } } }),
    db.teacherSettlement.findMany({ select: { paidAmount: true } }),
    db.expense.findMany({ where: { amount: { gt: 0 } }, select: { amount: true } }),
    // Bank and cash at go-live live only in the opening journal entry (no record table).
    db.journalLine.aggregate({ where: { journalEntry: { source: "OPENING" }, account: { code: ACC.CASH } }, _sum: { debit: true, credit: true } }),
  ]);
  const sum = (xs: number[]) => round2(xs.reduce((s, x) => s + x, 0));
  const legacyPaid = sum(invoices.filter(i => invoiceBalance(i).legacyPaid).map(i => invoiceBalance(i).total));
  const owed = sum(invoices.map(i => invoiceBalance(i).due));
  const credit = sum(payments.map(p => p.amount - p.allocations.reduce((s, a) => s + a.amount, 0)));
  const held = round2(sum(payments.filter(p => p.holder === "TEACHER").map(p => p.amount)) - sum(movements.map(fundMovementOut)));
  const statementTotal = (s: (typeof statements)[number]) => s.gross + s.adjustments.reduce((t, a) => t + a.amount, 0);
  // Pay still owed at go-live is not a cost of the new system's months (its corrections are).
  const openingStatement = (s: (typeof statements)[number]) => Boolean((s.snapshot as { opening?: unknown } | null)?.opening);
  const teacherPayCost = sum(statements.map(s => statementTotal(s) - (openingStatement(s) ? s.gross : 0)));
  const income = sum(invoices.flatMap(i => i.items.filter(item => item.kind !== OPENING_KIND).map(item => item.amount)));
  const cash = round2((openingCash._sum.debit ?? 0) - (openingCash._sum.credit ?? 0)
    + sum(payments.filter(p => p.holder !== "TEACHER" && p.method !== OPENING_METHOD).map(p => p.amount)) + legacyPaid
    + sum(movements.filter(m => m.kind === "HANDOVER").map(m => m.amount)) - sum(settlements.map(s => s.paidAmount)) - sum(expenses.map(e => e.amount)));

  const checks: [string, number, number][] = [
    ["Debits equal credits", round2(balances.reduce((s, b) => s + b.net, 0)), 0],
    ["Fees receivable = fees still owed", net(ACC.RECEIVABLE), owed],
    ["Student credit = unused payments", round2(-net(ACC.STUDENT_CREDIT)), credit],
    ["Cash held by teachers = money not yet handed over or kept", net(ACC.TEACHER_CASH), held],
    ["Teacher pay payable = approved, not yet paid out", round2(-net(ACC.TEACHER_PAYABLE)), sum(statements.filter(s => !s.settlement).map(statementTotal))],
    ["Cash & bank = money in less money out", net(ACC.CASH), cash],
    ["Income = fees on issued invoices", round2(-byType("INCOME")), income],
    ["Teacher pay = approved statements and corrections", net(ACC.TEACHER_PAY), teacherPayCost],
    ["Other expenses = recorded expenses", round2(byType("EXPENSE") - net(ACC.TEACHER_PAY)), sum(expenses.map(e => e.amount))],
  ];
  // + 0 turns the -0 of an empty credit-side account into 0, so it never prints "RM -0".
  return checks.map(([name, ledger, records]) => ({ name, ledger: ledger + 0, records: records + 0, ok: round2(ledger - records) === 0 }));
}
