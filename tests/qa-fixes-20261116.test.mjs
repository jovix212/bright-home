import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
function load(file, dependencies = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(read(`src/lib/${file}.ts`), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, console: { error() {} }, Date, Intl, JSON, AbortSignal, Set,
    require: key => { assert.ok(key in dependencies, `Unexpected dependency: ${key}`); return dependencies[key]; } });
  return mod.exports;
}

test('sign-in activity names attendance-page tries in plain words and searches in any case', () => {
  const code = load('teacher-code');
  assert.equal(code.signInName('teacher-attendance:T003'), 'Attendance page · Teacher ID T003');
  assert.equal(code.signInName('teacher-attendance:invalid'), 'Attendance page · Teacher ID not recognised');
  assert.equal(code.signInName('t007@teacher-id.invalid'), 'Teacher ID T007');
  assert.equal(code.signInName('leo@example.com'), 'leo@example.com');
  const page = read('src/app/(app)/activity/page.tsx');
  assert.match(page, /email: \{ contains: q, mode: "insensitive" as const \}/, 'T003 and t003 both find the rows');
  assert.doesNotMatch(page, /<th>Email<\/th>/, 'the column also holds Teacher IDs');
  assert.match(page, /Filter by email or Teacher ID/);
});

test('Telegram: a post for the General topic names no topic, and a closed topic is explained', async () => {
  const telegram = load('telegram');
  assert.deepEqual({ ...telegram.threadField(1) }, {}, 'General (topic 1) goes to the group itself');
  assert.deepEqual({ ...telegram.threadField(null) }, {});
  assert.deepEqual({ ...telegram.threadField(5) }, { message_thread_id: 5 });
  const calls = [];
  const fetcher = async (url, init) => { calls.push(JSON.parse(init.body)); return { status: 200, json: async () => ({ ok: true, result: { message_id: 9 } }) }; };
  await telegram.sendTelegram({ token: '1:x', channel: '-1001234567890', topicId: 1, text: 'Hello', fetcher });
  await telegram.sendTelegram({ token: '1:x', channel: '-1001234567890', topicId: 7, text: 'Hello', fetcher });
  assert.equal('message_thread_id' in calls[0], false);
  assert.equal(calls[1].message_thread_id, 7);
  assert.match(telegram.explainTelegramError(400, 'Bad Request: TOPIC_CLOSED'), /topic is closed/);
  assert.match(telegram.explainTelegramError(400, 'Bad Request: message thread not found'), /cannot find that topic/);
});

test('teacher mobile changes are named in the change history', () => {
  const action = read('src/app/actions/teachers.ts');
  assert.match(action, /mobile number added/);
  assert.match(action, /mobile number removed/);
  assert.match(action, /mobile number changed/);
  assert.match(action, /field: "phone", label: "Mobile number"/);
});

test('registration duplicate check fetches the strongest matches without a cut-off', async () => {
  const queries = [];
  const all = [
    { id: 'a', name: 'Lim Ah Kau', chineseName: null, birthYear: 2012, phoneKey: '0111', studentCode: 'S0201' },
    ...Array.from({ length: 450 }, (_, i) => ({ id: `x${i}`, name: `Lim Student ${i}`, chineseName: null, birthYear: 2000, phoneKey: `09${i}`, studentCode: `S9${i}` })),
  ];
  const lifecycle = load('student-lifecycle');
  const server = load('registration-server', {
    './student-lifecycle': lifecycle,
    './db': { prisma: { student: { findMany: async args => {
      queries.push(args);
      // The strong query asks for the same mobile, name or birth year; the loose one is capped.
      return args.where.OR ? all.filter(s => s.birthYear === 2012 || s.phoneKey === '0111') : all.filter(s => !args.where.id.notIn.includes(s.id)).slice(0, args.take);
    } } } },
  });
  const found = await server.possibleDuplicates({ name: 'lim ah kau', chineseName: null, birthYear: 2012, phoneKey: '0222' });
  assert.equal(found.length, 1);
  assert.equal(found[0].code, 'S0201', 'found even though more than 400 students share the first word');
  assert.equal(queries[0].take, 1000);
  assert.ok(queries[0].where.OR.some(c => c.birthYear === 2012), 'same birth year with a shared word is a strong signal');
  assert.equal(queries[1].take, 400);
});

test('student headcount does not preload a page for every figure', () => {
  const page = read('src/app/(app)/teachers/movement/page.tsx');
  const links = page.match(/<Link /g).length, off = page.match(/<Link prefetch=\{false\} /g).length;
  assert.equal(links, off, 'every link on the headcount page has prefetch switched off');
});

test('one-off invoices can be reached from Invoices & receipts and from a student record', () => {
  const list = read('src/app/(app)/invoices/page.tsx');
  assert.match(list, /\{canCreate && <Link href="\/invoices\/new" className="ops-button-secondary">\+ One-off invoice<\/Link>\}/, 'shown beside Unpaid fees, not instead of it');
  assert.match(list, /\{canOutstanding && <Link href="\/invoices\/outstanding"/);
  const record = read('src/app/(app)/students/[id]/page.tsx');
  assert.match(record, /canManual && <Link className="ops-link text-sm" href=\{`\/invoices\/new\?student=\$\{encodeURIComponent\(id\)\}`\}>\+ One-off invoice/);
  assert.match(record, /canMonthly && <Link className="ops-link text-sm" href=\{`\/invoices\/monthly\?student=\$\{id\}`\}>\+ Monthly invoice/);
  const page = read('src/app/(app)/invoices/new/page.tsx');
  assert.match(page, /initialSelected=\{students\.some\(\(s\) => s\.id === student\) \? \[student!\] : \[\]\}/, 'only an active student from the list is pre-chosen');
  assert.match(page, /requirePermission\("invoice\.create"\)/);
});
