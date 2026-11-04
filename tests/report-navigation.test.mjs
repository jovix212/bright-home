import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const mod = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/report-navigation.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: mod, exports: mod.exports, URLSearchParams });
const { reportSectionLinks, reportExportLinks } = mod.exports;
const state = { section: 'enrolment', month: '2026-10', window: '12', subjectId: 'english', level: 'Form 1', teacherId: 'teacher-1' };
const params = href => new URL(href, 'https://example.test').searchParams;
const link = (source, target) => reportSectionLinks(source, true).find(item => item.id === target).href;

test('enrolment and workload keep month, trend and the same subject/form/teacher in both directions', () => {
  for (const [from, to] of [['enrolment', 'teachers'], ['teachers', 'enrolment']]) {
    const query = params(link({ ...state, section: from }, to));
    for (const [key, value] of Object.entries({ kind: to, month: '2026-10', window: '12', subjectId: 'english', level: 'Form 1', teacherId: 'teacher-1' })) assert.equal(query.get(key), value);
    assert.equal(query.size, 6);
  }
});

test('whole-centre sections clear scope instead of sending incompatible filters to the parser', () => {
  for (const target of ['overview', 'billing', 'finance']) {
    const query = params(link(state, target));
    assert.equal(query.get('kind'), target);
    assert.equal(query.get('month'), state.month);
    assert.equal(query.get('window'), state.window);
    for (const key of ['subjectId', 'level', 'teacherId']) assert.equal(query.has(key), false);
    assert.equal(query.size, 3);
  }
});

test('earnings receives only compatible month and teacher, not workload subject/form or trend window', () => {
  const query = params(link(state, 'earnings'));
  assert.equal(query.toString(), 'section=earnings&view=month&month=2026-10&teacherId=teacher-1');
  for (const key of ['kind', 'window', 'subjectId', 'level']) assert.equal(query.has(key), false);
});

test('earnings return bridges the displayed month and teacher with a fresh six-month legacy window', () => {
  const source = { section: 'earnings', month: '2025-11', teacherId: 'teacher-1', year: 2025, q: 'QA', detailMonth: '2025-02', focusMonth: '2025-02' };
  const query = params(link(source, 'teachers'));
  assert.equal(query.toString(), 'kind=teachers&month=2025-11&window=6&teacherId=teacher-1');
  for (const key of ['year', 'view', 'q', 'detailMonth', 'focusMonth', 'subjectId', 'level']) assert.equal(query.has(key), false);
});

test('centre-to-scoped navigation cannot restore hidden incompatible values or unknown command fields', () => {
  const source = { ...state, section: 'billing', requestKey: 'do-not-copy', returnTo: 'https://external.test' };
  const query = params(link(source, 'enrolment'));
  assert.equal(query.toString(), 'kind=enrolment&month=2026-10&window=12');
  assert.equal(params(link(source, 'earnings')).get('teacherId'), null);
});

test('disabled Teachers omits only earnings and every section link remains an internal Reports route', () => {
  const links = reportSectionLinks(state, false);
  assert.deepEqual(Array.from(links, item => item.id), ['overview', 'enrolment', 'teachers', 'billing', 'finance']);
  for (const item of links) assert.equal(new URL(item.href, 'https://example.test').pathname, '/reports');
});

test('filter text is encoded as query data without adding navigation or export authority', () => {
  const source = { ...state, level: 'Form 1 & 2 / 中文', subjectId: 'subject&format=csv', teacherId: 'teacher?q=other' };
  const query = params(link(source, 'teachers'));
  assert.equal(query.get('level'), source.level);
  assert.equal(query.get('subjectId'), source.subjectId);
  assert.equal(query.get('teacherId'), source.teacherId);
  assert.equal(query.has('format'), false);
  assert.equal(query.has('q'), false);
});

test('one export menu offers full-filter Excel, CSV, PDF download and print routes with one format each', () => {
  const query = params(link(state, 'teachers')).toString();
  const items = reportExportLinks(`${query}&format=csv&format=pdf`);
  assert.deepEqual(Array.from(items, item => item.label), ['Excel', 'CSV', 'PDF', 'Print']);
  const formats = ['xlsx', 'csv', 'pdf', null];
  for (const [index, item] of items.entries()) {
    const url = new URL(item.href, 'https://example.test');
    assert.equal(url.pathname, index === 3 ? '/reports/print' : '/api/reports/export');
    for (const [key, value] of params(`/reports?${query}`)) assert.equal(url.searchParams.get(key), value);
    assert.equal(url.searchParams.getAll('format').length, index === 3 ? 0 : 1);
    assert.equal(url.searchParams.get('format'), formats[index]);
    assert.equal(item.newTab, index === 3);
  }
});
