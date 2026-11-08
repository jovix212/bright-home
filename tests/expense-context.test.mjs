import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { z } from 'zod';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';

function compile(path, imports = {}) {
  const mod = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { module: mod, exports: mod.exports, URL, URLSearchParams, FormData, Date,
    require: name => { if (name in imports) return imports[name]; if (name === '@/lib/accounting') return { postInvoice: async () => {}, postPayment: async () => {}, postAllocation: async () => {}, postStatement: async () => {}, postAdjustment: async () => {}, postSettlement: async () => {}, postHandover: async () => {}, postExpense: async () => {}, removeSource: async () => {}, SOURCES: {} }; if (name === '@/lib/audit-log') return { writeAudit: async () => {}, auditAfterCommit: async () => {}, auditMoney: v => String(v), changed: () => [] }; throw Error(`Unmocked ${name}`); } });
  return mod.exports;
}
const returns = compile('../src/lib/return-location.ts');
const dates = compile('../src/lib/date-range.ts');
const forms = compile('../src/lib/forms.ts', { zod: { z } });
class Redirect extends Error { constructor(href) { super(href); this.href = href; } }
class NotFound extends Error {}
function fixture({ role = 'OWNER', grants = ['expense.create', 'expense.edit', 'expense.delete'], enabled = true, failWrite = false } = {}) {
  const calls = [], user = { id: 'actor-1', role }, keys = new Set(grants);
  const auth = {
    requireUser: async () => { calls.push({ user: true }); return user; },
    requirePermission: async key => { calls.push({ permission: key }); if (role !== 'OWNER' && !keys.has(key)) throw new Redirect('/'); return user; },
    hasPermission: async (_user, key) => role === 'OWNER' || keys.has(key),
  };
  const guards = { requireFeature: key => { calls.push({ feature: key }); if (!enabled) throw new NotFound(); } };
  const navigation = { notFound: () => { throw new NotFound(); }, redirect: href => { throw new Redirect(href); } };
  const access = compile('../src/lib/expense-access.ts', {
    'next/navigation': navigation, './auth': auth, '@/config/feature-guards': guards, './return-location': returns,
  });
  const db = { prisma: { expense: {
    create: async input => { calls.push({ write: 'create', input }); if (failWrite) throw Error('Uncertain write'); return { id: 'expense-new' }; },
    update: async input => { calls.push({ write: 'update', input }); if (failWrite) throw Error('Uncertain write'); return { id: input.where.id }; },
    delete: async input => { calls.push({ write: 'delete', input }); return { id: input.where.id }; },
    findMany: async () => { calls.push({ read: 'expenses' }); throw Error('Unexpected expense read'); },
    findUnique: async () => { calls.push({ audit: 'before' }); return null; },
  }, expenseCategory: { findMany: async () => { calls.push({ read: 'categories' }); throw Error('Unexpected category read'); } } } };
  // Saves run in one transaction with their ledger entry; the fake passes straight through.
  db.prisma.$transaction = async fn => fn(db.prisma);
  const actions = compile('../src/app/actions/expenses.ts', {
    'next/cache': { revalidatePath: path => calls.push({ revalidate: path }) }, 'next/navigation': navigation,
    zod: { z }, '@/lib/db': db, '@/lib/auth': auth, '@/config/feature-guards': guards,
    '@/lib/date-range': dates, '@/lib/flash': { setFlash: async message => calls.push({ flash: message }) },
    '@/lib/forms': forms, '@/lib/expense-access': access,
  });
  return { calls, actions, access, auth, navigation, db };
}
function data(extra = {}) {
  const values = { date: '2026-10-15', category: 'Saved inactive category', vendor: '  QA Stationery  ',
    amount: '187.50', description: '  ', paymentMethod: 'Legacy manual method',
    receiptUrl: '', notes: '  QA note  ', isOneTime: 'true', ...extra };
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) if (value !== undefined) form.set(key, value);
  return form;
}

test('expense feature and Teacher guards reject viewers/mutations before expense data or writes', async () => {
  const disabled = fixture({ enabled: false });
  await assert.rejects(() => disabled.access.requireExpenseAccess(), NotFound);
  assert.equal(disabled.calls.some(x => x.user || x.permission || x.read || x.write), false);
  const teacher = fixture({ role: 'TEACHER' });
  await assert.rejects(() => teacher.access.requireExpenseAccess(), NotFound);
  await assert.rejects(() => teacher.actions.createExpenseInContext({ status: 'idle' }, data()), NotFound);
  await assert.rejects(() => teacher.actions.updateExpenseInContext({ status: 'idle' }, data({ id: 'existing' })), NotFound);
  assert.equal(teacher.calls.some(x => x.read || x.write), false);
});

test('existing Staff read scope remains while each mutation still requires its current grant', async () => {
  const f = fixture({ role: 'STAFF', grants: [] });
  assert.equal((await f.access.requireExpenseAccess()).role, 'STAFF');
  await assert.rejects(() => f.actions.createExpenseInContext({ status: 'idle' }, data()), error => error.href === '/');
  await assert.rejects(() => f.actions.updateExpense({ status: 'idle' }, data({ id: 'existing' })), error => error.href === '/');
  assert.equal(f.calls.some(x => x.write), false);
});

test('direct/context create/update share validation, with no writes or success/redirect on invalid input', async () => {
  for (const name of ['createExpense', 'createExpenseInContext', 'updateExpense', 'updateExpenseInContext']) {
    const f = fixture();
    const state = await f.actions[name]({ status: 'idle' }, data({ id: 'existing', vendor: '  ', amount: '0', date: '2026-02-30' }));
    assert.equal(state.status, 'error', name);
    for (const key of ['vendor', 'amount', 'date']) assert.ok(state.fieldErrors[key], `${name}:${key}`);
    assert.equal(f.calls.some(x => x.write || x.flash || x.revalidate), false);
  }
});

test('context create returns only saved identity, preserving field meanings, unknown values and actor attribution', async () => {
  const f = fixture();
  const state = await f.actions.createExpenseInContext({ status: 'idle' }, data());
  assert.equal(state.status, 'success'); assert.equal(state.result.expenseId, 'expense-new');
  assert.deepEqual(Object.keys(state.result), ['expenseId']);
  const writes = f.calls.filter(x => x.write); assert.equal(writes.length, 1);
  const saved = writes[0].input.data;
  assert.equal(saved.date.toISOString(), '2026-10-15T00:00:00.000Z');
  assert.equal(saved.vendor, 'QA Stationery'); assert.equal(saved.amount, 187.5);
  assert.equal(saved.category, 'Saved inactive category'); assert.equal(saved.paymentMethod, 'Legacy manual method');
  assert.equal(saved.description, null); assert.equal(saved.receiptUrl, null); assert.equal(saved.notes, 'QA note');
  assert.equal(saved.isOneTime, true); assert.equal(saved.createdById, 'actor-1'); assert.equal(saved.updatedById, 'actor-1');
  assert.equal(f.calls.some(x => x.flash), false);
  assert.deepEqual(f.calls.filter(x => x.revalidate).map(x => x.revalidate), ['/expenses', '/expenses/expense-new']);
});

test('legacy create redirects to the saved detail with only a safe filtered Expenses return', async () => {
  const f = fixture(); const returnTo = '/expenses?q=Stationery&from=2026-10-01&to=2026-10-31&page=2';
  await assert.rejects(() => f.actions.createExpense({ status: 'idle' }, data({ returnTo })), error => {
    assert.ok(error instanceof Redirect); const url = new URL(error.href, 'https://example.test');
    assert.equal(url.pathname, '/expenses/expense-new'); assert.equal(url.searchParams.get('returnTo'), returnTo); return true;
  });
  assert.equal(f.calls.filter(x => x.write).length, 1);
  assert.equal(f.calls.find(x => x.flash).flash, 'Expense recorded.');
});

test('legacy/context update share the exact field write and never replace creation attribution', async () => {
  const legacy = fixture(), context = fixture();
  await assert.rejects(() => legacy.actions.updateExpense({ status: 'idle' }, data({ id: 'existing', isOneTime: undefined })), error => error.href === '/expenses/existing');
  const state = await context.actions.updateExpenseInContext({ status: 'idle' }, data({ id: 'existing', isOneTime: undefined }));
  assert.equal(state.status, 'success'); assert.equal(state.result.expenseId, 'existing');
  const left = legacy.calls.find(x => x.write), right = context.calls.find(x => x.write);
  assert.equal(JSON.stringify(left), JSON.stringify(right));
  assert.equal(right.input.data.isOneTime, false); assert.equal('createdById' in right.input.data, false);
  assert.equal(right.input.where.id, 'existing');
});

test('missing update identity and an uncertain persistence result cannot report success or retry automatically', async () => {
  const missing = fixture();
  assert.equal((await missing.actions.updateExpenseInContext({ status: 'idle' }, data())).status, 'error');
  assert.equal(missing.calls.some(x => x.write), false);
  const uncertain = fixture({ failWrite: true });
  const state = await uncertain.actions.createExpenseInContext({ status: 'idle' }, data());
  assert.equal(state.status, 'error'); assert.match(state.message, /could not be confirmed/); assert.match(state.message, /Check Expenses before trying again/);
  assert.equal(uncertain.calls.filter(x => x.write).length, 1);
  assert.equal(uncertain.calls.some(x => x.revalidate || x.flash), false);
});

test('expense return locations reject external, foreign-module, duplicate and command URLs', () => {
  const { expenseListReturn, expenseDetailLocation } = fixture().access;
  const valid = '/expenses?q=QA+Stationery&page=2&from=2026-10-01&to=2026-10-31';
  assert.equal(expenseListReturn(valid), valid);
  for (const href of ['https://evil.test/expenses', '//evil.test/expenses', '/students', '/expenses/new', '/expenses/x', '/expenses?page=2&page=3', '/expenses?delete=yes', '/expenses?from=2026-02-30']) assert.equal(expenseListReturn(href), '/expenses', href);
  assert.equal(expenseDetailLocation('existing', null), '/expenses/existing');
  assert.equal(new URL(expenseDetailLocation('existing', 'https://evil.test'), 'https://example.test').searchParams.get('returnTo'), '/expenses');
});

test('editor DTO contains only current expense form fields, without creator/account metadata', () => {
  const dto = fixture().access.expenseEditorData({ id: 'existing', date: new Date('2026-10-15'), amount: 187.5, vendor: 'QA', category: 'Materials', createdById: 'private', updatedById: 'private', otherSecret: 'hidden' });
  assert.equal(dto.id, 'existing'); assert.equal(dto.amount, 187.5);
  for (const key of ['createdById', 'updatedById', 'otherSecret']) assert.equal(key in dto, false);
});

test('actual list/detail/new routes deny Teacher before loading expense, category or creator records', async () => {
  const f = fixture({ role: 'TEACHER' });
  const stub = () => null;
  const common = { react: React, 'react/jsx-runtime': jsxRuntime, 'next/link': { default: stub }, 'next/navigation': f.navigation,
    '@/lib/db': f.db, '@/lib/auth': f.auth, '@/lib/expense-access': f.access,
    '@/components/PageHeader': { PageHeader: stub }, '@/components/CreatorChip': { CreatorChip: stub },
    '@/components/SearchInput': { SearchInput: stub }, '@/components/Pagination': { Pagination: stub },
    '@/components/PhoneFilters': { PhoneFilters: ({ children }) => children },
    '@/lib/users': { loadCreators: async () => { f.calls.push({ read: 'creators' }); throw Error('Unexpected creators'); } },
    '@/lib/format': { formatRM: String }, '@/lib/date-range': dates, './DateRangeFilter': { DateRangeFilter: stub },
    '@/components/operations/ExpenseEditor': { ExpenseEditorProvider: stub, ExpenseEditorButton: stub, ExpenseEditorNotice: stub },
    './ExpenseDetailClient': { ExpenseDetailClient: stub }, '../ExpenseForm': { ExpenseForm: stub }, '@/app/actions/expenses': f.actions,
  };
  for (const path of ['../src/app/(app)/expenses/page.tsx', '../src/app/(app)/expenses/[id]/page.tsx', '../src/app/(app)/expenses/new/page.tsx']) {
    const page = compile(path, common).default;
    await assert.rejects(() => page({ params: Promise.resolve({ id: 'existing' }), searchParams: Promise.resolve({}) }), NotFound);
  }
  assert.equal(f.calls.some(x => x.read || x.write), false);
});
