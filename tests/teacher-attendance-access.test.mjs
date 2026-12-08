import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const nodeRequire = createRequire(import.meta.url);
const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

function loadAccess(teacher, cookieValue) {
  const mod = { exports: {} };
  const code = ts.transpileModule(read('src/lib/teacher-attendance-access.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const deps = {
    'next/headers': { cookies: async () => ({ get: () => (cookieValue ? { value: cookieValue } : undefined), set() {}, delete() {} }) },
    'node:crypto': { __esModule: true, default: nodeRequire('node:crypto') },
    './db': { prisma: { teacher: { findUnique: async ({ where }) => (teacher && where.id === teacher.id ? teacher : null) } } },
    './teacher-calculation': { currentMonth: () => '2026-11' },
    './teacher-code': { ATTEND_PREFIX: 'teacher-attendance:' },
  };
  runInNewContext(code, { module: mod, exports: mod.exports, Buffer, Date, Number, process: { env: { SESSION_SECRET: 'test-secret', NODE_ENV: 'test' } },
    require: key => { assert.ok(key in deps, `Unexpected dependency: ${key}`); return deps[key]; } });
  return mod.exports;
}

const teacher = { id: 'teach1', name: 'Mr Wong', teacherCode: 'T003', phoneKey: '0123456789', userId: null, user: null };

test('attendance-only token: valid for 12 hours, bound to the teacher and their mobile number', () => {
  const access = loadAccess(teacher);
  const now = Date.UTC(2026, 10, 15, 2);
  const token = access.makeAttendToken('teach1', '0123456789', now);
  const parsed = access.readAttendToken(token, now + 11 * 3_600_000);
  assert.equal(parsed.teacherId, 'teach1');
  assert.equal(access.attendTokenMatches(parsed, '0123456789'), true);
  assert.equal(access.attendTokenMatches(parsed, '0199999999'), false, 'a changed mobile number ends the page');
  assert.equal(access.readAttendToken(token, now + 13 * 3_600_000), null, 'expired');
  const [id, expires, signature] = token.split('.');
  const forged = access.readAttendToken(`other.${expires}.${signature}`, now);
  assert.equal(access.attendTokenMatches(forged, '0123456789'), false, 'another teacher id does not verify');
  const extended = access.readAttendToken(`${id}.${Number(expires) + 1}.${signature}`, now);
  assert.equal(access.attendTokenMatches(extended, '0123456789'), false, 'a longer expiry does not verify');
  for (const bad of ['', 'a.b', `${id}.${expires}.zz`, `${id}.notanumber.${signature}`]) assert.equal(access.readAttendToken(bad, now), null, bad);
});

test('attendance-only cookie resolves to the teacher, and stops when the number is removed or sign-in is blocked', async () => {
  const token = loadAccess(teacher).makeAttendToken('teach1', '0123456789');
  assert.equal((await loadAccess(teacher, token).attendanceOnlyTeacher()).id, 'teach1');
  assert.equal(await loadAccess(teacher, undefined).attendanceOnlyTeacher(), null);
  assert.equal(await loadAccess({ ...teacher, phoneKey: null }, token).attendanceOnlyTeacher(), null);
  assert.equal(await loadAccess({ ...teacher, phoneKey: '0111111111' }, token).attendanceOnlyTeacher(), null);
  assert.equal(await loadAccess({ ...teacher, userId: 'u1', user: { active: false } }, token).attendanceOnlyTeacher(), null);
  assert.equal(await loadAccess(null, token).attendanceOnlyTeacher(), null);
});

function sourceFiles(dir) {
  return readdirSync(new URL(`../${dir}`, import.meta.url)).flatMap(name => {
    const path = `${dir}/${name}`;
    if (name === 'generated') return [];
    return statSync(new URL(`../${path}`, import.meta.url)).isDirectory() ? sourceFiles(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

test('only the attendance actor and the /teacher pages ever accept the attendance-only sign-in', () => {
  const users = sourceFiles('src').filter(file => /attendanceOnlyTeacher|ATTEND_COOKIE|bh_attend/.test(read(file))).sort();
  assert.deepEqual(users, [
    'src/app/teacher/class/[id]/page.tsx',
    'src/app/teacher/page.tsx',
    'src/lib/attendance-server.ts',
    'src/lib/teacher-attendance-access.ts',
  ]);
  // The normal session reader must not know about it, so no page that needs a sign-in can be opened with it.
  assert.doesNotMatch(read('src/lib/auth.ts'), /attend/i);
  // The attendance actor is used by the attendance actions and class pages only.
  const actorUsers = sourceFiles('src').filter(file => /attendanceActor\(/.test(read(file)) && !file.endsWith('attendance-server.ts')).sort();
  assert.deepEqual(actorUsers, ['src/app/(app)/attendance/[id]/page.tsx', 'src/app/actions/attendance.ts']);
  // The staff class page sends an attendance-only teacher back to their own pages.
  assert.match(read('src/app/(app)/attendance/[id]/page.tsx'), /if \(actor\.limited\) redirect\(`\/teacher\/class\/\$\{id\}`\)/);
});

test('the sign-in checks Teacher ID and mobile together, counts failures and gives one answer for any mismatch', () => {
  const action = read('src/app/actions/teacher-attendance.ts');
  assert.match(action, /teacherCode: \{ equals: code, mode: "insensitive" \}, phoneKey: key/);
  assert.match(action, /byIp >= ATTEND_MAX_PER_IP \|\| byTeacher >= ATTEND_MAX_PER_TEACHER/);
  assert.equal(action.match(/NOT_FOUND/g).length, 2, 'one message, used once');
  assert.match(action, /teacher\?\.user\?\.active !== false/);
});

test('forms on the /teacher pages act as that teacher even when staff is signed in on the same browser', () => {
  const server = read('src/lib/attendance-server.ts');
  assert.match(server, /const full = fromTeacherPage \? null : await getCurrentUser\(\);/);
  const actions = read('src/app/actions/attendance.ts');
  assert.equal(actions.match(/form\.get\("via"\) === "teacher"/g).length, 3, 'create, save and cancel all pass it on');
  // The one-page register on /teacher sends "via" through the attendance sheet; the staff page does not.
  assert.match(read('src/components/attendance/ClassRegister.tsx'), /fromTeacherPage=\{viaTeacher\}/);
  assert.match(read('src/app/teacher/page.tsx'), /<RegisterSheet [^>]*manager=\{false\} viaTeacher /);
  assert.doesNotMatch(read('src/app/(app)/attendance/page.tsx'), /viaTeacher/);
  const page = read('src/app/teacher/class/[id]/page.tsx');
  assert.match(page, /fromTeacherPage \/>/);
  assert.match(page, /name="via" value="teacher"/);
  // The staff class page never passes it, so a staff sign-in keeps its own rights there.
  assert.match(read('src/app/(app)/attendance/[id]/page.tsx'), /attendanceActor\(\)/);
});

test('attendance-only page closes once the teaching period has ended', async () => {
  const access = loadAccess(teacher);
  assert.equal(access.teachingEnded(null, '2026-11'), false, 'no end month: still teaching');
  assert.equal(access.teachingEnded('2026-12', '2026-11'), false, 'ends next month: still teaching this month');
  assert.equal(access.teachingEnded('2026-11', '2026-11'), true, 'the first inactive month has arrived');
  assert.equal(access.teachingEnded('2026-06', '2026-11'), true);
  const token = access.makeAttendToken('teach1', '0123456789');
  assert.equal((await loadAccess({ ...teacher, endMonth: null }, token).attendanceOnlyTeacher())?.id, 'teach1');
  assert.equal(await loadAccess({ ...teacher, endMonth: '2026-11' }, token).attendanceOnlyTeacher(), null, 'an open page closes too');
  const action = read('src/app/actions/teacher-attendance.ts');
  assert.match(action, /teachingEnded\(teacher\?\.endMonth\)/);
  assert.match(action, /teaching period at the centre has ended/);
});
