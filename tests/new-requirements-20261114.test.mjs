import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(file, deps = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, Intl, Date, AbortSignal, console, URLSearchParams, require: key => { assert.ok(key in deps, `Unexpected dependency: ${key}`); return deps[key]; } });
  return mod.exports;
}
const students = load('student-lifecycle');
const registration = load('registration', { './student-lifecycle': students, './school-level': load('school-level') });
const telegram = load('telegram');
const teacherCode = load('teacher-code');
const plain = value => JSON.parse(JSON.stringify(value));

const form = values => key => values[key] ?? '';
const good = { name: ' Tan Wei Jie ', birthYear: '2014', parentName: 'Tan Ah Kow', parentPhone: '012-345 6789' };

test('registration: a complete form is accepted and tidied', () => {
  const result = registration.parseRegistration(form({ ...good, secondPhone: '+60 16-222 3333', secondName: 'Lim Mei', secondRelation: 'Mother', marketingConsent: 'yes', subjects: 'Maths' }), 2026);
  assert.equal(result.ok, true);
  assert.equal(result.data.name, 'Tan Wei Jie');
  assert.equal(result.data.birthYear, 2014);
  assert.equal(result.data.phoneKey, '0123456789');
  assert.equal(result.data.secondPhone, '+60 16-222 3333');
  assert.equal(result.data.marketingConsent, true);
  assert.equal(result.data.subjects, 'Maths');
});

test('registration: missing or wrong details are refused field by field', () => {
  const result = registration.parseRegistration(form({ name: '', birthYear: '1800', parentName: '', parentPhone: '123', parentEmail: 'nope', gender: 'X' }), 2026);
  assert.equal(result.ok, false);
  assert.deepEqual(Object.keys(plain(result.fieldErrors)).sort(), ['birthYear', 'gender', 'name', 'parentEmail', 'parentName', 'parentPhone']);
  assert.equal(registration.parseRegistration(form({ ...good, birthYear: '' }), 2026).fieldErrors.birthYear, 'Enter the year the student was born.');
});

test('registration: the second contact must be a different, valid mobile; its name is dropped without a number', () => {
  assert.match(registration.parseRegistration(form({ ...good, secondPhone: '0123456789' }), 2026).fieldErrors.secondPhone, /same as the first/);
  assert.match(registration.parseRegistration(form({ ...good, secondPhone: '12' }), 2026).fieldErrors.secondPhone, /9–15 digits/);
  const none = registration.parseRegistration(form({ ...good, secondName: 'Lim Mei' }), 2026);
  assert.equal(none.data.secondPhone, null);
  assert.equal(none.data.secondName, null);
});

test('registration: long input is cut to the stored length, never rejected silently', () => {
  const result = registration.parseRegistration(form({ ...good, notes: 'x'.repeat(5000), name: 'A'.repeat(500) }), 2026);
  assert.equal(result.data.notes.length, 1000);
  assert.equal(result.data.name.length, 160);
});

test('telegram: a topic link, "chat/topic" and plain channels all parse to one target', () => {
  assert.deepEqual(plain(telegram.parseTelegramTarget('https://t.me/c/1234567890/5')), { chat: '-1001234567890', topicId: 5 });
  assert.deepEqual(plain(telegram.parseTelegramTarget('https://t.me/c/1234567890/5/77')), { chat: '-1001234567890', topicId: 5 });
  assert.deepEqual(plain(telegram.parseTelegramTarget('https://t.me/pijparents/12')), { chat: '@pijparents', topicId: 12 });
  assert.deepEqual(plain(telegram.parseTelegramTarget(' @pijtuition ')), { chat: '@pijtuition', topicId: null });
  assert.deepEqual(plain(telegram.parseTelegramTarget('-1001234567890/9')), { chat: '-1001234567890', topicId: 9 });
  for (const bad of ['', 'pij', 'https://t.me/+AbCdEf', '@pij/0', '@pij/x', '-1001234567890/1/2', 'https://evil.example/c/1234567890/5']) assert.equal(telegram.parseTelegramTarget(bad), null, bad);
});

test('telegram: targets round-trip, and the join link ignores the topic', () => {
  assert.equal(telegram.joinTarget({ chat: '-1001234567890', topicId: 5 }), '-1001234567890/5');
  assert.equal(telegram.joinTarget({ chat: '@pijtuition', topicId: null }), '@pijtuition');
  assert.deepEqual(plain(telegram.splitTarget('-1001234567890/5')), { chat: '-1001234567890', topicId: 5 });
  assert.deepEqual(plain(telegram.splitTarget('@pijtuition')), { chat: '@pijtuition', topicId: null });
  assert.deepEqual(plain(telegram.splitTarget('')), { chat: '', topicId: null });
  assert.equal(telegram.joinUrl('@pijparents/12', ''), 'https://t.me/pijparents');
});

function fake(replies) {
  const calls = [];
  return { calls, fetcher: async (url, init) => { const method = url.split('/').pop(); calls.push({ method, body: JSON.parse(init.body) }); return { status: replies[method]?.status ?? 200, json: async () => replies[method]?.body ?? { ok: true, result: {} } }; } };
}

test('telegram: a post to a topic carries the topic; a post to a channel does not', async () => {
  const a = fake({ sendMessage: { body: { ok: true, result: { message_id: 3 } } } });
  await telegram.sendTelegram({ token: 't', channel: '-1001234567890', topicId: 5, text: 'Exam week', fetcher: a.fetcher });
  assert.equal(a.calls[0].body.message_thread_id, 5);
  assert.equal(a.calls[0].body.chat_id, '-1001234567890');
  const b = fake({ sendMessage: { body: { ok: true, result: { message_id: 4 } } } });
  await telegram.sendTelegram({ token: 't', channel: '@pijtuition', text: 'Hello', fetcher: b.fetcher });
  assert.equal('message_thread_id' in b.calls[0].body, false);
});

test('telegram: checking a group topic accepts a member bot, and explains a group without Topics or a channel topic', async () => {
  const group = (extra, member = { status: 'member' }) => fake({ getMe: { body: { ok: true, result: { id: 9 } } }, getChat: { body: { ok: true, result: { title: 'PIJ Parents', type: 'supergroup', ...extra } } }, getChatMember: { body: { ok: true, result: member } } }).fetcher;
  assert.deepEqual(plain(await telegram.checkTelegram({ token: 't', channel: '-1001234567890', topicId: 5, fetcher: group({ is_forum: true }) })), { ok: true, title: 'PIJ Parents (topic 5)' });
  assert.match((await telegram.checkTelegram({ token: 't', channel: '-1001234567890', topicId: 5, fetcher: group({}) })).error, /Topics switched on/);
  assert.match((await telegram.checkTelegram({ token: 't', channel: '-1001234567890', fetcher: group({}, { status: 'left' }) })).error, /not in this group/);
  const channel = fake({ getMe: { body: { ok: true, result: { id: 9 } } }, getChat: { body: { ok: true, result: { title: 'News', type: 'channel' } } }, getChatMember: { body: { ok: true, result: { status: 'administrator', can_post_messages: true } } } }).fetcher;
  assert.match((await telegram.checkTelegram({ token: 't', channel: '@pijtuition', topicId: 5, fetcher: channel })).error, /channels have no topics/);
});

test('teacher ID: T001-style codes are recognised for sign-in; emails and other text are not', () => {
  assert.equal(teacherCode.formatTeacherCode(7), 'T007');
  assert.equal(teacherCode.formatTeacherCode(1234), 'T1234');
  for (const yes of ['T001', 't12', ' T7 ']) assert.equal(teacherCode.isTeacherCode(yes), true, yes);
  for (const no of ['', 'T', 'TEACHER', 'teacher@qa.test', 'S0001', 'T12a']) assert.equal(teacherCode.isTeacherCode(no), false, no);
});

test('teacher ID only: an account without an email is stored under the ID and never shown as an email', () => {
  const stored = teacherCode.teacherIdEmail(' T007 ');
  assert.equal(stored, 't007@teacher-id.invalid');
  assert.equal(teacherCode.isTeacherIdEmail(stored), true);
  assert.equal(teacherCode.isTeacherIdEmail('teacher@qa.test'), false);
  assert.equal(teacherCode.signInName(stored), 'Teacher ID T007');
  assert.equal(teacherCode.signInName('teacher@qa.test'), 'teacher@qa.test');
});

test('newly added: the tag counts whole Malaysian days and stops after the window', () => {
  const calc = { currentMonth: () => '2026-11' };
  const filters = load('student-filters', { './student-lifecycle': students, './teacher-calculation': calc });
  const now = new Date('2026-11-14T02:00:00Z'); // 10:00 in Malaysia
  assert.equal(filters.newlyAddedLabel(new Date('2026-11-14T00:30:00Z'), now), 'Added today');
  assert.equal(filters.newlyAddedLabel(new Date('2026-11-13T15:00:00Z'), now), 'Added yesterday', '23:00 Malaysian time the day before');
  assert.equal(filters.newlyAddedLabel(new Date('2026-11-11T05:00:00Z'), now), 'Added 3 days ago');
  assert.equal(filters.newlyAddedLabel(new Date('2026-11-06T00:00:00Z'), now), null);
  assert.equal(filters.parseStudentFilters({ added: 'week' }).added, 'week');
  assert.equal(filters.parseStudentFilters({ added: 'anything' }).added, '');
  const where = plain(filters.studentWhere(filters.parseStudentFilters({ q: '0162223333' }), '2026-11'));
  assert.ok(JSON.stringify(where).includes('"contacts":{"some":{"phoneKey":{"contains":"0162223333"}}}'), 'an extra contact number finds the student');
});
