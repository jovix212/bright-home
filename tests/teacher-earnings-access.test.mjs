import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/teacher-earnings-access.ts', import.meta.url), 'utf8');
function fixture({ role = 'STAFF', keys = [], teachers = true, reports = true, linked = true } = {}) {
  const mod = { exports: {} }, calls = [];
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    module: mod, exports: mod.exports, require: name => {
      if (name === './auth') return { getCurrentUser: async () => role ? { id: 'actor', role } : null, hasPermission: async (_, key) => keys.includes(key) };
      if (name === './db') return { prisma: { teacher: { findUnique: async input => { calls.push(input); return linked ? { id: 'own-profile' } : null; } } } };
      if (name === '@/config/features') return { FEATURES: { teachers, reports } };
      throw new Error(name);
    },
  });
  return { access: mod.exports.earningsAccess, calls };
}
const denied = (call, status) => assert.rejects(call, error => error.status === status);

test('earnings reads require sign-in and enabled Teachers', async () => {
  await denied(() => fixture({ role: null }).access('teachers'), 401);
  await denied(() => fixture({ role: 'TEACHER', teachers: false }).access('export'), 404);
});
test('linked teacher access is own-only, including export with centre Reports disabled', async () => {
  const f = fixture({ role: 'TEACHER', reports: false });
  for (const entry of ['teachers', 'export']) {
    const value = await f.access(entry);
    assert.equal(value.ownId, 'own-profile');
    assert.equal(value.canProfiles, false);
    assert.equal(value.canExport, true);
  }
  assert.equal(f.calls.every(call => call.where.userId === 'actor'), true);
  await denied(() => f.access('reports'), 403);
  await denied(() => fixture({ role: 'TEACHER', linked: false }).access('teachers'), 404);
});
test('profile-only and report-only staff retain independent entry boundaries', async () => {
  const profiles = fixture({ keys: ['teacher.view'] });
  assert.equal((await profiles.access('teachers')).canExport, false);
  await denied(() => profiles.access('reports'), 403);
  await denied(() => profiles.access('export'), 403);
  const reports = fixture({ keys: ['report.view'] });
  assert.equal((await reports.access('reports')).canProfiles, false);
  await denied(() => reports.access('teachers'), 403);
  await denied(() => reports.access('export'), 403);
});
test('centre export needs data.export and an enabled read capability', async () => {
  for (const read of ['teacher.view', 'report.view']) assert.equal((await fixture({ keys: [read, 'data.export'] }).access('export')).ownId, null);
  await denied(() => fixture({ keys: ['data.export'] }).access('export'), 403);
  await denied(() => fixture({ keys: ['report.view', 'data.export'], reports: false }).access('export'), 403);
  assert.equal((await fixture({ keys: ['teacher.view', 'data.export'], reports: false }).access('export')).canExport, true);
  await denied(() => fixture({ keys: ['report.view'], reports: false }).access('reports'), 404);
});
