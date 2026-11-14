import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import * as malaysiaDate from '../src/lib/malaysia-date.ts';

function compile(path, imports = {}) {
  const mod = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { module: mod, exports: mod.exports, Date, Intl, URL, URLSearchParams,
    require: name => { if (/malaysia-date$/.test(name)) return malaysiaDate; if (name in imports) return imports[name]; if (name === '@/lib/audit-log') return { writeAudit: async () => {}, auditAfterCommit: async () => {}, auditMoney: v => String(v), changed: () => [] }; throw Error(`Unmocked ${name}`); } });
  return mod.exports;
}
const tuition = compile('../src/lib/tuition-calculation.ts');
const nav = compile('../src/lib/today-navigation.ts', { './tuition-calculation': tuition });
const dates = compile('../src/lib/date-range.ts');
const calculation = compile('../src/lib/teacher-calculation.ts', { './tuition-calculation': tuition });
const formats = compile('../src/lib/format.ts', { './tuition-calculation': tuition });
const features = { tuitionBilling: true, invoicing: true, students: true, teachers: true, reports: true, expenses: true, outreach: true };
const links = (extra = {}) => nav.todayWorkspaceLinks({ role: 'STAFF', keys: [], features, month: '2026-11', ...extra });
const plain = value => JSON.parse(JSON.stringify(value));

test('Owner current-period tasks point to canonical modules without duplicate manual creation', () => {
  const rows = links({ role: 'OWNER' });
  assert.deepEqual(Array.from(rows, r => r.id), ['monthly-billing', 'setup-review', 'earnings', 'expenses']);
  assert.equal(rows[0].href, '/invoices/monthly?month=2026-11');
  assert.equal(rows[1].href, '/reports?kind=overview&month=2026-11');
  assert.equal(rows[2].href, '/teachers/pay?view=month&month=2026-11');
  assert.equal(rows[3].href, '/expenses?from=2026-11-01&to=2026-11-30');
});

test('report-only Staff can reach setup/earnings independently of teacher operational access', () => {
  const rows = links({ keys: ['report.view'] });
  assert.equal(rows.find(r => r.id === 'earnings').href, '/reports?section=earnings&view=month&month=2026-11');
  assert.ok(rows.some(r => r.id === 'setup-review'));
  assert.equal(rows.some(r => r.id === 'monthly-billing'), false);
  assert.equal(links({ keys: ['teacher.view'] }).find(r => r.id === 'earnings').href, '/teachers/pay?view=month&month=2026-11');
  assert.deepEqual(Array.from(links(), r => r.id), ['expenses']);
});

test('Teacher gets only linked own teaching/year view and explicit individual monthly billing', () => {
  const own = links({ role: 'TEACHER', ownTeacherId: 'own/id ?&', keys: ['report.view', 'teacher.view', 'expense.create'] });
  assert.deepEqual(Array.from(own, r => r.id), ['attendance', 'teaching', 'own-earnings']);
  assert.equal(own[1].href, '/teachers/own%2Fid%20%3F%26?month=2026-11&tab=teaching&section=students');
  assert.equal(own[2].href, '/teachers/pay?view=year&year=2026');
  assert.equal(own[0].href, '/attendance');
  assert.deepEqual(Array.from(links({ role: 'TEACHER', keys: [] }), r => r.id), []);
  assert.deepEqual(Array.from(links({ role: 'TEACHER', keys: ['invoice.monthly.create'] }), r => r.id), ['assigned-billing', 'monthly-billing']);
});

test('disabled modules and broken dependencies omit dead task destinations', () => {
  const off = Object.fromEntries(Object.keys(features).map(key => [key, false]));
  assert.equal(links({ role: 'OWNER', features: off }).length, 0);
  assert.equal(links({ role: 'TEACHER', ownTeacherId: 'own', keys: ['invoice.monthly.create'], features: off }).length, 0);
  for (const key of ['invoicing', 'students', 'tuitionBilling']) assert.equal(links({ role: 'OWNER', features: { ...features, [key]: false } }).some(r => r.id === 'monthly-billing'), false);
  assert.equal(links({ keys: ['report.view'], features: { ...features, teachers: false } }).some(r => r.id === 'earnings'), false);
  assert.equal(links({ keys: ['report.view'], features: { ...features, reports: false } }).some(r => ['setup-review', 'earnings'].includes(r.id)), false);
});

test('non-tuition builds retain granted manual creation without granting other tasks', () => {
  const f = { ...features, tuitionBilling: false, teachers: false, reports: false, expenses: false };
  assert.deepEqual(Array.from(links({ features: f, keys: ['invoice.create'] }), r => r.href), ['/invoices/new']);
  assert.equal(links({ features: f }).length, 0);
  assert.equal(links({ features: f, role: 'TEACHER', keys: ['invoice.create'] }).length, 0);
});

test('month ranges respect leap years and December without spilling into the next month', () => {
  for (const [month, end] of [['2024-02', '29'], ['2026-02', '28'], ['2026-12', '31'], ['2026-04', '30']]) {
    const range = nav.todayMonthRange(month);
    assert.deepEqual(plain(range), { from: `${month}-01`, to: `${month}-${end}` });
    const parsed = dates.parseDateRange(range.from, range.to);
    assert.equal(parsed.gte.getDate(), 1); assert.equal(parsed.gte.getHours(), 0);
    assert.equal(parsed.lte.getDate(), Number(end)); assert.equal(parsed.lte.getHours(), 23);
    assert.equal(parsed.lte.getMilliseconds(), 999);
  }
  for (const month of ['2026-00', '2026-13', '2026-2', 'invalid']) {
    assert.throws(() => nav.todayMonthRange(month)); assert.throws(() => links({ month }));
  }
});

test('due labels change at Malaysia midnight, including leap/year boundaries', () => {
  assert.equal(nav.todayDueLabel(new Date('2026-11-03T15:59:59Z'), '2026-11-04').text, '1d overdue');
  assert.equal(nav.todayDueLabel(new Date('2026-11-03T16:00:00Z'), '2026-11-04').text, 'Due today');
  assert.equal(nav.todayDueLabel(new Date('2026-11-04T16:00:00Z'), '2026-11-04').text, 'Due in 1d');
  assert.equal(nav.todayDueLabel(new Date('2024-02-28T16:00:00Z'), '2024-03-01').text, '1d overdue');
  assert.equal(nav.todayDueLabel(new Date('2026-12-31T16:00:00Z'), '2026-12-31').text, 'Due in 1d');
});

function pageFixture({ role = 'OWNER', keys = [], flags = features, profile = { id: 'own', name: 'Own teacher' }, populated = false } = {}) {
  const calls = [];
  const denied = name => async () => { throw Error(`Unexpected centre read: ${name}`); };
  const db = role === 'TEACHER' ? {
    teacher: { findUnique: async input => { calls.push({ profile: input }); return profile; } },
    student: { count: denied('students') }, studentStatusEvent: { count: denied('status events') }, invoice: { findMany: denied('invoices') }, expense: { aggregate: denied('expenses') }, outreach: { findMany: denied('outreach') },
  } : {
    student: { count: async input => { calls.push({ students: input }); return populated ? 3 : 0; } },
    studentStatusEvent: { count: async input => { calls.push({ statusEvents: input }); return populated ? 1 : 0; } },
    invoice: { findMany: async input => {
      calls.push({ invoice: input });
      if (!populated) return [];
      if (input.where?.issueDate) return [{ items: [{ amount: 200 }] }];
      if (input.take === 6) return [{ id: 'recent', number: 9, status: 'DRAFT', issueDate: new Date('2026-11-03'), student: { name: 'Student' }, items: [{ amount: 120 }] }];
      const debt = { status: 'SENT', items: [{ amount: 100 }], allocations: [{ amount: 25 }] };
      return input.take === 5 ? [{ ...debt, id: 'due', number: 8, dueDate: new Date('2026-11-03T16:00:00Z'), student: { name: 'Student' } }] : [debt];
    } },
    expense: { aggregate: async input => { calls.push({ expense: input }); return { _sum: { amount: populated ? 12.34 : null }, _count: populated ? 1 : 0 }; } },
    outreach: { findMany: async input => { calls.push({ outreach: input }); return populated ? [{ status: 'APPOINTMENT_DONE' }, { status: 'CONVERTED' }, { status: 'OTHER' }] : []; } },
  };
  const stub = () => null;
  const page = compile('../src/app/(app)/page.tsx', {
    react: React, 'react/jsx-runtime': jsxRuntime, 'next/navigation': { redirect: url => { throw Error(`REDIRECT:${url}`); } }, 'next/link': { default: ({ href, children, ...props }) => React.createElement('a', { href, ...props }, children) },
    '@/lib/db': { prisma: db }, '@/lib/auth': { requireUser: async () => ({ id: 'actor', role }), getPermissionsForUser: async () => keys },
    '@/lib/org': { getOrgSettingsWithoutLogo: role === 'TEACHER' ? denied('org') : async () => ({ attentionDays: 7 }) },
    '@/lib/format': formats, '@/lib/date-range': dates, '@/config/features': { FEATURES: flags },
    '@/components/PageHeader': { PageHeader: ({ title }) => React.createElement('h1', null, title) }, './OutreachStatsFilter': { OutreachStatsFilter: stub },
    '@/lib/teacher-calculation': { ...calculation, currentMonth: () => '2026-11', currentDate: () => '2026-11-04' }, '@/lib/today-navigation': nav, '@/lib/remarks': { unreadRemarks: async () => ({ total: 0, students: 0, latest: [] }) }, '@/components/students/NewRemarksCard': { NewRemarksCard: () => null },
  }).default;
  return { calls, render: async (search = {}) => renderToStaticMarkup(await page({ searchParams: Promise.resolve(search) })) };
}

// The centre overview remains only for builds without the student/teacher workspaces.
const centreOnly = { ...features, students: false, teachers: false };

test('staff open the Students "To settle" page instead of the centre overview, before any centre query', async () => {
  const f = pageFixture({ role: 'STAFF', keys: ['report.view'] });
  await assert.rejects(f.render(), /REDIRECT:\/students\/to-settle/);
  assert.equal(f.calls.length, 0);
  const teachersOnly = pageFixture({ role: 'OWNER', flags: { ...features, students: false } });
  await assert.rejects(teachersOnly.render(), /REDIRECT:\/teachers\/to-settle/);
});

test('actual Today Teacher branch returns before every centre/org query even with centre grant strings', async () => {
  const f = pageFixture({ role: 'TEACHER', keys: ['report.view', 'teacher.view', 'outreach.view', 'invoice.monthly.create'] });
  const html = await f.render();
  assert.match(html, /My teaching this month/); assert.match(html, /My earnings at a glance/); assert.match(html, /month=2026-11/);
  assert.doesNotMatch(html, /Issued fees|Outstanding fees|Recorded expenses|Active students|Outreach|Review tuition setup/);
  assert.deepEqual(plain(f.calls), [{ profile: { where: { userId: 'actor' }, select: { id: true, name: true, teacherCode: true } } }]);
});

test('unlinked/disabled Teacher workspace stays safe and gives an honest recovery', async () => {
  const unlinked = pageFixture({ role: 'TEACHER', profile: null });
  assert.match(await unlinked.render(), /finish linking your teacher profile/);
  const disabled = pageFixture({ role: 'TEACHER', flags: { ...features, teachers: false } });
  assert.doesNotMatch(await disabled.render(), /My teaching|My earnings/); assert.equal(disabled.calls.length, 0);
});

test('actual centre reader scopes both issue/expense dates to linked month, debt independently and minimal document DTOs', async () => {
  const f = pageFixture({ populated: true, flags: centreOnly });
  const html = await f.render({ ofrom: '2026-10-01', oto: '2026-10-31' });
  const issued = f.calls.find(c => c.invoice?.where?.issueDate).invoice;
  assert.deepEqual(Array.from(issued.where.status.in), ['SENT', 'PAID']);
  assert.equal(issued.where.issueDate.gte.getDate(), 1); assert.equal(issued.where.issueDate.lte.getDate(), 30);
  assert.equal(issued.where.issueDate.lte.getMonth(), 10);
  const expense = f.calls.find(c => c.expense).expense;
  assert.equal(+expense.where.date.gte, +issued.where.issueDate.gte); assert.equal(+expense.where.date.lte, +issued.where.issueDate.lte);
  const debt = f.calls.find(c => c.invoice?.where?.status === 'SENT' && !c.invoice.take).invoice;
  assert.equal(debt.where.issueDate, undefined);
  for (const size of [5, 6]) assert.deepEqual(plain(f.calls.find(c => c.invoice?.take === size).invoice.select.student), { select: { name: true } });
  assert.match(html, /200/); assert.match(html, /75/); assert.match(html, /12.34/);
  assert.match(html, /href="\/invoices\/due"/); assert.match(html, /Due today/); assert.match(html, /Draft/);
  assert.match(html, /Outreach · selected range/); assert.doesNotMatch(html, /Billed less|profit|Sparkline/);
  assert.equal(f.calls.find(c => c.outreach).outreach.where.date.gte.getMonth(), 9);
});

test('empty and disabled centre modules neither fabricate readiness nor query disabled data', async () => {
  const empty = pageFixture({ flags: centreOnly });
  const html = await empty.render();
  assert.match(html, /No sent invoices have a due date in this window/); assert.match(html, /No invoices have been created yet/);
  assert.doesNotMatch(html, /on track|ready to bill|all clear/i);
  const disabled = pageFixture({ role: 'STAFF', flags: Object.fromEntries(Object.keys(features).map(key => [key, false])) });
  assert.match(await disabled.render(), /No task shortcuts are available/); assert.equal(disabled.calls.length, 0);
  const restricted = pageFixture({ role: 'STAFF', keys: [], flags: centreOnly });
  await restricted.render(); assert.equal(restricted.calls.some(c => c.outreach), false);
});
