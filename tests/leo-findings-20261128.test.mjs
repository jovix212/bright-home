// Leo's demo findings (28 Nov 2026): the eight items that were system defects.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
function load(file) {
  const mod = { exports: {} };
  const code = ts.transpileModule(read(`src/lib/${file}.ts`), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports });
  return mod.exports;
}

test('dark mode: the chosen "More" payment method keeps one arrow, and option lists are readable', () => {
  const css = read('src/app/globals.css');
  // The background shorthand reset background-repeat, so the dark-mode arrow image tiled across the button.
  assert.match(css, /\.ops-method \.ops-method-more\[data-on\] \{[^}]*background-color: var\(--brand-soft\)/);
  assert.doesNotMatch(css, /\.ops-method \.ops-method-more\[data-on\] \{[^}]*background: /);
  assert.match(css, /select option, select optgroup \{ background-color: var\(--surface\); color: var\(--foreground\); \}/);
});

test('scrolling over a focused number field does not change it', () => {
  const guard = read('src/components/NumberWheelGuard.tsx');
  assert.match(guard, /addEventListener\("wheel"/);
  assert.match(guard, /t\.type==="number"&&document\.activeElement===t\)t\.blur\(\)/);
  assert.match(read('src/app/layout.tsx'), /<ThemeScript \/>\s*<NumberWheelGuard \/>/);
});

test('subject names must be unique, and a subject and form can have only one active fee', () => {
  const actions = read('src/app/actions/fee-plans.ts');
  const create = actions.slice(actions.indexOf('export async function createSubject'), actions.indexOf('export async function updateSubject'));
  assert.match(create, /const clash = await subjectNameClash\(parsed\.data\.name\);/);
  const update = actions.slice(actions.indexOf('export async function updateSubject'), actions.indexOf('export async function createFeePlan'));
  assert.match(update, /clash = await subjectNameClash\(name, id, tx\);/);
  const plan = actions.slice(actions.indexOf('export async function createFeePlan'), actions.indexOf('export async function addFeeRate'));
  assert.match(plan, /level: parsed\.data\.level, mode: parsed\.data\.mode, active: true/);
  const restore = actions.slice(actions.indexOf('export async function setCatalogueActive'), actions.indexOf('export async function saveFeeMatrix'));
  assert.match(restore, /Another subject is already named/);
  assert.match(restore, /already has an active fee for that form/);
});

test('same-named subjects show their code wherever staff choose them', () => {
  const names = load('subject-names');
  const shared = names.sharedSubjectNames([{ id: 'a', name: 'Mathematics' }, { id: 'b', name: ' mathematics ' }, { id: 'c', name: 'Science' }, { id: 'a', name: 'Mathematics' }]);
  assert.deepEqual([...shared].sort(), ['a', 'b']);
  assert.equal(names.subjectLabel({ id: 'b', name: 'Mathematics', code: 'F2-MM' }, shared), 'Mathematics (F2-MM)');
  assert.equal(names.subjectLabel({ id: 'c', name: 'Science', code: 'SC' }, shared), 'Science');
  assert.match(read('src/app/(app)/teachers/assignments/page.tsx'), /subject: subjectLabel\(e\.feePlan\.subject, shared\)/);
  assert.match(read('src/app/(app)/students/new/page.tsx'), /subject: subjectLabel\(e\.feePlan\.subject, sharedNames\)/);
  assert.match(read('src/app/(app)/teachers/page.tsx'), /sharedNames\.has\(tag\.subjectId\) && ` \(\$\{tag\.subject\.code\}\)`/);
  const picker = read('src/components/StudentSubjectPicker.tsx');
  assert.match(picker, /subjectLabel\(\{ id: p\.subjectId, name: p\.subject\.name, code: p\.subject\.code \}, shared\)/);
  assert.match(picker, /twoFees\.has\(p\.id\)/);
});

test('a recurring expense offers a copy for this month instead of implying it records itself', () => {
  const detail = read('src/app/(app)/expenses/[id]/ExpenseDetailClient.tsx');
  assert.match(detail, /canCreate && !expense\.isOneTime && \(/);
  assert.match(detail, /href=\{`\/expenses\/new\?from=\$\{encodeURIComponent\(expense\.id\)\}`\}/);
  const page = read('src/app/(app)/expenses/new/page.tsx');
  assert.match(page, /const source = sp\.from \? await prisma\.expense\.findUnique/);
  // The copy keeps the bill's details but never its date or receipt.
  assert.match(page, /const copy = source \? \{ category: source\.category, vendor: source\.vendor, description: source\.description, amount: source\.amount, paymentMethod: source\.paymentMethod, isOneTime: false \}/);
});

test('Standard / form is picked from the fee levels, and typed values map to them', () => {
  const { normalizeSchoolLevel, SCHOOL_LEVELS } = load('school-level');
  assert.equal(SCHOOL_LEVELS.length, 11);
  for (const [input, want] of [['Tingkatan 1', 'Form 1'], ['tingkatan  3', 'Form 3'], ['T2', 'Form 2'], ['F5', 'Form 5'], ['form4', 'Form 4'], ['Darjah 3', 'Standard 3'], ['std6', 'Standard 6'], ['Standard 1', 'Standard 1'], ['Year 2', 'Standard 2']])
    assert.equal(normalizeSchoolLevel(input), want, input);
  assert.equal(normalizeSchoolLevel('  '), null);
  assert.equal(normalizeSchoolLevel('Tingkatan 6'), 'Tingkatan 6'); // no Form 6 fee level: left as typed
  assert.equal(normalizeSchoolLevel('Pre-school'), 'Pre-school');
  assert.match(read('src/app/actions/students.ts'), /schoolLevel: optional\.transform\(normalizeSchoolLevel\)/);
  assert.match(read('src/lib/student-import.ts'), /schoolLevel: normalizeSchoolLevel\(cell\(get\(r, "Standard \/ form"\)\)\)/);
  assert.match(read('src/app/actions/registration.ts'), /schoolLevel: normalizeSchoolLevel\(request\.schoolLevel\)/);
  assert.match(read('src/app/(app)/students/StudentForm.tsx'), /<Select label="Standard \/ form" name="schoolLevel"/);
  assert.match(read('src/app/register/RegisterForm.tsx'), /<select className="ops-field" \{\.\.\.bind\("schoolLevel"\)\}>/);
});

test('report pay status says "not yet approved" instead of a "Preview" that looked clickable', () => {
  const reports = read('src/lib/tuition-reports.ts');
  assert.doesNotMatch(reports, /"Preview/);
  assert.match(reports, /"Pay basis", "Pay status"\]/);
  assert.doesNotMatch(read('src/components/operations/TeacherEarningsOverview.tsx'), /: "Preview",/);
});

// Groups B and C: screens that worked but did not explain themselves, and items built differently from the requirements.
test('student subjects: one Delete or Stop button per row, always with a confirm question', () => {
  const panel = read('src/components/EnrollmentPanel.tsx');
  assert.match(panel, /ConfirmSubmit message=\{`Delete \$\{e\.feePlan\.subject\.name\}/);
  assert.match(panel, /<form action=\{stopEnrollment\}>/);
  assert.match(panel, /ConfirmSubmit message=\{`Stop \$\{e\.feePlan\.subject\.name\}/);
  const actions = read('src/app/actions/enrolments.ts');
  const stop = actions.slice(actions.indexOf('export async function stopEnrollment'), actions.indexOf('export async function assignStudentSubjects'));
  // Stopping reuses the saved-dates rules, so overlap and invoice checks still apply.
  assert.match(stop, /const result = await saveEnrollment\(\{ status: "idle" \}, data\);/);
  assert.match(stop, /data\.set\("endMonth", next\.toISOString\(\)\.slice\(0, 7\)\);/);
});

test('subject fees: delete with a confirm question; a used subject is hidden, never hard-deleted', () => {
  const actions = read('src/app/actions/fee-plans.ts');
  const del = actions.slice(actions.indexOf('export async function deleteSubject'), actions.indexOf('export async function saveFeeMatrix'));
  assert.match(del, /const used = subject\._count\.enrollments \+ await tx\.classSession\.count/);
  assert.match(del, /if \(used\) \{\s*await tx\.subject\.update\(\{ where: \{ id \}, data: \{ active: false \} \}\);/);
  assert.ok(del.indexOf('tx.subject.delete') > del.indexOf('if (used)'));
  const matrix = read('src/app/(app)/settings/subject-fees/FeeMatrix.tsx');
  assert.match(matrix, /<form action=\{deleteSubject\}>.*<ConfirmSubmit/);
  // The reason box is always there, not only after a cell is edited.
  assert.doesNotMatch(matrix, /changes\.length > 0 && <input value=\{reason\}/);
  assert.doesNotMatch(matrix, /Archive tag|Multiple tags/);
  assert.match(read('src/app/(app)/settings/subject-fees/page.tsx'), /ops-scroll max-h-72 overflow-y-auto/);
});

test('payments: Cash, Bank transfer, QR (DuitNow / TNG) or Other, and Other must say how', () => {
  const picker = read('src/components/form/PaymentMethodPicker.tsx');
  assert.match(picker, /PAYMENT_METHODS = \["Cash", "Bank transfer", "QR \(DuitNow \/ TNG\)", "Other"\] as const;/);
  assert.match(picker, /value=\{other \? \(detail\.trim\(\) \? `Other – \$\{detail\.trim\(\)\}` : ""\) : method\}/);
  assert.match(picker, /\{other && <input className="ops-field mt-2" required/);
  for (const form of ['src/components/counter/CounterPayment.tsx', 'src/components/operations/StudentPaymentForm.tsx']) {
    assert.match(read(form), /<PaymentMethodPicker /, form);
    assert.doesNotMatch(read(form), /MORE_METHODS|Online banking/, form);
  }
});

test("parents' receipts and invoices do not show how the money was paid", () => {
  assert.doesNotMatch(read('src/components/operations/PaymentReceiptDocument.tsx'), /Paid by/);
  assert.doesNotMatch(read('src/lib/templates/brighthome-classic.tsx'), /p\.paidBy/);
  assert.doesNotMatch(read('src/app/p/[token]/page.tsx'), /paidByLabel/);
  assert.doesNotMatch(read('src/components/counter/CounterPayment.tsx'), /\(\$\{r\.method\}\) on/);
});

test('attendance: pick a class, mark on the same page, save once; no start time', () => {
  const actions = read('src/app/actions/attendance.ts');
  const record = actions.slice(actions.indexOf('export async function recordClassAttendance'), actions.indexOf('export async function setSessionCancelled'));
  // Nothing is created when no one is marked; an existing class for that day is reused.
  assert.ok(record.indexOf('Mark at least one student.') < record.indexOf('createClassSession(prev, form)'));
  const register = read('src/components/attendance/ClassRegister.tsx');
  assert.match(register, /prisma\.classSession\.findFirst\(\{ where: \{ teacherId, feePlanId, date \}/);
  assert.match(register, /hidden=\{\{ teacherId, feePlanId, date, startTime: "" \}\}/);
  assert.doesNotMatch(register, /type="time"/);
  for (const page of ['src/app/(app)/attendance/page.tsx', 'src/app/teacher/page.tsx']) assert.match(read(page), /<RegisterPicker /, page);
  const sheet = read('src/components/attendance/AttendanceSheet.tsx');
  assert.match(sheet, /\(\["PRESENT", "ABSENT"\] as const\)\.map/);
  assert.match(sheet, /<option value="LATE">/);
  assert.match(sheet, /if \(doneHref\) router\.push\(doneHref\)/);
});

test('teacher page assigns students in place; expense categories are edit, save, delete', () => {
  const page = read('src/app/(app)/teachers/[id]/page.tsx');
  assert.match(page, /<TeachingAssignmentForm key=\{`\$\{id\}:\$\{month\}:assign`\}[^>]*defaultTeacherId=\{teacher\.id\}/);
  assert.match(page, /where: \{ subjectId: \{ in: tagIds \}/);
  const categories = read('src/app/(app)/settings/expense-categories/page.tsx');
  assert.doesNotMatch(categories, /Switch off|<th>Status<\/th>/);
});
