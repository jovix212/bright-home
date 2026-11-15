import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('names sort without regard to case: the name columns use a language-aware sort order', () => {
  const sql = read('prisma/migrations/20261116000000_name_sorting/migration.sql');
  for (const column of ['"Student" ALTER COLUMN "name"', '"Student" ALTER COLUMN "parentName"', '"Teacher" ALTER COLUMN "name"', '"Subject" ALTER COLUMN "name"', '"FeePlan" ALTER COLUMN "label"', '"User" ALTER COLUMN "name"'])
    assert.ok(sql.includes(`ALTER TABLE ${column} TYPE TEXT COLLATE "en-x-icu";`), column);
  // Only the sort order changes: nothing is dropped, updated or deleted.
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /\b(DROP|UPDATE|DELETE|TRUNCATE)\b/i);
});

test('assigning a teacher lists every teacher and says why one cannot be chosen', () => {
  const form = read('src/components/operations/TeachingAssignmentForm.tsx');
  assert.match(form, /const eligibleTeachers = teachers\.filter\(t => !t\.unavailable && !missingSubjects\(t\)\.length\);/);
  assert.match(form, /blockedTeachers\.map\(t => <option key=\{t\.id\} value=\{t\.id\} disabled>\{t\.name\} \(\{t\.unavailable \?\? `not set to teach \$\{missingSubjects\(t\)\.join\(", "\)\}`\}\)<\/option>\)/);
  // The submit button still accepts only a teacher who can take everything ticked.
  assert.match(form, /disabled=\{!selected\.length \|\| !eligibleTeachers\.some\(t => t\.id === teacherId\)\}/);
  for (const page of ['src/app/(app)/teachers/assignments/page.tsx', 'src/app/(app)/students/new/page.tsx'])
    assert.match(read(page), /first teaching month is \$\{t\.startMonth\}/, page);
});

test('a subject added by mistake can be removed, but never one that money, attendance or approved pay depends on', () => {
  const action = read('src/app/actions/enrolments.ts');
  const body = action.slice(action.indexOf('export async function removeEnrollment'));
  assert.match(body, /requirePermission\("student\.subject\.manage"\)/);
  assert.match(body, /if \(e\._count\.items\) throw new Error/);
  assert.match(body, /if \(e\._count\.attendance\) throw new Error/);
  assert.match(body, /tx\.teacherStatement\.findFirst\(\{ where: \{ teacherId: a\.teacherId, month: \{ gte: a\.startMonth \} \}/);
  assert.match(body, /e\.studentId !== studentId/);
  // The checks come before the delete, inside one transaction, and the removal is written to the change history.
  assert.ok(body.indexOf('e._count.items') < body.indexOf('tx.studentEnrollment.delete'));
  assert.ok(body.indexOf('tx.teacherStatement.findFirst') < body.indexOf('tx.studentEnrollment.delete'));
  assert.match(body, /action: "DELETE"/);
  // The return address can only be a student page.
  assert.match(body, /\/\^\\\/students\\\//);
  const panel = read('src/components/EnrollmentPanel.tsx');
  assert.match(panel, /e\._count\.items \|\| e\._count\.attendance/);
  assert.match(panel, /<form action=\{removeEnrollment\}>/);
});

test('monthly billing offers the ready-made extra charges from Settings', () => {
  const page = read('src/app/(app)/invoices/monthly/page.tsx');
  assert.match(page, /canMisc \? await prisma\.lineItemPreset\.findMany\(\{ where: \{ active: true \}/);
  assert.match(page, /presets=\{presets\.map\(p => \(\{ id: p\.id, description: p\.description, price: p\.defaultPrice \}\)\)\}/);
  const workspace = read('src/app/(app)/invoices/monthly/MonthlyBillingWorkspace.tsx');
  assert.match(workspace, /\{ description: p\.description, unitPrice: p\.price, quantity: 1 \}/);
  assert.match(workspace, /canMisc && presets\.length > 0/);
});

test('a search that finds nobody offers names that differ by one word', () => {
  const page = read('src/app/(app)/students/page.tsx');
  assert.match(page, /similar=\{similarNameWhere\(filters\.q\) \? \{ AND: \[similarNameWhere\(filters\.q\)!, scope\] \} : null\}/);
  const filters = read('src/lib/student-filters.ts');
  assert.match(filters, /if \(words\.length < 2\) return null;/);
  assert.match(filters, /words\.filter\(\(__, i\) => i !== skip\)\.map\(w => \(\{ name: \{ contains: w, mode: "insensitive" as const \} \}\)\)/);
});
