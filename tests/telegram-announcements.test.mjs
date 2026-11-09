import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(file, dependencies = {}, globals = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, console: { error() {} }, Date, Intl, JSON, AbortSignal, ...globals, require: key => {
    assert.ok(key in dependencies, `Unexpected dependency: ${key}`); return dependencies[key];
  } });
  return mod.exports;
}

const telegram = load('telegram');
const lifecycles = load('lifecycles', { './student-lifecycle': load('student-lifecycle') });
const TOKEN = '123456:SECRET-token';

/** Fake Telegram: answers by method name, records every call. */
function fakeTelegram(replies) {
  const calls = [];
  const fetcher = async (url, init) => {
    const method = url.split('/').pop();
    calls.push({ url, method, body: JSON.parse(init.body) });
    const reply = replies[method];
    if (reply instanceof Error) throw reply;
    return { status: reply?.status ?? 200, json: async () => reply?.body ?? { ok: true, result: {} } };
  };
  return { fetcher, calls };
}

test('channel and invite link validation accept Telegram formats only', () => {
  for (const ok of ['@pijtuition', '@Centre_2026', '-1001234567890']) assert.equal(telegram.validChannel(ok), true, ok);
  for (const bad of ['', 'pijtuition', '@ab', '@1abc', '-12345', 'https://t.me/pij', '@pij tuition']) assert.equal(telegram.validChannel(bad), false, bad);
  for (const ok of ['', 'https://t.me/+AbCdEf123', 'https://t.me/joinchat/AbCdEf', 'https://t.me/pijtuition']) assert.equal(telegram.validInviteLink(ok), true, ok);
  for (const bad of ['http://t.me/+abc123', 'https://evil.example/t.me/+abc', 'https://t.me/+a b', 'javascript:alert(1)']) assert.equal(telegram.validInviteLink(bad), false, bad);
});

test('join link prefers the invite link and falls back to a public channel only', () => {
  assert.equal(telegram.joinUrl('@pijtuition', ''), 'https://t.me/pijtuition');
  assert.equal(telegram.joinUrl('-1001234567890', ''), '');
  assert.equal(telegram.joinUrl('-1001234567890', 'https://t.me/+Invite123'), 'https://t.me/+Invite123');
  assert.equal(telegram.joinUrl('', ''), '');
});

test('monthly message fills centre, month and link, and blank wording uses the default', () => {
  const values = { centre: 'Pusat Tuisyen IJ', month: '2026-11', link: 'https://pij.example/parents' };
  const fallback = telegram.renderMonthlyMessage('   ', values);
  assert.match(fallback, /^Pusat Tuisyen IJ: invoices for November 2026 are ready\./);
  assert.ok(fallback.includes('https://pij.example/parents'));
  assert.equal(telegram.renderMonthlyMessage('{month} {month} at {link} ({other})', values), 'November 2026 November 2026 at https://pij.example/parents ({other})');
  assert.equal(telegram.renderMonthlyMessage('{centre}', { ...values, centre: ' ' }), 'The centre');
  assert.equal(telegram.renderMonthlyMessage('x'.repeat(5000), values).length, telegram.MAX_POST_LENGTH);
  assert.equal(telegram.monthLabel('2026-13'), '2026-13');
});

test('sending posts plain text to the channel and returns the message id', async () => {
  const { fetcher, calls } = fakeTelegram({ sendMessage: { body: { ok: true, result: { message_id: 42 } } } });
  const result = await telegram.sendTelegram({ token: TOKEN, channel: '@pijtuition', text: '  Hello parents  ', fetcher });
  assert.deepEqual({ ...result }, { ok: true, messageId: 42 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.equal(calls[0].body.chat_id, '@pijtuition');
  assert.equal(calls[0].body.text, 'Hello parents');
  assert.equal('parse_mode' in calls[0].body, false);
});

test('Telegram refusals become plain-language errors that never contain the token', async () => {
  const cases = [
    [{ status: 401, body: { ok: false, description: 'Unauthorized' } }, /bot token is not valid/],
    [{ status: 400, body: { ok: false, description: 'Bad Request: chat not found' } }, /cannot find this channel/],
    [{ status: 403, body: { ok: false, description: 'Forbidden: bot is not a member of the channel chat' } }, /cannot post in this channel/],
    [{ status: 429, body: { ok: false, description: 'Too Many Requests' } }, /slow down/],
    [new Error(`connect ECONNREFUSED https://api.telegram.org/bot${TOKEN}/sendMessage`), /Could not reach Telegram/],
  ];
  for (const [reply, expected] of cases) {
    const { fetcher } = fakeTelegram({ sendMessage: reply });
    const result = await telegram.sendTelegram({ token: TOKEN, channel: '@pijtuition', text: 'Hi', fetcher });
    assert.equal(result.ok, false);
    assert.match(result.error, expected);
    assert.equal(result.error.includes(TOKEN), false);
  }
});

test('nothing is sent without a token, a valid channel or any text', async () => {
  const { fetcher, calls } = fakeTelegram({});
  assert.match((await telegram.sendTelegram({ token: '', channel: '@pijtuition', text: 'Hi', fetcher })).error, /TELEGRAM_BOT_TOKEN/);
  assert.match((await telegram.sendTelegram({ token: TOKEN, channel: 'pij', text: 'Hi', fetcher })).error, /channel/);
  assert.match((await telegram.sendTelegram({ token: TOKEN, channel: '@pijtuition', text: '   ', fetcher })).error, /empty/);
  assert.match((await telegram.sendTelegram({ token: TOKEN, channel: '@pijtuition', text: 'x'.repeat(4001), fetcher })).error, /under/);
  assert.equal(calls.length, 0);
});

test('connection check confirms posting rights without posting anything', async () => {
  const ready = fakeTelegram({
    getMe: { body: { ok: true, result: { id: 99 } } },
    getChat: { body: { ok: true, result: { title: 'PIJ Parents' } } },
    getChatMember: { body: { ok: true, result: { status: 'administrator', can_post_messages: true } } },
  });
  assert.deepEqual({ ...(await telegram.checkTelegram({ token: TOKEN, channel: '@pijtuition', fetcher: ready.fetcher })) }, { ok: true, title: 'PIJ Parents' });
  assert.deepEqual(ready.calls.map(c => c.method), ['getMe', 'getChat', 'getChatMember']);
  assert.equal(ready.calls[2].body.user_id, 99);
  const member = fakeTelegram({
    getMe: { body: { ok: true, result: { id: 99 } } },
    getChat: { body: { ok: true, result: { title: 'PIJ Parents' } } },
    getChatMember: { body: { ok: true, result: { status: 'member' } } },
  });
  const result = await telegram.checkTelegram({ token: TOKEN, channel: '@pijtuition', fetcher: member.fetcher });
  assert.equal(result.ok, false);
  assert.match(result.error, /cannot post/);
  assert.equal(member.calls.some(c => c.method === 'sendMessage'), false);
});

// ── Once-per-month announcement logic, against an in-memory database ──────────

function harness({ org = {}, students = [], token = TOKEN, telegramReply = { ok: true, messageId: 7 }, needsFix = [] } = {}) {
  const rows = [], audits = [], sends = [];
  const settings = { name: 'PIJ', appName: '', appInitials: '', telegramChannel: '@pijtuition', telegramInviteLink: '', telegramAutoMonthly: true, telegramMonthlyMessage: '', ...org };
  const prisma = {
    student: { findMany: async () => students },
    announcement: {
      create: async ({ data }) => {
        if (data.billingMonth && rows.some(r => r.billingMonth === data.billingMonth)) throw Object.assign(new Error('Unique'), { code: 'P2002' });
        const row = { id: `a${rows.length + 1}`, createdAt: new Date(), error: null, messageId: null, ...data }; rows.push(row); return row;
      },
      findUnique: async ({ where }) => rows.find(r => (where.id && r.id === where.id) || (where.billingMonth && r.billingMonth === where.billingMonth)) ?? null,
      findUniqueOrThrow: async ({ where }) => rows.find(r => r.id === where.id),
      update: async ({ where, data }) => Object.assign(rows.find(r => r.id === where.id), data),
      updateMany: async ({ where, data }) => {
        const allowed = r => where.OR ? where.OR.some(c => c.status === r.status && (!c.sentAt || r.sentAt < c.sentAt.lt)) : Array.from(where.status.in).includes(r.status);
        const matches = rows.filter(r => r.id === where.id && allowed(r));
        matches.forEach(r => Object.assign(r, data)); return { count: matches.length };
      },
    },
  };
  const tuition = { eligibleMonth: (start, end, month) => start <= month && (!end || end >= month) };
  const lib = load('announcements', {
    './db': { prisma },
    './org': { getOrgSettingsWithoutLogo: async () => settings, appIdentity: o => ({ appName: o.appName || o.name, appInitials: 'PI' }) },
    './audit-log': { auditAfterCommit: async (_db, entry) => { audits.push(entry); } },
    './tuition-billing': { previewMonthlyBatch: async ids => ids.map(studentId => ({ studentId, error: needsFix.includes(studentId) ? 'No fee set' : undefined })) },
    './tuition-calculation': tuition,
    './telegram': { ...telegram, sendTelegram: async input => { sends.push(input); return telegramReply; } },
    './lifecycles': lifecycles,
  }, { process: { env: { TELEGRAM_BOT_TOKEN: token } } });
  return { lib, rows, audits, sends, settings };
}
let nextStudent = 0;
const enrolled = (invoiced = false, id = `s${++nextStudent}`) => ({ id, enrollments: [{ startMonth: '2026-01', endMonth: null }], invoices: invoiced ? [{ id: 'i' }] : [] });
const actor = { id: 'u1', name: 'Aisyah' };

test('the month is announced once, only when no student is left to invoice', async () => {
  const waiting = harness({ students: [enrolled(true), enrolled(false)] });
  await waiting.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
  assert.equal(waiting.sends.length, 0);

  const done = harness({ students: [enrolled(true), enrolled(true), { enrollments: [{ startMonth: '2026-01', endMonth: '2026-06' }], invoices: [] }] });
  await done.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
  await done.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
  assert.equal(done.sends.length, 1, 'a later group for the same month must not post again');
  assert.equal(done.rows[0].status, 'SENT');
  assert.equal(done.rows[0].billingMonth, '2026-11');
  assert.equal(done.rows[0].sentByName, 'Automatic');
  assert.ok(done.sends[0].text.includes('https://pij.example/parents'));
  assert.ok(done.sends[0].text.includes('November 2026'));
});

test('automatic posting stays quiet when switched off or not set up', async () => {
  for (const setup of [{ org: { telegramAutoMonthly: false } }, { org: { telegramChannel: '' } }, { token: '' }]) {
    const h = harness({ students: [enrolled(true)], ...setup });
    await h.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
    assert.equal(h.sends.length, 0, JSON.stringify(setup));
    assert.equal(h.rows.length, 0);
  }
});

test('a Telegram failure is recorded for retry and never thrown into billing', async () => {
  const h = harness({ students: [enrolled(true)], telegramReply: { ok: false, error: 'The bot cannot post in this channel.' } });
  await h.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
  assert.equal(h.rows[0].status, 'FAILED');
  assert.match(h.rows[0].error, /cannot post/);
  assert.equal(h.audits.at(-1).action, 'POST_FAILED');
  // Announce now cannot create a second row for the month; Retry re-sends the same row.
  const again = await h.lib.postAnnouncement({ kind: 'MONTHLY_INVOICES', billingMonth: '2026-11', text: 'x', actor, byName: 'Aisyah' });
  assert.equal(again.ok, false);
  assert.match(again.error, /already been announced/);
  assert.equal(h.rows.length, 1);
});

test('retry re-sends failed or interrupted posts, but never a sent or in-flight one', async () => {
  const h = harness();
  const failed = await h.lib.postAnnouncement({ kind: 'GENERAL', text: 'Closed on Friday', actor, byName: 'Aisyah' });
  assert.equal(failed.ok, true);
  assert.equal((await h.lib.retryAnnouncement('a1', actor)).ok, false, 'sent posts are not re-sent');
  h.rows[0].status = 'FAILED';
  assert.equal((await h.lib.retryAnnouncement('a1', actor)).ok, true);
  assert.equal(h.rows[0].status, 'SENT');
  assert.equal(h.sends.at(-1).text, 'Closed on Friday');
  h.rows[0].status = 'SENDING'; h.rows[0].sentAt = new Date();
  assert.equal((await h.lib.retryAnnouncement('a1', actor)).ok, false, 'a post being sent right now is left alone');
  h.rows[0].sentAt = new Date(Date.now() - 10 * 60 * 1000);
  assert.equal((await h.lib.retryAnnouncement('a1', actor)).ok, true, 'an interrupted send can be retried');
});

test('general announcements have no billing month, so any number can be posted', async () => {
  const h = harness();
  for (const text of ['One', 'Two']) assert.equal((await h.lib.postAnnouncement({ kind: 'GENERAL', billingMonth: '2026-11', text, actor, byName: 'Aisyah' })).ok, true);
  assert.deepEqual(h.rows.map(r => r.billingMonth), [null, null]);
});

// ── Navigation ───────────────────────────────────────────────────────────────

test('Telegram settings are owner-only and Announcements need the permission, never for teachers', () => {
  const { settingsNavigation } = load('settings-navigation');
  const features = { students: true, invoicing: true, tuitionBilling: true, teachers: true, reports: true, expenses: true, outreach: false, announcements: true };
  const owner = { userRole: 'OWNER', canManageFees: true, canManagePresets: true, canEditOutreach: true };
  assert.ok(settingsNavigation(owner, features).some(i => i.href === '/settings/telegram'));
  assert.equal(settingsNavigation({ ...owner, userRole: 'STAFF' }, features).some(i => i.href === '/settings/telegram'), false);
  assert.equal(settingsNavigation(owner, { ...features, announcements: false }).some(i => i.href === '/settings/telegram'), false);

  const { workspaceNavigation } = load('workspace-navigation', { './return-location': { safeReturnLocation: x => x, safeEarningsReturnLocation: x => x } });
  const base = { userRole: 'STAFF', canIssueMonthlyInvoices: true, canViewTeachers: false, canManageTeachers: false, canViewReports: false, canViewOutreach: false };
  const has = access => workspaceNavigation(access, features).shared.some(i => i.href === '/announcements');
  assert.equal(has({ ...base, canSendAnnouncements: true }), true);
  assert.equal(has(base), false);
  assert.equal(has({ ...base, userRole: 'TEACHER', canSendAnnouncements: true }), false);
});


test('a student who needs fixing does not hold back the month; one still ready to invoice does', async () => {
  const blocked = harness({ students: [enrolled(true), enrolled(false, 'fix-me')], needsFix: ['fix-me'] });
  await blocked.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
  assert.equal(blocked.sends.length, 1, 'posted although one student waits for a fee to be set');
  assert.deepEqual({ ...(await blocked.lib.studentsLeftToInvoice('2026-11')) }, { ready: 0, needsFixing: 1 });

  const ready = harness({ students: [enrolled(true), enrolled(false, 'ready-one'), enrolled(false, 'fix-me')], needsFix: ['fix-me'] });
  await ready.lib.announceMonthIfComplete('2026-11', 'https://pij.example', actor);
  assert.equal(ready.sends.length, 0, 'waits while a student can still be invoiced');
  assert.deepEqual({ ...(await ready.lib.studentsLeftToInvoice('2026-11')) }, { ready: 1, needsFixing: 1 });
});
