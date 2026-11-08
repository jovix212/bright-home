import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function load(file) {
  const filename = resolve(root, file), mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, Date, Math, Number, String, JSON, Intl, Map, Set, URLSearchParams, AbortSignal, console, require: id => id.startsWith('.') ? load(resolve(dirname(filename), `${id}.ts`).slice(root.length + 1)) : id.startsWith('@/') ? load(`src/${id.slice(2)}.ts`) : require(id) });
  return mod.exports;
}
const wb = load('src/lib/migration-workbook.ts');
const plain = v => JSON.parse(JSON.stringify(v));

/** A small, complete, valid workbook in the shape the loader reads (header, example row, data). */
function workbook(edit = {}) {
  const sheet = (name, rows) => [wb.SHEET_COLUMNS[name], wb.SHEET_COLUMNS[name].map(() => 'example'), ...rows];
  const centre = [[null, 'Item', 'Your answer'], ...Object.entries({
    [wb.CENTRE_ITEMS.start]: '2026-12', [wb.CENTRE_ITEMS.businessType]: 'Sole proprietor', [wb.CENTRE_ITEMS.name]: 'Pusat Tuisyen IJ',
    [wb.CENTRE_ITEMS.bankName]: 'Bank', [wb.CENTRE_ITEMS.accountNumber]: '123', [wb.CENTRE_ITEMS.bank]: 'RM 12,500.50', [wb.CENTRE_ITEMS.cashInHand]: '300',
    [wb.CENTRE_ITEMS.nextInvoice]: '2401', [wb.CENTRE_ITEMS.staffPreset]: 'Front desk', [wb.CENTRE_ITEMS.channel]: '@pijtest', [wb.CENTRE_ITEMS.auto]: 'Yes', [wb.CENTRE_ITEMS.parents]: 'Yes',
    ...edit.centre,
  }).map(([k, v]) => [null, k, v]), ...Object.values(wb.CENTRE_ITEMS).filter(k => !(edit.centre && k in edit.centre) && ![wb.CENTRE_ITEMS.start, wb.CENTRE_ITEMS.businessType, wb.CENTRE_ITEMS.name, wb.CENTRE_ITEMS.bankName, wb.CENTRE_ITEMS.accountNumber, wb.CENTRE_ITEMS.bank, wb.CENTRE_ITEMS.cashInHand, wb.CENTRE_ITEMS.nextInvoice, wb.CENTRE_ITEMS.staffPreset, wb.CENTRE_ITEMS.channel, wb.CENTRE_ITEMS.auto, wb.CENTRE_ITEMS.parents].includes(k)).map(k => [null, k, null])];
  const base = {
    Centre: centre,
    Fees: sheet('Fees', [['Mathematics', 'MATH', 'Form 1', '90', '2026-01'], ['Mathematics', '', 'Form 2', 95, new Date(2026, 0, 1)], ['English', 'BI', 'Form 1', '80', '']]),
    Teachers: sheet('Teachers', [['Cikgu Lim', '012-555 0101', 'lim@example.com', '2024-03', 'Commission', '', 'Mathematics', 'Yes', 'Yes', ''], ['Cikgu Tan', '', '', '2025-01', 'Monthly salary', '2800', 'English', '', '', '']]),
    Commission: sheet('Commission', [['Cikgu Lim', 'Mathematics', 'Form 1', '% of the fee', '40'], ['Cikgu Lim', 'Mathematics', 'Form 2', 'RM per student', '30']]),
    Students: sheet('Students', [['Aina', '', '2013', '', 'Female', '', 'Form 1', 'Mr Rahman', '012-345 6789', '', '', '', '2025-01-06', 'Active', '', ''], ['Amir', '', '2012', '', 'Male', '', 'Form 2', 'Mr Rahman', '012-345 6789', '', '', '', '', '', '', '']]),
    Subjects: sheet('Subjects', [['Aina', '012-345 6789', 'Mathematics', 'Form 1', '2026-01', 'Cikgu Lim', ''], ['Amir', '0123456789', 'Mathematics', 'Form 2', '', 'Cikgu Lim', ''], ['Aina', '012-345 6789', 'English', 'Form 1', '2026-02', 'Cikgu Tan', '']]),
    'Unpaid before start': sheet('Unpaid before start', [['Aina', '012-345 6789', '2026-11', '90', '']]),
    'Paid in advance': sheet('Paid in advance', [['Amir', '012-345 6789', '95', '']]),
    'Teacher money': sheet('Teacher money', [['Cikgu Lim', '250', '1200', '2026-10', ''], ['Cikgu Lim', '', '1350', '2026-11', '']]),
    Staff: sheet('Staff', [['Leo', 'leo@example.com', 'Owner', ''], ['Office', 'office@example.com', 'Staff', '']]),
    'Extra charges': sheet('Extra charges', [['Registration fee', '50', '']]),
    'Expense categories': sheet('Expense categories', [['Rent'], ['Utilities']]),
  };
  for (const [name, rows] of Object.entries(edit.rows ?? {})) base[name] = sheet(name, rows);
  for (const [name, fix] of Object.entries(edit.raw ?? {})) base[name] = fix(base[name]);
  return base;
}
const read = (edit, options) => { const r = wb.readWorkbook(workbook(edit), { thisYear: 2026, ...options }); return { plan: plain(r.plan), errors: plain(r.errors), warnings: plain(r.warnings) }; };
const messages = list => list.map(p => `${p.sheet}${p.row ? ` ${p.row}` : ''}: ${p.message}`).join('\n');

test('a complete workbook reads cleanly into a load plan', () => {
  const { plan, errors } = read();
  assert.equal(messages(errors), '');
  assert.equal(plan.start, '2026-12');
  assert.equal(plan.centre.bank, 12500.5, 'RM and thousands separators are accepted');
  assert.equal(plan.centre.nextInvoice, 2401);
  assert.equal(plan.centre.staffPreset, 'Front desk');
  assert.equal(plan.fees.length, 3);
  assert.equal(plan.fees[1].month, '2026-01', 'a real Excel date cell becomes YYYY-MM');
  assert.equal(plan.fees[1].code, 'MATH', 'a later row for the same subject reuses its code');
  assert.equal(plan.fees[2].month, '2026-12', 'blank fee start = the start month');
  assert.equal(plan.students.length, 2);
  assert.equal(plan.enrolments.length, 3);
  assert.equal(plan.enrolments[1].month, '2026-12');
  assert.equal(plan.enrolments[1].studentKey, plan.students[1].key, 'mobile written without spaces still matches');
  assert.deepEqual(plan.teacherMoney.map(m => [m.held, m.owed, m.month]), [[250, 1200, '2026-10'], [0, 1350, '2026-11']]);
  assert.deepEqual(plan.teachers.map(t => [t.mode, t.canBill]), [['COMMISSION', true], ['SALARY', false]]);
});

test('names, subjects and levels must match across sheets', () => {
  const { errors } = read({ rows: { Subjects: [
    ['Aina', '012-345 6789', 'Mathematics', 'Form 1', '2026-01', 'Cikgu Wong', ''],
    ['Nobody', '019-000 0000', 'Mathematics', 'Form 1', '2026-01', 'Cikgu Lim', ''],
    ['Aina', '012-345 6789', 'History', 'Form 1', '2026-01', 'Cikgu Lim', ''],
    ['Amir', '012-345 6789', 'English', 'Form 2', '2026-01', 'Cikgu Tan', ''],
    ['Amir', '012-345 6789', 'Mathematics', 'Form 9', '2026-01', 'Cikgu Lim', ''],
  ] } });
  const text = messages(errors);
  assert.match(text, /Teacher “Cikgu Wong” is not on the Teachers sheet/);
  assert.match(text, /Nobody \(019-000 0000\) is not on the Students sheet/);
  assert.match(text, /Subject “History” is not on the Fees sheet/);
  assert.match(text, /English Form 2 has no fee on the Fees sheet/);
  assert.match(text, /not one of Standard 1–6, Form 1–5/);
});

test('a special fee stops the load until it is agreed, or loads at the standard fee when told to', () => {
  const special = { rows: { Subjects: [['Aina', '012-345 6789', 'Mathematics', 'Form 1', '2026-01', 'Cikgu Lim', '70']] } };
  assert.match(messages(read(special).errors), /Special fee RM 70 .* the system bills the standard fee/);
  const accepted = read(special, { acceptStandardFees: true });
  assert.equal(accepted.errors.length, 0);
  assert.match(messages(accepted.warnings), /Special fee RM 70 ignored/);
});

test('balances on the start date must be from before it, one month per row', () => {
  const { errors } = read({ rows: {
    'Unpaid before start': [['Aina', '012-345 6789', '2026-12', '90', ''], ['Amir', '012-345 6789', '2026-11', '0', '']],
    'Teacher money': [['Cikgu Lim', '', '1200', '2026-09 and 2026-10', ''], ['Cikgu Tan', '', '2800', '2026-12', '']],
  } });
  const text = messages(errors);
  assert.match(text, /2026-12 is not before the start month 2026-12/);
  assert.match(text, /Amount still owed must be more than 0/);
  assert.match(text, /one month per row/);
  assert.match(text, /2026-12 is not before the start month/);
});

test('sign-in emails are unique across staff and teachers, and roles are checked', () => {
  const { errors } = read({ rows: { Staff: [['Leo', 'lim@example.com', 'Owner', ''], ['Office', 'not-an-email', 'Manager', '']] } });
  const text = messages(errors);
  assert.match(text, /Email lim@example.com is used twice/);
  assert.match(text, /does not look right/);
  assert.match(text, /Role must be Owner or Staff/);
});

test('a renamed column or a missing start month is refused rather than guessed', () => {
  const renamed = read({ raw: { Fees: rows => [rows[0].map(h => h === 'Monthly fee (RM)' ? 'Fee' : h), ...rows.slice(1)] } });
  assert.match(messages(renamed.errors), /Fees 1: Columns missing or renamed: Monthly fee \(RM\)/);
  const noStart = read({ centre: { [wb.CENTRE_ITEMS.start]: '' } });
  assert.match(messages(noStart.errors), /write the month as YYYY-MM/);
  const badChannel = read({ centre: { [wb.CENTRE_ITEMS.channel]: 'pij channel' } });
  assert.match(messages(badChannel.errors), /Telegram channel: write @name/);
});

test('commission rows only for commission teachers, at most 100%', () => {
  const { errors } = read({ rows: { Commission: [['Cikgu Tan', 'English', 'Form 1', '% of the fee', '40'], ['Cikgu Lim', 'Mathematics', 'Form 1', '% of the fee', '140']] } });
  const text = messages(errors);
  assert.match(text, /Cikgu Tan is paid a monthly salary/);
  assert.match(text, /at most 100 for a percentage/);
});
