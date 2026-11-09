import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as malaysiaDate from '../src/lib/malaysia-date.ts';

function load(file, dependencies = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, Date, Math, Number, String, JSON, Intl, URLSearchParams, Map, Set, require: key => { if (/malaysia-date$/.test(key)) return malaysiaDate;
    assert.ok(key in dependencies, `Unexpected dependency: ${key}`); return dependencies[key];
  } });
  return mod.exports;
}
const rules = load('accounting-rules');
const reports = load('accounting-reports', { './accounting-rules': rules });
const plain = value => JSON.parse(JSON.stringify(value)); // the sandbox has its own Array/Object
const q = (s, today = '2026-11-08') => plain(reports.parseAccountsQuery(new URLSearchParams(s), today));

// A small set of books: RM 1,000 fees issued, RM 600 paid, RM 300 teacher pay (RM 250 paid out), RM 120 rent.
const nets = [
  { code: '1000', name: 'Cash & bank', type: 'ASSET', debit: 600, credit: 370 },
  { code: '1100', name: 'Fees receivable', type: 'ASSET', debit: 1000, credit: 600 },
  { code: '2100', name: 'Student credit (paid in advance)', type: 'LIABILITY', debit: 600, credit: 600 },
  { code: '2200', name: 'Teacher pay payable', type: 'LIABILITY', debit: 250, credit: 300 },
  { code: '4000', name: 'Tuition fees', type: 'INCOME', debit: 0, credit: 1000 },
  { code: '5000', name: 'Teacher pay', type: 'EXPENSE', debit: 300, credit: 0 },
  { code: '5001', name: 'Rent', type: 'EXPENSE', debit: 120, credit: 0 },
];

test('the period defaults to this month so far, and bad input is refused', () => {
  assert.deepEqual(q(''), { view: 'pl', from: '2026-11-01', to: '2026-11-08', account: '1000' });
  assert.deepEqual(q('view=ledger&account=5001&from=2026-01-01&to=2026-03-31'), { view: 'ledger', from: '2026-01-01', to: '2026-03-31', account: '5001' });
  assert.equal(q('to=2026-02-15').from, '2026-02-01');
  for (const bad of ['view=cash', 'from=2026-02-30', 'from=2026-12-01&to=2026-11-01', 'account=../x', 'to=yesterday']) assert.throws(() => q(bad), /./, bad);
});

test('quick periods cover this and last month and year, including month and leap-year ends', () => {
  const p = Object.fromEntries(plain(reports.accountsPresets('2028-03-10')).map(x => [x.id, `${x.from}..${x.to}`]));
  assert.deepEqual(p, { 'this-month': '2028-03-01..2028-03-10', 'last-month': '2028-02-01..2028-02-29', 'this-year': '2028-01-01..2028-03-10', 'last-year': '2027-01-01..2027-12-31' });
  assert.equal(plain(reports.accountsPresets('2027-01-05')).find(x => x.id === 'last-month').from, '2026-12-01');
});

test('trial balance nets each account to one side, and debits equal credits', () => {
  const tb = plain(reports.trialBalance(nets));
  assert.equal(tb.balanced, true);
  assert.equal(tb.totalDebit, 230 + 400 + 300 + 120);
  assert.equal(tb.totalCredit, 50 + 1000);
  assert.ok(!tb.rows.some(r => r.code === '2100'), 'a zero balance is left out');
  assert.deepEqual(tb.section.rows.at(-1), ['', 'Total', '', 1050, 1050]);
});

test('profit and loss shows income and costs as positive amounts and the net result', () => {
  const pl = plain(reports.profitAndLoss(nets));
  assert.deepEqual(pl.income, [{ code: '4000', name: 'Tuition fees', amount: 1000 }]);
  assert.deepEqual(pl.expenses.map(e => e.amount), [300, 120]);
  assert.equal(pl.netProfit, 580);
  assert.deepEqual(pl.section.rows.at(-1), ['', 'Net profit', 580]);
  assert.equal(plain(reports.profitAndLoss([{ code: '5001', name: 'Rent', type: 'EXPENSE', debit: 90, credit: 0 }])).section.rows.at(-1)[1], 'Net loss');
});

test('the balance sheet balances, with profit to date in equity', () => {
  const bs = plain(reports.balanceSheet(nets));
  assert.equal(bs.totalAssets, 230 + 400);
  assert.equal(bs.totalLiabilities, 50);
  assert.equal(bs.totalEquity, 580);
  assert.equal(bs.balanced, true);
  assert.deepEqual(bs.sections.map(s => s.title), ['Assets', 'Liabilities', 'Equity']);
  assert.deepEqual(bs.sections[2].rows[0], ['3950', 'Profit to date', 580]);
});

test('the ledger runs a balance from the opening figure on the account\'s normal side, linking each line to its record', () => {
  const asset = { code: '1000', name: 'Cash & bank', type: 'ASSET' };
  const items = [
    { date: new Date('2026-11-02T00:00:00+08:00'), memo: 'Receipt R-00001', source: 'PAYMENT', sourceId: 'p1', debit: 300, credit: 0 },
    { date: new Date('2026-11-05T00:00:00+08:00'), memo: 'Rent', source: 'EXPENSE', sourceId: 'e1', debit: 0, credit: 120 },
  ];
  const links = new Map([['PAYMENT:p1', '/students/s1?tab=account'], ['EXPENSE:e1', '/expenses/e1']]);
  const gl = plain(reports.ledger(asset, 100, items, links, d => d.toISOString().slice(0, 10)));
  assert.deepEqual(gl.section.rows.map(r => r.at(-1)), [100, 400, 280]);
  assert.equal(gl.closing, 280);
  assert.deepEqual([gl.debits, gl.credits], [300, 120]);
  assert.equal(gl.section.cellLinks[1][2], '/students/s1?tab=account');
  assert.equal(gl.section.rows[1][2], 'Payment');
  // A liability shows its credit balance as a positive figure.
  const credit = plain(reports.ledger({ code: '2100', name: 'Student credit', type: 'LIABILITY' }, -50, [{ date: new Date(), memo: 'x', source: 'PAYMENT', sourceId: null, debit: 0, credit: 30 }]));
  assert.deepEqual(credit.section.rows.map(r => r.at(-1)), [50, 80]);
});

test('the Accounts tab appears in Reports only for people allowed to see the books', () => {
  const nav = load('report-navigation', { './return-location': {} });
  const ids = enabled => Array.from(nav.reportSectionLinks({ section: 'overview', month: '2026-11' }, true, enabled), l => l.id);
  assert.equal(ids(false).includes('accounts'), false);
  assert.equal(ids(undefined).includes('accounts'), false);
  assert.equal(ids(true).at(-1), 'accounts');
  assert.equal(Array.from(nav.reportSectionLinks({ section: 'overview', month: '2026-11' }, true, true)).find(l => l.id === 'accounts').href, '/reports/accounts');
  const links = Array.from(nav.reportExportLinks('view=pl&from=2026-11-01', '/api/reports/accounts/export', null), l => l.label);
  assert.deepEqual(links, ['Excel', 'CSV', 'PDF']);
});
