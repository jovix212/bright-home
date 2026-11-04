import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const mod = { exports: {} };
const source = readFileSync(new URL('../src/lib/return-location.ts', import.meta.url), 'utf8');
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { module: mod, exports: mod.exports, URL, Date });
const { safeReturnLocation } = mod.exports;
const { safeEarningsReturnLocation } = mod.exports;

test('return views retain compatible filters without deciding authorization', () => {
  for (const view of ['/students?q=QA+Student&page=2', '/students/qa-student-1?tab=account&month=2026-09',
    '/teachers/qa-profile-1?month=2026-09&tab=rules', '/teachers/qa-profile-1?month=2026-10&tab=pay&section=collections', '/teachers/qa-profile-1?month=2026-10&tab=setup&section=rules', '/teachers/assignments?month=2026-09',
    '/invoices/monthly?month=2026-09', '/invoices/monthly?view=payments&from=2026-11-02&to=2026-11-02', '/invoices/legacy-id', '/payments/receipt-id',
    '/reports?kind=teachers&month=2026-09&window=12', '/expenses?from=2026-01-01&to=2026-01-31']) {
    assert.equal(safeReturnLocation(view), view);
  }
});

test('earnings statement returns retain exact Month/Year filters and reject unrelated or command views', () => {
  for (const href of ['/teachers/pay?view=year&year=2026&q=QA+Teacher&teacherId=own',
    '/teachers/pay?view=month&month=2026-10&focusMonth=2026-10', '/teachers/pay?view=year&year=2026&focusMonth=2026-10', '/reports?section=earnings&view=year&year=2025']) assert.equal(safeEarningsReturnLocation(href), href);
  for (const href of ['https://outside.test/teachers/pay', '//outside.test/teachers/pay', '/teachers/pay/print?year=2026',
    '/api/teachers/earnings/export', '/teachers/other?tab=statement', '/reports?kind=teachers',
    '/teachers/pay?view=year&year=2026&month=2026-01', '/teachers/pay?view=month&year=2026', '/teachers/pay?view=year&year=2026&focusMonth=2025-10', '/teachers/pay?view=month&month=2026-10&focusMonth=2026-11',
    '/reports?section=earnings&view=year&year=2026&token=private', '/teachers/pay?view=year&year=1899']) assert.equal(safeEarningsReturnLocation(href), null, href);
});

test('return views reject external, normalized, encoded and mutation destinations', () => {
  for (const view of [null, {}, '', 'https://outside.test', '//outside.test', '/\\outside.test',
    '/students/../admin/users', '/students/%2e%2e/admin/users', '/students/%252fsecret',
    '/students/new', '/teachers/new', '/invoices/new', '/api/students/export', '/reports/print',
    '/students/id/edit', '/students\n', '/students#private-token', '/private/secret']) {
    assert.equal(safeReturnLocation(view), null, String(view));
  }
});

test('return state rejects credentials, setup commands and malformed/duplicate values', () => {
  for (const query of ['token=secret', 'returnTo=%2Fstudents', 'q=x&q=y', 'page=0', 'page=-1', 'page=1000000',
    'month=2026-13', 'q=%00', 'q=' + 'x'.repeat(161)]) {
    assert.equal(safeReturnLocation('/students?' + query), null, query);
  }
  for (const view of ['/teachers?add=1', '/teachers?account=id', '/reports?kind=secret',
    '/reports?window=8', '/expenses?from=2026-02-30', '/teachers/id?year=1899', '/teachers/id?tab=delete',
    '/teachers/id?view=payments', '/invoices/monthly?view=year']) {
    assert.equal(safeReturnLocation(view), null, view);
  }
});
