import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as XLSX from 'xlsx';

function compile(path, imports = {}) {
  const mod = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module: mod, exports: mod.exports, URL, URLSearchParams, require: name => { if (name in imports) return imports[name]; throw new Error(name); } });
  return mod.exports;
}
const { earningsExportTables } = compile('../src/lib/teacher-earnings-export.ts');
const total = { amount: null, knownSubtotal: 2200, approvedSubtotal: 2000, previewSubtotal: 200, complete: false, includedPeriodRange: { from: '2026-01', to: '2026-11' }, previewCellCount: 1 };
const overview = {
  input: { view: 'year', year: 2026 }, todayMonth: '2026-11', totals: total,
  rows: [{ teacherId: 'own', teacherName: '=2+2', totals: total, cells: [
    { month: '2026-01', earnings: 2000, basis: 'APPROVED', periodState: 'ELAPSED', settled: true, issues: [] },
    { month: '2026-11', earnings: 200, basis: 'PREVIEW', periodState: 'CURRENT', settled: false, issues: [] },
    { month: '2026-12', earnings: null, basis: 'PREVIEW', periodState: 'FUTURE', settled: false, issues: [] },
  ] }], monthTotals: [{ month: '2026-11', ...total }],
};
class ReadError extends Error { constructor(message, status) { super(message); this.status = status; } }
function routeFixture({ status } = {}) {
  const calls = [];
  const { GET } = compile('../src/app/api/teachers/earnings/export/route.ts', {
    xlsx: XLSX, 'next/server': { NextResponse: Response },
    '@/lib/teacher-earnings-access': { EarningsReadError: ReadError },
    '@/lib/teacher-earnings-query': { loadTeacherEarnings: async (params, entry) => { calls.push({ entry, suppliedEntry: params.get('entry') }); if (status) throw new ReadError('Denied', status); return { overview, query: { q: '', teacherId: '' }, access: { ownId: 'own' }, generatedAt: '2026-11-03T00:00:00Z' }; } },
    '@/lib/teacher-earnings-export': { earningsExportTables },
    '@/lib/spreadsheet': { spreadsheetText: value => /^[=+\-@]/.test(value) ? `'${value}` : value },
    '@/lib/org': { getOrgSettingsWithoutLogo: async () => ({ name: 'Fictional QA' }), appIdentity: () => ({ appName: 'QA' }) },
    '@/lib/pdf-report': { renderPdfReport: () => new Uint8Array([37, 80, 68, 70]) },
  });
  return { GET, calls };
}
test('export rows preserve numeric earnings, null unavailable cells and completeness metadata without January aliasing', () => {
  const tables = earningsExportTables(overview);
  assert.equal(tables.context.find(row => row[0] === 'Selected period')[1], '2026');
  assert.equal(tables.cells[1][3], 2000);
  assert.equal(typeof tables.cells[1][3], 'number');
  assert.equal(tables.cells[3][3], null);
  assert.equal(tables.cells[3][5], 'FUTURE');
  assert.equal(tables.totals.at(-1)[1], null);
  assert.equal(tables.totals.at(-1)[2], 2200);
});
test('dedicated Excel download uses constant export authorization, numeric cells and formula-safe labels', async () => {
  const f = routeFixture();
  const response = await f.GET(new Request('http://localhost/api/teachers/earnings/export?view=year&year=2026&entry=reports&scope=all'));
  assert.equal(response.status, 200);
  assert.equal(f.calls[0].entry, 'export');
  assert.match(response.headers.get('Content-Disposition'), /_2026\.xlsx/);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  const workbook = XLSX.read(Buffer.from(await response.arrayBuffer()), { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets['Monthly earnings'], { header: 1, defval: null });
  assert.equal(rows[1][0], "'=2+2");
  assert.equal(rows[1][3], 2000);
  assert.equal(rows[3][3], null);
});
test('CSV matches the same DTO, while denied and invalid-format downloads return no workbook', async () => {
  const csv = await routeFixture().GET(new Request('http://localhost/api/teachers/earnings/export?format=csv'));
  const text = await csv.text();
  assert.match(text, /Selected period,2026/);
  assert.match(text, /2000,APPROVED,ELAPSED,Yes/);
  assert.match(text, /FUTURE/);
  for (const status of [401, 403, 404]) assert.equal((await routeFixture({ status }).GET(new Request('http://localhost/api/teachers/earnings/export?entry=reports'))).status, status);
  assert.equal((await routeFixture().GET(new Request('http://localhost/api/teachers/earnings/export?format=docx'))).status, 400);
  const pdf = await routeFixture().GET(new Request('http://localhost/api/teachers/earnings/export?format=pdf'));
  assert.equal(pdf.headers.get('Content-Type'), 'application/pdf');
  assert.match(pdf.headers.get('Content-Disposition'), /teacher_earnings_.*\.pdf/);
  assert.equal((await routeFixture().GET(new Request('http://localhost/api/teachers/earnings/export?format=csv&format=xlsx'))).status, 400);
});
