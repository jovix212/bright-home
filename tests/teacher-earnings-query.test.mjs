import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function compile(path, imports) {
  const mod = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module: mod, exports: mod.exports, URLSearchParams, Date, require: name => { if (name in imports) return imports[name]; throw new Error(name); } });
  return mod.exports;
}
const validMonth = month => /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month);
const domain = compile('../src/lib/teacher-earnings-overview.ts', { './tuition-calculation': { validMonth, eligibleMonth: (start, end, month) => start <= month && (!end || month < end) } });
class ReadError extends Error { constructor(message, status) { super(message); this.status = status; } }
function fixture({ ownId = null, failAccess = false, records = [] } = {}) {
  const calls = [], resolved = [];
  const compiled = compile('../src/lib/teacher-earnings-query.ts', {
    './db': { prisma: { $transaction: async (fn, options) => { calls.push({ transaction: options }); return fn({ teacher: { findMany: async input => { calls.push({ query: input }); return records; } } }); } } },
    './teacher-earnings-access': { EarningsReadError: ReadError, earningsAccess: async entry => { calls.push({ entry }); if (failAccess) throw new ReadError('Forbidden', 403); return { ownId, canProfiles: !ownId, canExport: true }; } },
    './teacher-earnings-overview': domain,
    './teacher-service': { teacherInclude: { assignments: true }, teacherMonth: (teacher, month) => { resolved.push({ id: teacher.id, month }); return { gross: teacher.amount, payable: teacher.amount, adjustment: 0, mode: 'SALARY', issues: [], approved: null }; } },
    './teacher-calculation': { currentMonth: () => '2026-11' }, './tuition-calculation': { validMonth },
  });
  return { ...compiled, calls, resolved };
}
const record = (id, extra = {}) => ({ id, name: id === 'own' ? 'Own teacher' : 'Former teacher', startMonth: '2026-01', endMonth: null, statements: [], amount: 2000, parentSecret: 'must not leave server', ...extra });

test('earnings query parses calendar years distinctly and rejects malformed or repeated period/filter values', () => {
  const { parseEarningsQuery: parse } = fixture();
  assert.equal(parse(new URLSearchParams('view=year&year=2025'), '2026-11').period.year, 2025);
  assert.equal(parse(new URLSearchParams(), '2026-11').period.month, '2026-11');
  assert.equal(parse(new URLSearchParams('view=year&year=2026&focusMonth=2026-10'), '2026-11').focusMonth, '2026-10');
  for (const query of ['view=year&year=2025.5', 'view=year&year=1899', 'view=year&year=10000', 'view=rolling', 'month=2026-13', 'year=2025&year=2026', 'teacherId=../other', 'q=%00', 'view=year&year=2026&detailTeacherId=own&detailMonth=2025-12', 'detailMonth=2026-11', 'focusMonth=2026-13', 'view=year&year=2026&focusMonth=2025-10', 'focusMonth=2026-11&focusMonth=2026-11']) {
    assert.throws(() => parse(new URLSearchParams(query), '2026-11'), error => error.status === 400, query);
  }
});
test('authorization and forged own-teacher rejection occur before any earnings source query', async () => {
  const denied = fixture({ failAccess: true });
  await assert.rejects(() => denied.loadTeacherEarnings(new URLSearchParams(), 'teachers'), error => error.status === 403);
  assert.equal(denied.calls.some(call => call.query || call.transaction), false);
  const own = fixture({ ownId: 'own' });
  await assert.rejects(() => own.loadTeacherEarnings(new URLSearchParams('teacherId=other&scope=all&entry=reports'), 'export'), error => error.status === 403);
  assert.equal(own.calls.some(call => call.query || call.transaction), false);
});
test('own Year loader sends exact own ID to one coherent bounded source query, then resolves in memory', async () => {
  const f = fixture({ ownId: 'own', records: [record('own')] });
  const read = await f.loadTeacherEarnings(new URLSearchParams('view=year&year=2026&scope=all&entry=reports'), 'export');
  const query = f.calls.find(call => call.query).query;
  assert.equal(query.where.id, 'own');
  assert.equal(query.where.OR[0].startMonth.lte, '2026-12');
  assert.equal(query.where.OR[1].statements.some.month.gte, '2026-01');
  assert.equal(query.include.statements.where.month.lte, '2026-12');
  assert.equal(f.calls.filter(call => call.query).length, 1);
  assert.equal(f.calls.find(call => call.transaction).transaction.isolationLevel, 'RepeatableRead');
  assert.equal(f.resolved.length, 11);
  assert.equal(f.resolved.every(call => call.id === 'own'), true);
  assert.equal(read.overview.totals.amount, 22000);
  assert.equal(read.teacherOptions.length, 0);
  assert.equal(JSON.stringify(read).includes('must not leave server'), false);
});
test('period query retains former teachers through statements and staff filtering never changes the output basis', async () => {
  const saved = { month: '2026-02', snapshot: { gross: 2000, issues: [] }, settlement: null };
  const f = fixture({ records: [record('own'), record('former', { startMonth: '2026-01', endMonth: '2026-03', statements: [saved] })] });
  const read = await f.loadTeacherEarnings(new URLSearchParams('view=year&year=2026&q=former&teacherId=former'), 'reports');
  assert.equal(read.overview.rows.length, 1);
  assert.equal(read.overview.rows[0].teacherId, 'former');
  assert.equal(read.overview.rows[0].totals.includedPeriodRange.to, '2026-02');
  assert.equal(f.calls.find(call => call.query).query.where.id, undefined);
  assert.equal(f.calls.find(call => call.query).query.where.OR[0].OR[1].endMonth.gt, '2026-01');
  assert.match(f.earningsQueryString(read.query, 'reports'), /^section=earnings&view=year&year=2026/);
});
test('read-only detail uses the selected exact month without exposing raw teacher/student inputs', async () => {
  const f = fixture({ records: [record('own')] });
  const read = await f.loadTeacherEarnings(new URLSearchParams('view=year&year=2026&detailTeacherId=own&detailMonth=2026-10'), 'reports');
  assert.equal(read.detail.month, '2026-10');
  assert.equal(read.detail.earnings, 2000);
  assert.equal(read.detail.gross, 2000);
  assert.equal(read.detail.adjustment, 0);
  assert.equal('parentSecret' in read.detail, false);
});
