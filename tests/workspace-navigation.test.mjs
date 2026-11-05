import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
const mod = { exports: {} };
const source = readFileSync(new URL('../src/lib/workspace-navigation.ts', import.meta.url), 'utf8');
const returns = { exports: {} };
const compile = text => ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
runInNewContext(compile(readFileSync(new URL('../src/lib/return-location.ts', import.meta.url), 'utf8')), { module: returns, exports: returns.exports, URL, URLSearchParams });
runInNewContext(compile(source), { module: mod, exports: mod.exports, URL, URLSearchParams, require: name => {
  assert.equal(name, './return-location'); return returns.exports;
} });
const { workspaceNavigation, workspaceForLocation, rememberWorkspaceLocation, readWorkspaceMemory, workspaceDestination, rememberReportsLocation, reportsDestination } = mod.exports;
const features = { students: true, invoicing: true, tuitionBilling: true, teachers: true, reports: true, expenses: true, outreach: true };
const owner = { userRole: 'OWNER', canIssueMonthlyInvoices: true, canViewTeachers: true, canManageTeachers: true, canViewReports: true, canViewOutreach: true };
const teacher = { ...owner, userRole: 'TEACHER', teacherId: 'own-profile', canManageTeachers: false, canViewReports: false };

test('operational deep links select their workspace; all report sections remain shared', () => {
  assert.equal(workspaceForLocation('/teachers/id', 'month=2026-09&tab=rules'), 'teachers');
  assert.equal(workspaceForLocation('/reports', 'kind=teachers'), null);
  assert.equal(workspaceForLocation('/reports', 'kind=billing'), null);
  assert.equal(workspaceForLocation('/invoices/monthly'), 'students');
  for (const path of ['/', '/expenses', '/admin/users', '/settings/org', '/teachers-old']) assert.equal(workspaceForLocation(path), null);
});
test('the two menus keep shared centre tools singular', () => {
  const nav = workspaceNavigation(owner, features);
  assert.equal(nav.students.some(item => item.href === '/teachers'), false);
  assert.equal(nav.teachers.some(item => item.href === '/students'), false);
  assert.equal(nav.shared.filter(item => item.href === '/expenses').length, 1);
  assert.equal(nav.shared.filter(item => item.href === '/reports').length, 1);
  assert.equal([...nav.students, ...nav.teachers].some(item => item.href.startsWith('/reports')), false);
  assert.equal(nav.teachers.some(item => item.href === '/teachers/assignments'), true);
});
test('staff who take payments open on the Counter, then "To settle", and each job is listed once', () => {
  const staff = { ...owner, canViewOutstanding: true, canRecordPayments: true };
  const nav = workspaceNavigation(staff, features);
  assert.deepEqual(Array.from(nav.students, item => item.label), ['Counter', 'To settle', 'Students', 'Monthly billing', 'Payments', 'Unpaid fees', 'Invoices & receipts']);
  // Without payment access there is no Counter.
  assert.equal(workspaceNavigation({ ...staff, canRecordPayments: false }, features).students[0].label, 'To settle');
  assert.deepEqual(Array.from(nav.teachers, item => item.label), ['To settle', 'Teachers & pay', 'Attendance', 'Student headcount', 'Teaching assignments']);
  assert.equal(nav.shared.some(item => item.href === '/'), false);
  // Documents keep their own menu entry with or without monthly billing.
  assert.equal(workspaceNavigation({ ...staff, canIssueMonthlyInvoices: false }, features).students.some(item => item.href === '/invoices'), true);
});
test('teacher sign-in exposes only own pay and existing student billing grants', () => {
  const nav = workspaceNavigation(teacher, features);
  assert.deepEqual(Array.from(nav.teachers, item => item.href), ['/teachers/own-profile', '/teachers/pay', '/teachers/movement', '/attendance']);
  assert.equal(nav.students.some(item => item.href === '/invoices/monthly'), true);
  const noBilling = workspaceNavigation({ ...teacher, canIssueMonthlyInvoices: false }, features);
  // Without billing access a teacher can't open student records, so no dead-end student links.
  assert.equal(noBilling.students.some(item => ['/invoices/monthly', '/students', '/invoices'].includes(item.href)), false);
  assert.equal(readWorkspaceMemory(null, { ...teacher, canIssueMonthlyInvoices: false }, features).workspace, 'teachers');
  assert.deepEqual(Array.from(nav.shared, item => item.href), ['/']);
  assert.equal(rememberReportsLocation('/reports?kind=teachers', { ...teacher, canViewReports: true }, features), null);
  assert.equal(rememberWorkspaceLocation('/teachers/other-profile', 'teachers', teacher, features), null);
});
test('view-only and disabled modules do not acquire new management links', () => {
  assert.equal(workspaceNavigation({ ...owner, canManageTeachers: false }, features).teachers.some(item => item.href === '/teachers/assignments'), false);
  assert.equal(workspaceNavigation(owner, { ...features, teachers: false }).teachers.length, 0);
});
test('a staff report viewer has shared Reports without gaining a teacher workspace', () => {
  const reporting = { ...owner, userRole: 'STAFF', canViewTeachers: false, canManageTeachers: false };
  const menu = workspaceNavigation(reporting, features);
  assert.equal(menu.teachers.length, 0);
  assert.equal(menu.shared.filter(item => item.href === '/reports').length, 1);
  const memory = readWorkspaceMemory(null, reporting, features);
  assert.equal(workspaceDestination('teachers', memory, reporting, features, '2026-09'), null);
  assert.equal(reportsDestination(memory, reporting, features, '2026-09'), '/reports?month=2026-09');
  assert.equal(rememberWorkspaceLocation('/teachers/id', 'teachers', reporting, features), null);
});
test('each workspace restores its own page, period and scope', () => {
  const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', destinations: { students: '/invoices/monthly?month=2026-09', teachers: '/teachers/id?month=2026-10&tab=rules' } }), owner, features);
  assert.equal(workspaceDestination('students', memory, owner, features, '2026-11'), '/invoices/monthly?month=2026-09');
  assert.equal(workspaceDestination('teachers', memory, owner, features, '2026-11'), '/teachers/id?month=2026-10&tab=rules');
});
test('Monthly pay preserves a calendar year while teacher self-service rejects another selected profile', () => {
  const href = '/teachers/pay?view=year&year=2026&q=QA';
  assert.equal(rememberWorkspaceLocation(href, 'teachers', owner, features), '/teachers/pay?view=year&year=2026&q=QA');
  assert.equal(rememberWorkspaceLocation('/teachers/pay?view=year&year=2026&teacherId=other', 'teachers', teacher, features), null);
  assert.equal(rememberWorkspaceLocation('/teachers/pay/print?view=year&year=2026', 'teachers', owner, features), null);
  assert.equal(workspaceForLocation('/reports', 'section=earnings&view=year&year=2026'), null);
  const reporting = { ...owner, userRole: 'STAFF', canViewTeachers: false, canManageTeachers: false };
  assert.equal(rememberWorkspaceLocation('/teachers/pay', 'teachers', reporting, features), null);
});
test('canonical teacher tasks restore their local section without restoring own management views', () => {
  assert.equal(rememberWorkspaceLocation('/teachers/id?month=2026-10&tab=pay&section=collections', 'teachers', owner, features), '/teachers/id?month=2026-10&section=collections&tab=pay');
  assert.equal(rememberWorkspaceLocation('/teachers/id?month=2026-10&tab=setup&section=rules', 'teachers', owner, features), '/teachers/id?month=2026-10&section=rules&tab=setup');
  assert.equal(rememberWorkspaceLocation('/teachers/own-profile?month=2026-10&tab=pay&section=basis', 'teachers', teacher, features), '/teachers/own-profile?month=2026-10&section=basis&tab=pay');
  for (const tab of ['setup', 'details', 'access']) assert.equal(rememberWorkspaceLocation(`/teachers/own-profile?tab=${tab}`, 'teachers', teacher, features), null);
});
test('the first switch carries a valid month to a permitted starting page', () => {
  const empty = readWorkspaceMemory(null, owner, features);
  // Staff start on each workspace's "To settle" page, which picks its own period.
  assert.equal(workspaceDestination('teachers', empty, owner, features, '2026-09'), '/teachers/to-settle');
  assert.equal(workspaceDestination('students', empty, owner, features, 'invalid'), '/students/to-settle');
  const ownTeacher = readWorkspaceMemory(null, teacher, features);
  assert.equal(workspaceDestination('teachers', ownTeacher, teacher, features, '2026-09'), '/teachers/own-profile?month=2026-09');
});
test('restoration rechecks revoked permissions and feature flags', () => {
  const restricted = { ...owner, canIssueMonthlyInvoices: false, canManageTeachers: false, canViewReports: false };
  const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', destinations: { students: '/invoices/monthly?month=2026-09', teachers: '/teachers/assignments' } }), restricted, features);
  assert.equal(workspaceDestination('students', memory, restricted, features), '/students/to-settle');
  assert.equal(workspaceDestination('teachers', memory, restricted, features), '/teachers/to-settle');
  const disabled = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers' }), owner, { ...features, teachers: false });
  assert.equal(disabled.workspace, 'students');
  assert.equal(workspaceDestination('teachers', disabled, owner, { ...features, teachers: false }), null);
});
test('stored destinations reject external URLs, exports, creation forms and invalid report screens', () => {
  for (const href of ['//evil.test/teachers', 'https://evil.test/teachers', '/\\evil.test/teachers', '/teachers/new', '/teachers/id/edit', '/reports/print?kind=teachers', '/reports?kind=teacher', '/api/reports/export']) assert.equal(rememberWorkspaceLocation(href, 'teachers', owner, features), null, href);
  for (const href of ['/students/new', '/invoices/new', '/reports?kind=unknown']) assert.equal(rememberWorkspaceLocation(href, 'students', owner, features), null, href);
});
test('returning to a view drops transient setup actions and arbitrary query data', () => {
  assert.equal(rememberWorkspaceLocation('/teachers?month=2026-09&add=1&account=other&secret=value#add-teacher', 'teachers', owner, features), '/teachers?month=2026-09');
  assert.equal(rememberWorkspaceLocation('/reports?kind=enrolment&month=2026-09&subjectId=BM&level=Form+1', 'students', owner, features), null);
});

test('Reports restores its own filters without replacing either operational destination', () => {
  const report = '/reports?kind=enrolment&month=2026-09&window=12&subjectId=BM&level=Form+1&teacherId=one';
  const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', reports: report, destinations: { students: '/students?q=Alice&page=2', teachers: '/teachers/one?month=2026-10&tab=pay' } }), owner, features);
  assert.equal(memory.workspace, 'teachers');
  assert.equal(reportsDestination(memory, owner, features, '2026-11'), report);
  assert.equal(workspaceDestination('students', memory, owner, features), '/students?q=Alice&page=2');
  assert.equal(workspaceDestination('teachers', memory, owner, features), '/teachers/one?month=2026-10&tab=pay');
  for (const mode of ['students', 'teachers']) assert.equal(rememberWorkspaceLocation(report, mode, owner, features), null);
});

test('legacy Reports workspace slots are discarded while legacy route URLs remain valid shared destinations', () => {
  const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', destinations: { students: '/reports?kind=enrolment', teachers: '/reports?kind=teachers&month=2026-09' } }), owner, features);
  assert.equal(workspaceDestination('teachers', memory, owner, features), '/teachers/to-settle');
  assert.equal(workspaceDestination('students', memory, owner, features), '/students/to-settle');
  assert.equal(reportsDestination(memory, owner, features), '/reports');
  for (const kind of ['overview', 'enrolment', 'teachers', 'billing', 'finance']) {
    const href = `/reports?kind=${kind}&month=2026-09&window=12`;
    assert.equal(rememberReportsLocation(href, owner, features), href);
  }
});

test('report restoration rechecks revoked access and disabled features before returning a link', () => {
  const raw = JSON.stringify({ workspace: 'teachers', reports: '/reports?kind=teachers&month=2026-09' });
  const memory = readWorkspaceMemory(raw, owner, features);
  const revoked = { ...owner, canViewReports: false };
  for (const [access, flags] of [[revoked, features], [owner, { ...features, reports: false }], [teacher, features]]) {
    assert.equal(readWorkspaceMemory(raw, access, flags).reports, undefined);
    assert.equal(reportsDestination(memory, access, flags), null);
    assert.equal(workspaceNavigation(access, flags).shared.some(item => item.href === '/reports'), false);
  }
});

test('shared earnings memory remains separate from own pay and cannot revive a disabled teacher module', () => {
  const href = '/reports?section=earnings&view=year&year=2026&q=QA&teacherId=one&focusMonth=2026-10';
  assert.equal(rememberReportsLocation(href, owner, features), href);
  assert.equal(rememberReportsLocation(href, owner, { ...features, teachers: false }), null);
  const memory = readWorkspaceMemory(JSON.stringify({ reports: href }), owner, { ...features, teachers: false });
  assert.equal(reportsDestination(memory, owner, { ...features, teachers: false }), '/reports');
  assert.equal(rememberReportsLocation('/teachers/pay?view=year&year=2026', owner, features), null);
  assert.equal(rememberReportsLocation('/reports?kind=teacher&teacherId=own-profile', teacher, features), null);
  assert.equal(rememberWorkspaceLocation('/teachers/pay?view=year&year=2026', 'teachers', teacher, features), '/teachers/pay?view=year&year=2026');
});

test('shared report memory rejects unsafe, ambiguous, transient and incompatible filter URLs', () => {
  for (const href of [
    '//evil.test/reports', 'https://evil.test/reports', '/%72eports?kind=teachers', '/reports/../reports?kind=teachers',
    '/reports/print?kind=teachers', '/api/reports/export', '/reports?kind=teacher&teacherId=one', '/reports?kind=unknown',
    '/reports?kind=teachers&kind=finance', '/reports?month=2026-99', '/reports?window=24', '/reports?kind=teachers&token=private',
    '/reports?kind=finance&subjectId=BM', '/reports?kind=billing&teacherId=one', '/reports?level=Form+1',
    '/reports?section=earnings&view=year&year=2026&month=2026-10', '/reports?section=earnings&view=year&year=2026&focusMonth=2025-10',
    '/reports?section=earnings&view=month&month=2026-10&detailTeacherId=one', '/reports?section=earnings&view=payments',
    '/reports#credentials', '/reports?kind=teachers&q=unrecognized', '/reports?kind=teachers&level=%00',
  ]) assert.equal(rememberReportsLocation(href, owner, features), null, href);
});

test('malformed or missing report memory falls back without persisting arbitrary URLs', () => {
  for (const reports of [undefined, 12, {}, 'javascript:alert(1)', '/students', '/reports?token=private']) {
    const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', reports }), owner, features);
    assert.equal(memory.reports, undefined);
    assert.equal(reportsDestination(memory, owner, features, '2026-10'), '/reports?month=2026-10');
    assert.equal(reportsDestination(memory, owner, features, 'invalid'), '/reports');
  }
});
test('unavailable and malformed browser memory have a usable default', () => {
  for (const raw of [null, '', '{bad', 'null', '12', JSON.stringify({ workspace: 'fake', destinations: { teachers: 'javascript:alert(1)' } })]) {
    const memory = readWorkspaceMemory(raw, owner, features);
    assert.equal(memory.workspace, 'students');
    assert.equal(workspaceDestination('teachers', memory, owner, features), '/teachers/to-settle');
  }
});
