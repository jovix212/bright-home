import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
function load(file) {
  const filename = resolve(import.meta.dirname, "..", file), compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, Date, Intl, Set, Math, Error, require: id => load(resolve(dirname(filename), `${id}.ts`)) }); return compiledModule.exports;
}
const c = load("src/lib/teacher-calculation.ts");
function teacher() {
  return { id: "teacher", name: "Teacher", startMonth: "2026-09", endMonth: null,
    payArrangements: [{ effectiveMonth: "2026-09", mode: "COMMISSION", salary: 0 }],
    subjectRates: [{ feePlanId: "BM", effectiveMonth: "2026-09", mode: "PERCENT", value: 80 }, { feePlanId: "ENG", effectiveMonth: "2026-09", mode: "FIXED", value: 25 }],
    assignments: ["BM", "ENG"].map(id => ({ startMonth: "2026-09", endMonth: null, enrollment: { id, studentId: "ali", student: { name: "Ali" }, startMonth: "2026-10", endMonth: null, feePlan: { id, level: "Form 1", subject: { name: id }, rates: [{ effectiveMonth: "2026-09", amount: 100 }] } } })) };
}
test("commissions use normal subject fees and count a multi-subject student once", () => {
  const calc = c.calculateTeacher(teacher(), "2026-10");
  assert.equal(calc.gross, 105); assert.equal(calc.students, 1); assert.equal(calc.enrolments, 2); assert.equal(calc.issues.length, 0);
  // Payment status and discounted invoice amounts are deliberately absent from the calculation input.
});
test("dated fees, commission rules and teacher transfers preserve earlier months", () => {
  const t = teacher(); t.subjectRates.push({ feePlanId: "BM", effectiveMonth: "2026-11", mode: "PERCENT", value: 70 });
  t.assignments[0].enrollment.feePlan.rates.push({ effectiveMonth: "2026-11", amount: 120 });
  assert.equal(c.calculateTeacher(t, "2026-10").gross, 105);
  assert.equal(c.calculateTeacher(t, "2026-11").gross, 109);
  t.assignments[0].endMonth = "2026-11"; assert.equal(c.calculateTeacher(t, "2026-11").gross, 25);
  assert.equal(c.calculateTeacher(t, "2026-09").students, 0);
});
test("salary replaces commission while subject counts remain available", () => {
  const t = teacher(); t.payArrangements.push({ effectiveMonth: "2026-11", mode: "SALARY", salary: 3000 }); t.subjectRates = [];
  assert.equal(c.calculateTeacher(t, "2026-11").gross, 3000); assert.equal(c.calculateTeacher(t, "2026-11").enrolments, 2);
  assert.equal(c.calculateTeacher(t, "2026-11").issues.length, 0); assert.ok(c.calculateTeacher(t, "2026-10").issues.length);
});
test("missing fees, rules and overlapping assignments are actionable setup errors", () => {
  const t = teacher(); t.subjectRates = []; t.assignments[0].enrollment.feePlan.rates = [];
  assert.ok(c.calculateTeacher(t, "2026-10").issues.some(s => /subject fee/.test(s)));
  t.assignments.push(t.assignments[0]); assert.ok(c.calculateTeacher(t, "2026-10").issues.some(s => /Duplicate/.test(s)));
});
test("teacher employment and enrolment end boundaries are exclusive", () => {
  const t = teacher(); t.endMonth = "2026-11";
  assert.equal(c.calculateTeacher(t, "2026-11").mode, "INACTIVE"); assert.equal(c.calculateTeacher(t, "2026-11").gross, 0);
  t.endMonth = null; t.assignments.forEach(a => { a.enrollment.endMonth = "2026-11"; }); assert.equal(c.calculateTeacher(t, "2026-11").students, 0);
});
test("oldest service month allocation supports partial payments and surplus credit", () => {
  const rows = [{ id: "oct", due: 100, month: "2026-10", issueDate: "2026-10-01" }, { id: "sep", due: 100, month: "2026-09", issueDate: "2026-10-02" }];
  assert.equal(JSON.stringify(c.suggestOldest(150, rows)), JSON.stringify([{ invoiceId: "sep", amount: 100 }, { invoiceId: "oct", amount: 50 }]));
  assert.equal(c.suggestOldest(250, rows).reduce((s, a) => s + a.amount, 0), 200);
  assert.equal(c.suggestOldest(0, rows).reduce((s, a) => s + a.amount, 0), 0);
});
test("legacy paid records remain settled; partial allocations retain the actual debt", () => {
  assert.equal(c.invoiceBalance({ status: "PAID", items: [{ amount: 100 }], allocations: [] }).due, 0);
  const b = c.invoiceBalance({ status: "SENT", items: [{ amount: 100 }], allocations: [{ amount: 40 }] }); assert.equal(b.due, 60); assert.equal(b.paid, 40);
});
test("only retained funds can offset earnings; excess stays due from the teacher", () => {
  assert.equal(c.settlementAmounts(300, 500, 300).paidAmount, 0); assert.equal(c.settlementAmounts(300, 500, 300).remainingHeld, 200);
  assert.equal(c.settlementAmounts(300, 100, 100).paidAmount, 200);
  assert.throws(() => c.settlementAmounts(300, 100, 101)); assert.throws(() => c.settlementAmounts(300, 500, 301));
});
test("money and commission bounds reject malformed or hidden fractional amounts", () => {
  for (const n of [-1, NaN, Infinity, 1.001, 100000001]) assert.throws(() => c.money(n));
  assert.throws(() => c.earning(100, "PERCENT", 101)); assert.throws(() => c.earning(100, "OTHER", 10));
  assert.equal(c.earning(99.99, "PERCENT", 80), 79.99); assert.equal(c.money(-10, true), -10);
});
test("backdated teacher handovers cannot spend later receipts or consume later reconciled funds", () => {
  const events = [{ date: "2026-01-01", amount: 100 }, { date: "2026-03-01", amount: -100 }, { date: "2026-04-01", amount: 100 }];
  assert.equal(c.retainedAllowance(events, "2026-02-01"), 0);
  assert.equal(c.retainedAllowance(events, "2026-04-01"), 100);
  assert.equal(c.retainedAllowance(events, "2025-12-01"), 0);
});
test("zero or unavailable comparison bases never produce false percentages", () => {
  assert.equal(c.delta(10, null).percent, null); assert.equal(c.delta(10, 0).percent, null); assert.equal(c.delta(80, 100).percent, -20);
  assert.equal(c.shiftMonth("2026-01", -1), "2025-12"); assert.throws(() => c.shiftMonth("2026-13", 1));
});
