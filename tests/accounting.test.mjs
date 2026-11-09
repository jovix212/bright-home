import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as malaysiaDate from '../src/lib/malaysia-date.ts';

function load(file, dependencies = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, Date, Math, Number, String, JSON, require: key => { if (/malaysia-date$/.test(key)) return malaysiaDate;
    assert.ok(key in dependencies, `Unexpected dependency: ${key}`); return dependencies[key];
  } });
  return mod.exports;
}

const rules = load('accounting-rules');
const { ACC } = rules;
const day = s => new Date(`${s}T00:00:00+08:00`);
/** Lines as "code:debit/credit" for easy comparison; expense categories as "cat:<name>". */
const shape = entry => Array.from(entry.lines, l => `${l.account.code ?? `cat:${l.account.category}`}:${l.debit}/${l.credit}`).sort(); // Array.from: the sandbox has its own Array
const balanced = entry => assert.equal(entry.lines.reduce((s, l) => s + l.debit - l.credit, 0).toFixed(2), '0.00');

test('an issued invoice owes its fees, split into tuition and other charges; drafts post nothing', () => {
  const inv = { number: 1027, status: 'SENT', issueDate: day('2026-11-01'), items: [{ amount: 120, kind: 'SUBJECT' }, { amount: 80, kind: 'SUBJECT' }, { amount: 15.5, kind: 'MISC' }] };
  const e = rules.invoiceEntry(inv, 'Aina (S0001)');
  assert.deepEqual(shape(e), [`${ACC.RECEIVABLE}:215.5/0`, `${ACC.TUITION}:0/200`, `${ACC.OTHER_INCOME}:0/15.5`].sort());
  assert.equal(e.date.getTime(), day('2026-11-01').getTime());
  balanced(e);
  assert.equal(rules.invoiceEntry({ ...inv, status: 'DRAFT' }, 'x'), null);
  // Manual (legacy-kind) lines are other charges; a paid invoice still owes its fees on the issue date.
  assert.deepEqual(shape(rules.invoiceEntry({ ...inv, status: 'PAID', items: [{ amount: 50, kind: 'LEGACY' }] }, 'x')), [`${ACC.RECEIVABLE}:50/0`, `${ACC.OTHER_INCOME}:0/50`].sort());
  assert.equal(rules.invoiceEntry({ ...inv, items: [{ amount: 0, kind: 'SUBJECT' }] }, 'x'), null);
});

test('an old invoice marked paid with no payment records counts as cash, exactly as invoiceBalance treats it', () => {
  const inv = { number: 8, status: 'PAID', issueDate: day('2026-08-01'), paidAt: day('2026-08-09'), items: [{ amount: 300, kind: 'SUBJECT' }], allocations: [] };
  const e = rules.legacyPaymentEntry(inv, 'x');
  assert.deepEqual(shape(e), [`${ACC.CASH}:300/0`, `${ACC.RECEIVABLE}:0/300`].sort());
  assert.equal(e.date.getTime(), day('2026-08-09').getTime());
  assert.equal(rules.legacyPaymentEntry({ ...inv, allocations: [{ amount: 100 }] }, 'x'), null, 'payment records are the truth once any exist');
  assert.equal(rules.legacyPaymentEntry({ ...inv, status: 'SENT' }, 'x'), null);
});

test('money received is held as student credit, in the bank or with the teacher who took it', () => {
  const p = { amount: 450, receivedAt: day('2026-11-03'), holder: 'CENTRE', method: 'Cash' };
  assert.deepEqual(shape(rules.paymentEntry(p, 'R-00042', 'Aina')), [`${ACC.CASH}:450/0`, `${ACC.STUDENT_CREDIT}:0/450`].sort());
  const held = rules.paymentEntry({ ...p, holder: 'TEACHER' }, 'R-00043', 'Aina', 'Mr Wong');
  assert.deepEqual(shape(held), [`${ACC.TEACHER_CASH}:450/0`, `${ACC.STUDENT_CREDIT}:0/450`].sort());
  assert.match(held.memo, /held by Mr Wong/);
});

test('applying money clears what is owed on the day it is applied, not the day it was paid', () => {
  const e = rules.allocationEntry({ amount: 200, createdAt: day('2026-12-01') }, 'R-00042', 1100, 'Aina');
  assert.deepEqual(shape(e), [`${ACC.STUDENT_CREDIT}:200/0`, `${ACC.RECEIVABLE}:0/200`].sort());
  assert.equal(e.date.getTime(), day('2026-12-01').getTime());
});

test('approved teacher pay is a cost of its month, owed until paid out', () => {
  const e = rules.statementEntry({ month: '2026-02', gross: 1830 }, 'Mr Wong');
  assert.deepEqual(shape(e), [`${ACC.TEACHER_PAY}:1830/0`, `${ACC.TEACHER_PAYABLE}:0/1830`].sort());
  assert.equal(e.date.getTime(), day('2026-02-28').getTime());
  assert.equal(rules.monthEnd('2028-02').getTime(), day('2028-02-29').getTime(), 'leap year');
  assert.equal(rules.monthEnd('2026-12').getTime(), day('2026-12-31').getTime());
});

test('statement corrections move pay up or down on the day they are made', () => {
  const up = rules.adjustmentEntry({ amount: 40, createdAt: day('2026-11-05'), reason: 'Replacement class' }, '2026-10', 'Mr Wong');
  assert.deepEqual(shape(up), [`${ACC.TEACHER_PAY}:40/0`, `${ACC.TEACHER_PAYABLE}:0/40`].sort());
  const down = rules.adjustmentEntry({ amount: -25.5, createdAt: day('2026-11-05'), reason: 'Missed class' }, '2026-10', 'Mr Wong');
  assert.deepEqual(shape(down), [`${ACC.TEACHER_PAY}:0/25.5`, `${ACC.TEACHER_PAYABLE}:25.5/0`].sort());
});

test('a payout clears pay owed from the bank and from money the teacher was holding', () => {
  const e = rules.settlementEntry({ paidAmount: 1400, offsetAmount: 430, date: day('2026-11-07'), reference: 'TRF 991' }, '2026-10', 'Mr Wong');
  assert.deepEqual(shape(e), [`${ACC.TEACHER_PAYABLE}:1830/0`, `${ACC.CASH}:0/1400`, `${ACC.TEACHER_CASH}:0/430`].sort());
  balanced(e);
  assert.deepEqual(shape(rules.settlementEntry({ paidAmount: 0, offsetAmount: 300, date: day('2026-11-07'), reference: 'x' }, '2026-10', 'T')), [`${ACC.TEACHER_PAYABLE}:300/0`, `${ACC.TEACHER_CASH}:0/300`].sort());
});

test('handovers move money from the teacher to the bank; offsets post with their payout instead', () => {
  assert.deepEqual(shape(rules.handoverEntry({ kind: 'HANDOVER', amount: 200, date: day('2026-11-02'), reference: 'Cash bag' }, 'Mr Wong')), [`${ACC.CASH}:200/0`, `${ACC.TEACHER_CASH}:0/200`].sort());
  assert.equal(rules.handoverEntry({ kind: 'OFFSET', amount: 200, date: day('2026-11-02'), reference: 'x' }, 'Mr Wong'), null);
});

test('expenses leave the bank into their own category account; nothing for zero', () => {
  assert.deepEqual(shape(rules.expenseEntry({ amount: 1200, date: day('2026-11-01'), category: 'Rent', vendor: 'Landlord' })), [`cat:Rent:1200/0`, `${ACC.CASH}:0/1200`].sort());
  assert.equal(rules.expenseEntry({ amount: 0, date: day('2026-11-01'), category: 'Rent', vendor: 'x' }), null);
});

test('an unbalanced or negative entry is refused rather than written; cents are rounded', () => {
  assert.throws(() => rules.settle({ date: new Date(), memo: 'bad', lines: [{ account: { code: '1000' }, debit: 10 }, { account: { code: '4000' }, credit: 9 }] }), /Unbalanced/);
  assert.throws(() => rules.settle({ date: new Date(), memo: 'neg', lines: [{ account: { code: '1000' }, debit: -5 }, { account: { code: '4000' }, credit: -5 }] }), /Negative/);
  const e = rules.settle({ date: new Date(), memo: 'cents', lines: [{ account: { code: '1100' }, debit: 0.1 + 0.2 }, { account: { code: '4000' }, credit: 0.3 }] });
  assert.equal(e.lines[0].debit, 0.3);
});

// ── The ledger writer, against an in-memory database ────────────────────────

function memoryDb(records = {}) {
  const accounts = [], entries = [], periods = records.periods ?? [];
  let n = 0;
  const id = p => `${p}${++n}`;
  const match = (row, where = {}) => Object.entries(where).every(([k, v]) => k === 'OR' ? v.some(c => match(row, c)) : v && typeof v === 'object' && 'in' in v ? v.in.includes(row[k]) : v && typeof v === 'object' && 'startsWith' in v ? String(row[k]).startsWith(v.startsWith) : row[k] === v);
  const table = rows => ({
    findUnique: async ({ where }) => rows.find(r => match(r, where)) ?? null,
    findFirst: async ({ where }) => rows.find(r => match(r, where)) ?? null,
    findMany: async ({ where } = {}) => rows.filter(r => match(r, where)),
  });
  const db = {
    accounts, entries, locks: 0,
    $executeRaw: async () => { db.locks += 1; db.onLock?.(); return 1; },
    $transaction: async fn => fn(db),
    account: { ...table(accounts), create: async ({ data }) => { const a = { id: id('acc'), ...data }; accounts.push(a); return a; },
      upsert: async ({ where, create }) => accounts.find(a => a.code === where.code) ?? db.account.create({ data: create }) },
    accountingPeriod: { findMany: async ({ where } = {}) => periods.filter(p => match(p, where)) },
    journalEntry: {
      findMany: async ({ where }) => entries.filter(e => match(e, where)).map(e => ({ ...e, lines: e.lines.map(l => ({ accountId: l.accountId, debit: l.debit, credit: l.credit })) })),
      deleteMany: async ({ where }) => { const keep = entries.filter(e => !match(e, where)); const gone = entries.length - keep.length; entries.splice(0, entries.length, ...keep); return { count: gone }; },
      create: async ({ data }) => { const e = { id: id('je'), ...data, lines: data.lines.create }; entries.push(e); return e; },
      count: async ({ where } = {}) => entries.filter(e => match(e, where)).length,
    },
    invoice: table(records.invoices ?? []),
    studentPayment: table(records.payments ?? []),
    expense: table(records.expenses ?? []),
    paymentAllocation: table([]), teacherStatement: table([]), teacherStatementAdjustment: table([]), teacherSettlement: table([]), teacherFundMovement: table([]),
  };
  return db;
}
function writer(enabled = true) {
  return load('accounting', {
    '@/config/features': { FEATURES: { accounting: enabled } },
    './receipt-number': { receiptNo: p => p.receiptNumber ? `R-${String(p.receiptNumber).padStart(5, '0')}` : `P-${p.id.slice(-6)}` },
    './accounting-rules': rules,
  });
}

test('posting replaces the entry for its record, so saving twice never doubles it', async () => {
  const inv = { id: 'inv1', number: 1, status: 'SENT', issueDate: day('2026-11-01'), items: [{ amount: 100, kind: 'SUBJECT' }], allocations: [], student: { name: 'Aina', studentCode: 'S0001' } };
  const db = memoryDb({ invoices: [inv] });
  const ledger = writer();
  await ledger.postInvoice(db, 'inv1');
  await ledger.postInvoice(db, 'inv1');
  assert.equal(db.entries.filter(e => e.source === 'INVOICE').length, 1);
  assert.match(db.entries[0].memo, /Invoice #1 · Aina \(S0001\)/);
  inv.status = 'DRAFT';
  await ledger.postInvoice(db, 'inv1');
  assert.equal(db.entries.length, 0, 'reopening to draft removes the entry');
  inv.status = 'SENT'; await ledger.postInvoice(db, 'inv1');
  db.invoice.findUnique = async () => null;
  await ledger.postInvoice(db, 'inv1');
  assert.equal(db.entries.length, 0, 'a deleted invoice leaves no entry');
});

test('each expense category gets its own account the first time it is used', async () => {
  const db = memoryDb({ expenses: [
    { id: 'e1', amount: 1200, date: day('2026-11-01'), category: 'Rent', vendor: 'Landlord' },
    { id: 'e2', amount: 80, date: day('2026-11-02'), category: 'Utilities', vendor: 'TNB' },
    { id: 'e3', amount: 60, date: day('2026-11-03'), category: 'Rent', vendor: 'Landlord' },
  ] });
  db.accounts.push({ id: 'acc-tp', code: '5000', name: 'Teacher pay', type: 'EXPENSE' });
  const ledger = writer();
  for (const e of ['e1', 'e2', 'e3']) await ledger.postExpense(db, e);
  const categories = Array.from(db.accounts.filter(a => a.subtype === 'EXPENSE_CATEGORY'), a => `${a.code} ${a.name}`);
  assert.deepEqual(categories, ['5001 Rent', '5002 Utilities']);
  assert.equal(db.entries.length, 3);
  // A category named like the teacher pay account still gets its own account.
  db.expense.findUnique = async () => ({ id: 'e4', amount: 10, date: day('2026-11-04'), category: 'Teacher pay', vendor: 'x' });
  await ledger.postExpense(db, 'e4');
  assert.equal(db.accounts.find(a => a.name === 'Teacher pay' && a.subtype === 'EXPENSE_CATEGORY')?.code, '5003');
});

test('with the module off, or a client without ledger tables, nothing is written', async () => {
  const db = memoryDb({ invoices: [{ id: 'inv1', number: 1, status: 'SENT', issueDate: day('2026-11-01'), items: [{ amount: 100, kind: 'SUBJECT' }], allocations: [], student: { name: 'A' } }] });
  await writer(false).postInvoice(db, 'inv1');
  assert.equal(db.entries.length, 0);
  const noLedger = { invoice: db.invoice };
  await writer().postInvoice(noLedger, 'inv1'); // must not throw
});

test('every money write in the app posts to the ledger in its own transaction', () => {
  const source = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const expect = {
    'src/lib/tuition-billing.ts': ['postInvoice(tx, invoice.id)'],
    'src/lib/student-accounts.ts': ['postAllocation(tx, allocation.id)', 'postInvoice(tx, invoice.id)', 'postPayment(tx, payment.id)', 'removeSource(tx, SOURCES.ALLOCATION', 'removeSource(tx, SOURCES.PAYMENT', 'postInvoice(tx, invoiceId)'],
    'src/app/actions/invoices.ts': ['postInvoice(tx, id)'],
    'src/app/actions/teachers.ts': ['postStatement(tx, statement.id)', 'postAdjustment(tx, adjustment.id)', 'postHandover(tx, movement.id)', 'postSettlement(tx, settlement.id)'],
    'src/app/actions/expenses.ts': ['postExpense(tx, saved.id)', 'postExpense(tx, id)'],
  };
  for (const [file, calls] of Object.entries(expect)) for (const call of calls) assert.ok(source(file).includes(call), `${file} is missing ${call}`);
  // Two recordPayment-style creates (single and family) each post the payment.
  assert.equal(source('src/lib/student-accounts.ts').split('await postPayment(tx, payment.id)').length - 1, 2);
});


// ── Closed months ────────────────────────────────────────────────────────────

test('dates in a closed month move to the first day of the next open month', () => {
  const closed = new Set(['2026-09', '2026-10']);
  const moved = rules.openDate(day('2026-09-15'), closed);
  assert.equal(moved.moved, true);
  assert.equal(moved.date.getTime(), day('2026-11-01').getTime());
  assert.equal(rules.openDate(day('2026-11-03'), closed).moved, false);
  assert.equal(rules.monthOf(new Date('2026-10-31T16:30:00Z')), '2026-11', 'half past midnight on 1 Nov in Malaysia');
  assert.equal(rules.monthLast('2026-02').getTime(), day('2026-03-01').getTime() - 1);
  assert.equal(rules.nextMonth('2026-12'), '2027-01');
});

test('a correction posts only the difference between what is locked and what is wanted', () => {
  const locked = [{ accountId: 'ar', debit: 200, credit: 0 }, { accountId: 'fees', debit: 0, credit: 200 }];
  assert.deepEqual(Array.from(rules.correctionLines(locked, locked)), [], 'unchanged: nothing to post');
  const up = Array.from(rules.correctionLines(locked, [{ accountId: 'ar', debit: 230, credit: 0 }, { accountId: 'fees', debit: 0, credit: 230 }]), l => ({ ...l }));
  assert.deepEqual(up, [{ accountId: 'ar', debit: 30, credit: 0 }, { accountId: 'fees', debit: 0, credit: 30 }]);
  const gone = Array.from(rules.correctionLines(locked, []), l => ({ ...l }));
  assert.deepEqual(gone, [{ accountId: 'ar', debit: 0, credit: 200 }, { accountId: 'fees', debit: 200, credit: 0 }], 'removed: a full reversal');
});

test('a closed month never changes: edits post corrections today, deletions post reversals, re-saving posts nothing', async () => {
  const expense = { id: 'e1', amount: 1200, date: day('2026-10-05'), category: 'Rent', vendor: 'Landlord' };
  const db = memoryDb({ expenses: [expense] });
  db.accounts.push({ id: 'acc-cash', code: '1000', name: 'Cash & bank', type: 'ASSET' });
  const ledger = writer();
  await ledger.postExpense(db, 'e1');
  const original = db.entries[0];
  // October is closed from here on.
  db.accountingPeriod.findMany = async () => [{ label: '2026-10', closed: true }];

  await ledger.postExpense(db, 'e1');
  assert.equal(db.entries.length, 1, 're-saving an unchanged record posts nothing');
  assert.equal(db.entries[0], original, 'the closed entry is untouched');

  expense.amount = 1250;
  await ledger.postExpense(db, 'e1');
  assert.equal(db.entries.length, 2);
  const correction = db.entries[1];
  assert.match(correction.memo, /^Correction to a closed month/);
  assert.equal(rules.monthOf(correction.date), rules.monthOf(new Date()), 'dated today');
  assert.deepEqual(Array.from(correction.lines, l => l.debit - l.credit).sort((a, b) => a - b), [-50, 50]);

  expense.amount = 1300;
  await ledger.postExpense(db, 'e1');
  assert.equal(db.entries.length, 2, 'a second edit replaces the open correction, it does not stack');
  assert.deepEqual(Array.from(db.entries[1].lines, l => l.debit - l.credit).sort((a, b) => a - b), [-100, 100]);

  db.expense.findUnique = async () => null;
  await ledger.postExpense(db, 'e1');
  assert.equal(db.entries.length, 2);
  assert.match(db.entries[1].memo, /^Reversal to a closed month/);
  const netByAccount = new Map();
  for (const e of db.entries) for (const l of e.lines) netByAccount.set(l.accountId, (netByAccount.get(l.accountId) ?? 0) + l.debit - l.credit);
  assert.ok([...netByAccount.values()].every(v => Math.abs(v) < 0.001), 'after the reversal the expense nets to zero');
  assert.equal(db.entries[0], original);
});

test('something that belongs to a closed month is posted on the first day of the next open month', async () => {
  const db = memoryDb({ expenses: [{ id: 'e2', amount: 90, date: day('2026-10-20'), category: 'Utilities', vendor: 'TNB' }], periods: [{ label: '2026-10', closed: true }] });
  db.accounts.push({ id: 'acc-cash', code: '1000', name: 'Cash & bank', type: 'ASSET' });
  await writer().postExpense(db, 'e2');
  assert.equal(db.entries[0].date.getTime(), day('2026-11-01').getTime());
  assert.match(db.entries[0].memo, /belongs to 20 Oct 2026 \(month closed\)/);
});


// ── Review fixes ─────────────────────────────────────────────────────────────

test('a new category account takes the lock, then reuses an account another save just created', async () => {
  const db = memoryDb({ expenses: [{ id: 'e1', amount: 50, date: day('2026-11-02'), category: 'Printing', vendor: 'Shop' }] });
  db.accounts.push({ id: 'acc-cash', code: '1000', name: 'Cash & bank', type: 'ASSET' }, { id: 'acc-5001', code: '5001', name: 'Rent', type: 'EXPENSE', subtype: 'EXPENSE_CATEGORY' });
  // While this save waits for the lock, another save commits the same new category.
  db.onLock = () => db.accounts.push({ id: 'acc-5002', code: '5002', name: 'Printing', type: 'EXPENSE', subtype: 'EXPENSE_CATEGORY' });
  await writer().postExpense(db, 'e1');
  assert.equal(db.locks, 1);
  assert.equal(db.accounts.filter(a => a.name === 'Printing').length, 1, 'no duplicate account, no clashing code');
  assert.ok(db.entries[0].lines.some(l => l.accountId === 'acc-5002'));
});

test('a stopped rebuild never empties the books, and carrying on finishes the same as one full run', async () => {
  const expenses = Array.from({ length: 250 }, (_, i) => ({ id: `e${String(i).padStart(3, '0')}`, amount: 10 + i, date: day('2026-11-02'), category: 'Supplies', vendor: 'Shop' }));
  const full = memoryDb({ expenses: expenses.map(e => ({ ...e })) });
  await writer().rebuildLedger(full);
  assert.equal(full.entries.length, 250);

  const db = memoryDb({ expenses: expenses.map(e => ({ ...e })) });
  db.entries.push({ id: 'stale', source: 'EXPENSE', sourceId: 'deleted-expense', date: day('2026-11-01'), memo: 'old', lines: [] });
  const ledger = writer();
  let cursor = null, calls = 0;
  do {
    const step = await ledger.rebuildLedgerStep(db, cursor, 0); // stop as soon as allowed
    calls += 1;
    if (step.next) assert.ok(db.entries.length > 0, 'nothing was wiped up front');
    cursor = step.next ? { ...step.next } : null;
  } while (cursor && calls < 50);
  assert.ok(calls > 3, 'it really ran in several steps');
  assert.equal(db.entries.filter(e => e.source === 'EXPENSE').length, 250);
  assert.equal(db.entries.some(e => e.id === 'stale'), false, 'an entry whose record is gone is removed when its step finishes');
  const totals = d => Array.from(d.entries, e => e.lines.reduce((s, l) => s + l.debit, 0)).reduce((a, b) => a + b, 0);
  assert.equal(totals(db), totals(full));
});

// ── Balances brought forward at go-live ─────────────────────────────────────

test('brought-forward balances post against Opening balances, never as income, cash received or teacher pay', () => {
  const owed = rules.invoiceEntry({ number: 1, status: 'SENT', issueDate: day('2026-11-30'), items: [{ amount: 90, kind: rules.OPENING_KIND }] }, 'Aina');
  assert.deepEqual(shape(owed), [`${ACC.RECEIVABLE}:90/0`, `${ACC.OPENING}:0/90`].sort());
  const mixed = rules.invoiceEntry({ number: 2, status: 'SENT', issueDate: day('2026-12-01'), items: [{ amount: 90, kind: rules.OPENING_KIND }, { amount: 60, kind: 'SUBJECT' }] }, 'Aina');
  assert.deepEqual(shape(mixed), [`${ACC.RECEIVABLE}:150/0`, `${ACC.OPENING}:0/90`, `${ACC.TUITION}:0/60`].sort());
  const prepaid = rules.paymentEntry({ amount: 180, receivedAt: day('2026-11-30'), holder: 'CENTRE', method: rules.OPENING_METHOD }, 'P-1', 'Aina');
  assert.deepEqual(shape(prepaid), [`${ACC.OPENING}:180/0`, `${ACC.STUDENT_CREDIT}:0/180`].sort(), 'already in the opening bank balance');
  assert.deepEqual(shape(rules.statementEntry({ month: '2026-10', gross: 1200 }, 'Cikgu Lim', true)), [`${ACC.OPENING}:1200/0`, `${ACC.TEACHER_PAYABLE}:0/1200`].sort());
  assert.deepEqual(shape(rules.handoverEntry({ kind: rules.OPENING_KIND, amount: 250, date: day('2026-11-30'), reference: 'x' }, 'Cikgu Lim')), [`${ACC.TEACHER_CASH}:250/0`, `${ACC.OPENING}:0/250`].sort());
  assert.deepEqual(shape(rules.openingEntry({ date: day('2026-11-30'), cash: 15234.5, capital: 5000 })), [`${ACC.CASH}:15234.5/0`, `${ACC.OPENING}:0/15234.5`, `${ACC.OPENING}:5000/0`, `${ACC.CAPITAL}:0/5000`].sort());
  assert.equal(rules.openingEntry({ date: day('2026-11-30'), cash: 0, capital: 0 }), null);
});

test('money a teacher held at go-live adds to what they hold; handovers and offsets take from it', () => {
  const calc = load('teacher-calculation', { './tuition-calculation': load('tuition-calculation') });
  const moves = [{ kind: 'OPENING', amount: 250 }, { kind: 'HANDOVER', amount: 100 }, { kind: 'OFFSET', amount: 50 }];
  assert.equal(Array.from(moves, calc.fundMovementOut).reduce((a, b) => a + b, 0), -100, 'net: the teacher still holds 100 more than their in-class collections');
});
