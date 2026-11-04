import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const mod = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/teacher-profile-navigation.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: mod, exports: mod.exports });
const { teacherProfileView: resolve } = mod.exports;
const owner = { own: false, canManage: true, canAssign: true, canManageLogin: true };
const own = { own: true, canManage: false, canAssign: false, canManageLogin: false };

test('old teacher links retain their exact task and focused section', () => {
  for (const [tab, task, section] of [['subjects', 'teaching', 'students'], ['trend', 'teaching', 'trend'], ['statement', 'pay', 'earnings'], ['collections', 'pay', 'collections'], ['details', 'setup', 'profile'], ['access', 'setup', 'profile'], ['rules', 'setup', 'rules']]) {
    const result = resolve({ tab }, owner);
    assert.equal(result.task, task); assert.equal(result.section, section); assert.equal(result.legacy, true);
  }
  assert.equal(resolve({ tab: 'collections' }, owner).anchor, 'teacher-collections');
  assert.equal(resolve({ tab: 'access' }, owner).anchor, 'teacher-access');
});
test('own teacher legacy pay rules remain read-only pay basis, with no Setup path', () => {
  assert.equal(resolve({ tab: 'rules' }, own).section, 'basis');
  for (const input of [{ tab: 'setup' }, { tab: 'setup', section: 'rules' }, { tab: 'details' }, { tab: 'access' }]) assert.equal(resolve(input, own), null);
  for (const tab of ['teaching', 'pay', 'subjects', 'trend', 'statement', 'collections']) assert.ok(resolve({ tab }, own));
});
test('profile, sign-in and assignment setup visibility uses independent server capabilities', () => {
  const readOnly = { ...own, own: false };
  assert.equal(resolve({ tab: 'setup' }, readOnly).section, 'rules');
  assert.equal(resolve({ tab: 'setup', section: 'profile' }, readOnly), null);
  assert.equal(resolve({ tab: 'setup', section: 'assignments' }, readOnly), null);
  assert.equal(resolve({ tab: 'access' }, readOnly), null);
  const assign = { ...readOnly, canAssign: true };
  assert.equal(resolve({ tab: 'details' }, assign).section, 'assignments');
  assert.equal(resolve({ tab: 'setup' }, assign).section, 'assignments');
  assert.equal(resolve({ tab: 'setup', section: 'profile' }, assign), null);
  const account = { ...readOnly, canManageLogin: true };
  assert.equal(resolve({ tab: 'access' }, account).section, 'profile');
  assert.equal(resolve({ tab: 'details' }, account), null);
  assert.equal(resolve({ tab: 'setup', section: 'anything' }, owner), null);
});
