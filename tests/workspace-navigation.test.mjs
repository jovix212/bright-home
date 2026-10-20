import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
const mod = { exports: {} };
const source = readFileSync(new URL('../src/lib/workspace-navigation.ts', import.meta.url), 'utf8');
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: mod, exports: mod.exports, URL, URLSearchParams });
const { workspaceNavigation, workspaceForLocation, rememberWorkspaceLocation, readWorkspaceMemory, workspaceDestination } = mod.exports;
const features = { students: true, invoicing: true, tuitionBilling: true, teachers: true, reports: true, expenses: true, outreach: true };
const owner = { userRole: 'OWNER', canIssueMonthlyInvoices: true, canViewTeachers: true, canManageTeachers: true, canViewReports: true, canViewOutreach: true };
const teacher = { ...owner, userRole: 'TEACHER', teacherId: 'own-profile', canManageTeachers: false, canViewReports: false };

test('deep links and report query changes select the appropriate workspace; shared pages retain context', () => {
  assert.equal(workspaceForLocation('/teachers/id', 'month=2026-09&tab=rules'), 'teachers');
  assert.equal(workspaceForLocation('/reports', 'kind=teachers'), 'teachers');
  assert.equal(workspaceForLocation('/reports', 'kind=billing'), 'students');
  assert.equal(workspaceForLocation('/invoices/monthly'), 'students');
  for (const path of ['/', '/expenses', '/admin/users', '/settings/org', '/teachers-old']) assert.equal(workspaceForLocation(path), null);
});
test('the two menus keep shared centre tools singular', () => {
  const nav = workspaceNavigation(owner, features);
  assert.equal(nav.students.some(item => item.href === '/teachers'), false);
  assert.equal(nav.teachers.some(item => item.href === '/students'), false);
  assert.equal(nav.shared.filter(item => item.href === '/expenses').length, 1);
  assert.equal(nav.teachers.some(item => item.href === '/teachers/assignments'), true);
});
test('teacher sign-in exposes only own pay and existing student billing grants', () => {
  const nav = workspaceNavigation(teacher, features);
  assert.deepEqual(Array.from(nav.teachers, item => item.href), ['/teachers/own-profile']);
  assert.equal(nav.students.some(item => item.href === '/invoices/monthly'), true);
  assert.equal(workspaceNavigation({ ...teacher, canIssueMonthlyInvoices: false }, features).students.some(item => item.href === '/invoices/monthly'), false);
  assert.deepEqual(Array.from(nav.shared, item => item.href), ['/']);
  assert.equal(rememberWorkspaceLocation('/teachers/other-profile', 'teachers', teacher, features), null);
});
test('view-only and disabled modules do not acquire new management links', () => {
  assert.equal(workspaceNavigation({ ...owner, canManageTeachers: false }, features).teachers.some(item => item.href === '/teachers/assignments'), false);
  assert.equal(workspaceNavigation(owner, { ...features, teachers: false }).teachers.length, 0);
});
test('a staff report viewer can use teacher reports without gaining profile access', () => {
  const reporting = { ...owner, userRole: 'STAFF', canViewTeachers: false, canManageTeachers: false };
  const menu = workspaceNavigation(reporting, features);
  assert.deepEqual(Array.from(menu.teachers, item => item.href), ['/reports?kind=teachers']);
  const memory = readWorkspaceMemory(null, reporting, features);
  assert.equal(workspaceDestination('teachers', memory, reporting, features, '2026-09'), '/reports?kind=teachers&month=2026-09');
  assert.equal(rememberWorkspaceLocation('/teachers/id', 'teachers', reporting, features), null);
});
test('each workspace restores its own page, period and scope', () => {
  const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', destinations: { students: '/invoices/monthly?month=2026-09', teachers: '/teachers/id?month=2026-10&tab=rules' } }), owner, features);
  assert.equal(workspaceDestination('students', memory, owner, features, '2026-11'), '/invoices/monthly?month=2026-09');
  assert.equal(workspaceDestination('teachers', memory, owner, features, '2026-11'), '/teachers/id?month=2026-10&tab=rules');
});
test('the first switch carries a valid month to a permitted starting page', () => {
  const empty = readWorkspaceMemory(null, owner, features);
  assert.equal(workspaceDestination('teachers', empty, owner, features, '2026-09'), '/teachers?month=2026-09');
  assert.equal(workspaceDestination('students', empty, owner, features, 'invalid'), '/invoices/monthly');
});
test('restoration rechecks revoked permissions and feature flags', () => {
  const restricted = { ...owner, canIssueMonthlyInvoices: false, canManageTeachers: false, canViewReports: false };
  const memory = readWorkspaceMemory(JSON.stringify({ workspace: 'teachers', destinations: { students: '/invoices/monthly?month=2026-09', teachers: '/teachers/assignments' } }), restricted, features);
  assert.equal(workspaceDestination('students', memory, restricted, features), '/students');
  assert.equal(workspaceDestination('teachers', memory, restricted, features), '/teachers');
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
  assert.equal(rememberWorkspaceLocation('/reports?kind=enrolment&month=2026-09&subjectId=BM&level=Form+1', 'students', owner, features), '/reports?month=2026-09&kind=enrolment&subjectId=BM&level=Form+1');
});
test('unavailable and malformed browser memory have a usable default', () => {
  for (const raw of [null, '', '{bad', 'null', '12', JSON.stringify({ workspace: 'fake', destinations: { teachers: 'javascript:alert(1)' } })]) {
    const memory = readWorkspaceMemory(raw, owner, features);
    assert.equal(memory.workspace, 'students');
    assert.equal(workspaceDestination('teachers', memory, owner, features), '/teachers');
  }
});
