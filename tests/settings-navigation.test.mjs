import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(file, dependencies = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, require: key => {
    assert.ok(key in dependencies, `Unexpected dependency: ${key}`); return dependencies[key];
  } });
  return mod.exports;
}
const navigation = load('settings-navigation');
const { settingsNavigation } = navigation;
const features = { students: true, invoicing: true, tuitionBilling: true, teachers: true, reports: true, expenses: true, outreach: true };
const all = { userRole: 'OWNER', canManageFees: true, canManagePresets: true, canEditOutreach: true };
const staff = { userRole: 'STAFF', canManageFees: false, canManagePresets: false, canEditOutreach: false };
const paths = items => Array.from(items, item => item.href);

test('Owner categories contain each existing route exactly once, with Access at the canonical Users screen', () => {
  const items = settingsNavigation(all, features);
  assert.deepEqual(paths(items), ['/settings/org', '/settings/subject-fees', '/settings/presets', '/settings/expense-categories', '/settings/outreach-lists', '/settings/preview', '/admin/users', '/activity']);
  assert.equal(new Set(paths(items)).size, items.length);
  for (const item of items) assert.deepEqual(Object.keys(item).sort(), ['href', 'icon', 'label']);
});

test('Staff first destination and categories follow independent actual management capabilities', () => {
  assert.equal(settingsNavigation(staff, features).length, 0);
  assert.deepEqual(paths(settingsNavigation({ ...staff, canManageFees: true }, features)), ['/settings/subject-fees']);
  assert.deepEqual(paths(settingsNavigation({ ...staff, canManagePresets: true }, features)), ['/settings/presets', '/settings/expense-categories']);
  assert.deepEqual(paths(settingsNavigation({ ...staff, canEditOutreach: true }, features)), ['/settings/outreach-lists']);
  const fullStaff = paths(settingsNavigation({ ...all, userRole: 'STAFF' }, features));
  for (const href of ['/settings/org', '/settings/preview', '/admin/users', '/activity']) assert.equal(fullStaff.includes(href), false);
  assert.deepEqual(paths(settingsNavigation({ ...staff, canViewAudit: true }, features)), ['/activity']);
});

test('module flags remove only their categories and never invent future settings destinations', () => {
  const disabled = Object.fromEntries(Object.keys(features).map(key => [key, false]));
  assert.deepEqual(paths(settingsNavigation(all, disabled)), ['/settings/org', '/admin/users', '/activity']);
  assert.equal(settingsNavigation({ ...all, userRole: 'STAFF' }, disabled).length, 0);
  for (const [flag, removed] of [['tuitionBilling', '/settings/subject-fees'], ['invoicing', '/settings/presets'], ['expenses', '/settings/expense-categories'], ['outreach', '/settings/outreach-lists']]) {
    assert.equal(paths(settingsNavigation(all, { ...features, [flag]: false })).includes(removed), false);
  }
  assert.equal(paths(settingsNavigation(all, { ...features, invoicing: false })).includes('/settings/preview'), false);
  assert.deepEqual(paths(settingsNavigation(all, { ...features, teachers: false, reports: false })), paths(settingsNavigation(all, features)));
});

test('Teacher role gets no Settings category even when capability inputs are mistakenly true', async () => {
  assert.equal(settingsNavigation({ ...all, userRole: 'TEACHER' }, features).length, 0);
  let reads = 0;
  const { settingsNavigationItems } = load('settings-access', {
    './auth': { requireUser: async () => ({ id: 'teacher', role: 'TEACHER' }), hasPermission: async () => { reads++; return true; } },
    '@/config/features': { FEATURES: features }, './settings-navigation': navigation,
  });
  assert.equal((await settingsNavigationItems()).length, 0);
  assert.equal(reads, 0);
});

test('server loader reads current capabilities and emits only the permitted minimal navigation DTO', async () => {
  const reads = []; let authReads = 0;
  const actor = { id: 'staff', role: 'STAFF', password: 'never-in-dto' };
  const { settingsNavigationItems } = load('settings-access', {
    './auth': { requireUser: async () => { authReads++; return actor; }, hasPermission: async (user, key) => { assert.equal(user, actor); reads.push(key); return key === 'fee.manage'; } },
    '@/config/features': { FEATURES: features }, './settings-navigation': navigation,
  });
  const items = await settingsNavigationItems();
  assert.equal(authReads, 1);
  assert.deepEqual(reads.sort(), ['audit.view', 'fee.manage', 'outreach.edit', 'preset.manage']);
  assert.deepEqual(paths(items), ['/settings/subject-fees']);
  assert.deepEqual(Object.keys(items[0]).sort(), ['href', 'icon', 'label']);
  assert.equal(JSON.stringify(items).includes('never-in-dto'), false);
});

test('server loader does not cache revoked grants or mix outreach viewing with editing', async () => {
  let grants = new Set(['preset.manage', 'outreach.view']);
  const { settingsNavigationItems } = load('settings-access', {
    './auth': { requireUser: async () => ({ id: 'staff', role: 'STAFF' }), hasPermission: async (_user, key) => grants.has(key) },
    '@/config/features': { FEATURES: features }, './settings-navigation': navigation,
  });
  assert.deepEqual(paths(await settingsNavigationItems()), ['/settings/presets', '/settings/expense-categories']);
  grants = new Set(['outreach.edit']);
  assert.deepEqual(paths(await settingsNavigationItems()), ['/settings/outreach-lists']);
  grants.clear();
  assert.equal((await settingsNavigationItems()).length, 0);
});

test('the server shell can reuse its already authenticated actor without loading private account data into navigation', async () => {
  const actor = { id: 'owner', role: 'OWNER' };
  const { settingsNavigationItems } = load('settings-access', {
    './auth': { requireUser: async () => { throw new Error('Actor already authenticated by server layout'); }, hasPermission: async user => user.role === 'OWNER' },
    '@/config/features': { FEATURES: features }, './settings-navigation': navigation,
  });
  assert.deepEqual(paths(await settingsNavigationItems(actor)), paths(settingsNavigation(all, features)));
});
