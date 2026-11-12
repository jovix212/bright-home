import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const read = f => readFileSync(resolve(root, f), 'utf8');

test('a family payment above what is owed keeps the extra as credit on one named child', () => {
  const lib = read('src/lib/student-accounts.ts');
  const fn = lib.slice(lib.indexOf('export async function recordFamilyPayment'));
  assert.match(fn, /const extra = roundMoney\(Math\.max\(0, input\.amount - owed\)\)/, 'extra is what exceeds the family debt');
  assert.match(fn, /students\.length === 1 \? students\[0\]\.id : input\.creditStudentId/, 'one child is implied; several need a choice');
  assert.match(fn, /students\.some\(s => s\.id === creditStudentId\)/, 'the credit child must belong to this family');
  assert.match(fn, /suggestOldest\(roundMoney\(input\.amount - extra\), open\)/, 'only the owed part is allocated to invoices');
  assert.doesNotMatch(fn, /more than the family owes \(\$\{auditMoney\(owed\)\}\)\. To keep extra/, 'the old refusal is gone');
});

test('the Counter form accepts more than is owed and asks whose credit it is', () => {
  const form = read('src/components/counter/CounterPayment.tsx');
  assert.doesNotMatch(form, /max=\{owes\}/, 'no upper limit on the amount field');
  assert.match(form, /name="creditStudentId"/, 'the chosen child is submitted');
  assert.match(read('src/app/actions/counter.ts'), /creditStudentId: data\.creditStudentId \|\| null/, 'and passed to the payment');
});
