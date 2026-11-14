import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

/** Transpiles a src/lib module; its only allowed dependency here is the pure student rules file. */
function load(file, deps = {}) {
  const mod = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/lib/${file}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: mod, exports: mod.exports, require: key => { assert.ok(key in deps, `Unexpected dependency: ${key}`); return deps[key]; } });
  return mod.exports;
}
const students = load('student-lifecycle');
const lifecycles = load('lifecycles', { './student-lifecycle': students });

const { INVOICE, INVOICE_START, CLASS, ANNOUNCEMENT, ANNOUNCEMENT_START, REGISTRATION, REGISTRATION_START, canMove, invoiceStatusFor, studentMoveProblem } = lifecycles;
const root = fileURLToPath(new URL('..', import.meta.url));

test('invoice: drafts are issued, payments decide paid or unpaid, only a hand-marked paid invoice reopens', () => {
  assert.ok(canMove(INVOICE.issue, 'DRAFT'));
  assert.ok(!canMove(INVOICE.issue, 'SENT') && !canMove(INVOICE.issue, 'PAID'), 'an issued or paid invoice is never issued again');
  assert.ok(canMove(INVOICE.reopenToDraft, 'PAID'));
  assert.ok(!canMove(INVOICE.reopenToDraft, 'SENT') && !canMove(INVOICE.reopenToDraft, 'DRAFT'), 'only a paid invoice goes back to draft');
  assert.ok(!canMove(INVOICE.markPaidByHand, 'PAID'));
  assert.equal(INVOICE_START.manual, 'DRAFT');
  assert.equal(INVOICE_START.monthly, 'SENT');
  assert.equal(INVOICE_START.opening, 'SENT');
  assert.equal(invoiceStatusFor(0), 'PAID');
  assert.equal(invoiceStatusFor(0.01), 'SENT');
});

test('class: cancel only a held class, restore only a cancelled one', () => {
  assert.ok(canMove(CLASS.cancel, 'HELD') && !canMove(CLASS.cancel, 'CANCELLED'));
  assert.ok(canMove(CLASS.restore, 'CANCELLED') && !canMove(CLASS.restore, 'HELD'));
});

test('announcement: settles only while sending; retries a failed post', () => {
  assert.equal(ANNOUNCEMENT_START, 'SENDING');
  assert.ok(canMove(ANNOUNCEMENT.delivered, 'SENDING') && !canMove(ANNOUNCEMENT.delivered, 'FAILED'));
  assert.ok(canMove(ANNOUNCEMENT.failed, 'SENDING') && !canMove(ANNOUNCEMENT.failed, 'SENT'));
  assert.ok(canMove(ANNOUNCEMENT.retry, 'FAILED') && !canMove(ANNOUNCEMENT.retry, 'SENT'), 'a sent post is never re-sent');
});

test('registration: only a waiting registration is approved or declined, and never twice', () => {
  assert.equal(REGISTRATION_START, 'PENDING');
  assert.ok(canMove(REGISTRATION.approve, 'PENDING') && canMove(REGISTRATION.decline, 'PENDING'));
  for (const done of ['APPROVED', 'DECLINED']) assert.ok(!canMove(REGISTRATION.approve, done) && !canMove(REGISTRATION.decline, done), `${done} never moves again`);
});

test('student: any status may follow another, except the same one, or "never attended" after attending', () => {
  for (const from of Array.from(students.STUDENT_STATUSES)) for (const to of Array.from(students.STUDENT_STATUSES)) {
    const problem = studentMoveProblem(from, to, false);
    assert.equal(problem === null, from !== to, `${from} → ${to} before attending`);
  }
  assert.match(studentMoveProblem('ACTIVE', 'NEW', true), /attended classes/);
  assert.match(studentMoveProblem('ACTIVE', 'NEVER_ATTENDED', true), /attended classes/);
  assert.equal(studentMoveProblem('NEW', 'ACTIVE', true), null);
  assert.equal(studentMoveProblem('WITHDRAWN', 'ACTIVE', true), null, 'a student who left can come back');
  assert.match(studentMoveProblem('ACTIVE', 'ACTIVE', false), /already active/);
  assert.equal(studentMoveProblem('ACTIVE', 'SOMETHING', false), 'Choose a status.');
});

// ── Enforcement: lifecycle statuses are written only through src/lib/lifecycles.ts ──
const STATES = [...Array.from(lifecycles.INVOICE_STATES), ...Array.from(lifecycles.CLASS_STATES), ...Array.from(lifecycles.ANNOUNCEMENT_STATES), ...Array.from(lifecycles.REGISTRATION_STATES)];
const literal = new RegExp(`\\bstatus:\\s*[^,}\\n]*["'](${STATES.join('|')})["']`);

function files(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'generated' ? [] : files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}
/** The whole value of every `data:` property (what a create or update writes), ternaries included. */
function dataBlocks(source) {
  const blocks = [];
  for (const match of source.matchAll(/(?<![\w$.])data:/g)) {
    const i = match.index;
    let depth = 0, j = i + 'data:'.length;
    for (; j < source.length; j++) {
      const c = source[j];
      if ('({['.includes(c)) depth++;
      else if (')}]'.includes(c)) { if (depth === 0) break; depth--; }
      else if (c === ',' && depth === 0) break;
    }
    blocks.push({ text: source.slice(i, j), line: source.slice(0, i).split('\n').length });
  }
  return blocks;
}

test('no code writes an invoice, class, announcement or registration status as a bare string', () => {
  const scanned = [...files(join(root, 'src')), join(root, 'scripts/migration-load.ts')]
    .filter(f => !f.endsWith('src/lib/lifecycles.ts'));
  const offenders = scanned.flatMap(file => dataBlocks(readFileSync(file, 'utf8'))
    .filter(b => literal.test(b.text))
    .map(b => `${relative(root, file)}:${b.line}  ${b.text.match(literal)[0]}`));
  assert.deepEqual(offenders, [], `Write these through the moves in src/lib/lifecycles.ts:\n${offenders.join('\n')}`);
});
