import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import crypto from "node:crypto";

function load(file) {
  const filename = resolve(import.meta.dirname, "..", file), compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, require: id => {
    if (id === "node:crypto") return { default: crypto };
    if (id === "./db") return { prisma: new Proxy({}, { get() { throw new Error("Database access forbidden in pure projection tests"); } }) };
    return load(resolve(dirname(filename), `${id}.ts`));
  } });
  return compiledModule.exports;
}
const { resolveEarningsPeriods } = load("src/lib/teacher-earnings-overview.ts");
const plain = value => JSON.parse(JSON.stringify(value));
const { buildTeacherEarningsOverview } = load("src/lib/teacher-earnings-overview.ts");
const { teacherMonth } = load("src/lib/teacher-service.ts");
const { calculateTeacher } = load("src/lib/teacher-calculation.ts");
function salary(id = "salary", amount = 2000) {
  return { id, name: id, startMonth: "2026-01", endMonth: null, statements: [],
    payArrangements: [{ effectiveMonth: "2026-01", mode: "SALARY", salary: amount }],
    assignments: [], subjectRates: [], privateNotes: "Must not leave server" };
}
const overview = (teachers, input = { view: "year", year: 2026 }, today = "2026-11") =>
  plain(buildTeacherEarningsOverview(teachers, input, today, teacherMonth));

test("calendar year stays Jan–Dec while future months stay outside elapsed totals", () => {
  const result = plain(resolveEarningsPeriods({ view: "year", year: 2026 }, "2026-11"));
  assert.equal(result.months.length, 12);
  assert.equal(result.months[0], "2026-01");
  assert.equal(result.months[11], "2026-12");
  assert.equal(result.elapsedMonths.length, 11);
  assert.equal(result.elapsedMonths.at(-1), "2026-11");
  assert.deepEqual(result.futureMonths, ["2026-12"]);
});

test("single-month view distinguishes past/current from future without inventing amounts", () => {
  for (const month of ["2026-10", "2026-11"]) {
    const result = plain(resolveEarningsPeriods({ view: "month", month }, "2026-11"));
    assert.deepEqual(result.months, [month]);
    assert.deepEqual(result.elapsedMonths, [month]);
    assert.deepEqual(result.futureMonths, []);
  }
  assert.deepEqual(plain(resolveEarningsPeriods({ view: "month", month: "2026-12" }, "2026-11").elapsedMonths), []);
});

test("explicit current month handles year rollover and wholly future years", () => {
  assert.equal(resolveEarningsPeriods({ view: "year", year: 2026 }, "2027-01").elapsedMonths.length, 12);
  assert.equal(resolveEarningsPeriods({ view: "year", year: 2027 }, "2026-12").elapsedMonths.length, 0);
  assert.equal(resolveEarningsPeriods({ view: "year", year: 1900 }, "1900-01").months[0], "1900-01");
  assert.equal(resolveEarningsPeriods({ view: "year", year: 9999 }, "2026-11").months.at(-1), "9999-12");
});

test("invalid route values and invalid injected current month fail closed", () => {
  for (const input of [null, [], {}, { view: "weekly" }, ...["2026", 2026.5, NaN, Infinity, 1899, 10000].map(year => ({ view: "year", year })), ...["2026-00", "2026-13", "2026-1", "1899-12", "2026-01-01", 202601].map(month => ({ view: "month", month }))]) {
    assert.throws(() => resolveEarningsPeriods(input, "2026-11"));
  }
  assert.throws(() => resolveEarningsPeriods({ view: "year", year: 2026 }, "2026-13"));
});

test("salary without students, current preview, and totals reconcile across month and year", () => {
  const teacher = salary();
  const year = overview([teacher]);
  assert.equal(year.totals.amount, 22000);
  assert.equal(year.totals.previewSubtotal, 22000);
  assert.equal(year.rows[0].cells[10].periodState, "CURRENT");
  assert.equal(year.rows[0].cells[11].earnings, null);
  for (let i = 0; i < 12; i++) {
    const month = overview([teacher], { view: "month", month: year.months[i] });
    assert.equal(month.rows[0].cells[0].earnings, year.rows[0].cells[i].earnings);
    assert.equal(month.totals.amount, year.monthTotals[i].amount);
  }
  assert.equal(JSON.stringify(year).includes("Must not leave server"), false);
});

test("approved snapshots and explicit adjustments win; settlement does not reduce earnings", () => {
  const teacher = salary();
  const snapshot = { ...calculateTeacher(teacher, "2026-01"), gross: 1500 };
  teacher.statements.push({ month: "2026-01", snapshot, adjustments: [{ amount: -100 }], settlement: { paidAmount: 1000, offsetAmount: 400 } });
  teacher.payArrangements[0].salary = 9000;
  teacher.startMonth = "2026-02";
  const result = overview([teacher], { view: "month", month: "2026-01" });
  assert.equal(result.rows[0].cells[0].earnings, 1400);
  assert.equal(result.rows[0].cells[0].basis, "APPROVED");
  assert.equal(result.rows[0].cells[0].settled, true);
  assert.equal(result.totals.approvedSubtotal, 1400);
});

test("former teachers, exclusive end month, valid zero and incomplete totals stay distinct", () => {
  const former = { ...salary("former"), endMonth: "2026-03" };
  const zero = salary("zero", 0);
  const incomplete = { ...salary("missing"), payArrangements: [] };
  const result = overview([zero, incomplete, former]);
  const row = result.rows.find(r => r.teacherId === "former");
  assert.equal(row.totals.amount, 4000);
  assert.equal(row.cells[2].periodState, "OUTSIDE_TEACHING_PERIOD");
  assert.equal(row.cells[2].earnings, null);
  assert.equal(result.rows.find(r => r.teacherId === "zero").totals.amount, 0);
  assert.equal(result.rows.find(r => r.teacherId === "missing").cells[0].basis, "INCOMPLETE");
  assert.equal(result.totals.amount, null);
  assert.equal(result.totals.knownSubtotal, 4000);
  assert.equal(result.monthTotals[0].complete, false);
});

test("future approved amounts stay visible but outside elapsed totals; no history is not zero", () => {
  const teacher = salary();
  teacher.statements.push({ month: "2026-12", snapshot: { ...calculateTeacher(teacher, "2026-12"), gross: 4500 }, adjustments: [], settlement: null });
  const result = overview([teacher]);
  assert.equal(result.rows[0].cells[11].earnings, 4500);
  assert.equal(result.rows[0].cells[11].periodState, "FUTURE");
  assert.equal(result.totals.amount, 22000);
  assert.equal(result.monthTotals[11].amount, null);
  assert.equal(overview([teacher], { view: "year", year: 2027 }).totals.amount, null);
  assert.equal(overview([]).totals.amount, null);
  assert.equal(overview([{ ...salary(), startMonth: "2027-01" }]).rows.length, 0);
});

test("dated commission then salary uses the existing remuneration engine", () => {
  const teacher = salary();
  teacher.payArrangements = [{ effectiveMonth: "2026-01", mode: "COMMISSION", salary: 0 }, { effectiveMonth: "2026-03", mode: "SALARY", salary: 2000 }];
  teacher.subjectRates = [{ feePlanId: "bm", effectiveMonth: "2026-01", mode: "PERCENT", value: 80 }];
  teacher.assignments = [{ startMonth: "2026-01", endMonth: null, enrollment: {
    id: "enrolment", studentId: "student", student: { name: "Student" }, startMonth: "2026-01", endMonth: null,
    feePlan: { id: "bm", level: "Form 1", subject: { name: "BM" }, rates: [{ effectiveMonth: "2026-01", amount: 100 }] },
  } }];
  const result = overview([teacher]);
  assert.equal(result.rows[0].cells[0].earnings, 80);
  assert.equal(result.rows[0].cells[2].earnings, 2000);
  assert.equal(result.totals.amount, 18160);
});

test("scope duplicates and invalid numeric snapshot amounts fail safely", () => {
  assert.throws(() => overview([salary(), salary()]), /Duplicate teacher/);
  const teacher = salary();
  teacher.statements.push({ month: "2026-01", snapshot: { ...calculateTeacher(teacher, "2026-01"), gross: NaN }, adjustments: [], settlement: null });
  const result = overview([teacher], { view: "month", month: "2026-01" });
  assert.equal(result.rows[0].cells[0].earnings, null);
  assert.equal(result.totals.complete, false);
});

test("persisted JSON cannot coerce missing, textual or fractional approved earnings into a complete amount", () => {
  for (const gross of [null, "1500", undefined, true, 0.001, Infinity]) {
    const teacher = salary();
    teacher.statements.push({ month: "2026-01", gross: 2000,
      snapshot: { ...calculateTeacher(teacher, "2026-01"), gross }, adjustments: [], settlement: null });
    const result = overview([teacher], { view: "month", month: "2026-01" });
    const cell = result.rows[0].cells[0];
    assert.equal(cell.earnings, null);
    assert.equal(cell.basis, "INCOMPLETE");
    assert.match(cell.issues[0], /snapshot is invalid/);
    assert.equal(result.totals.amount, null);
    assert.equal(result.totals.knownSubtotal, 0);
    assert.equal(result.totals.complete, false);
  }
  for (const snapshot of [null, [], {}, { gross: 1500 }, { gross: 1500, issues: null }]) {
    const teacher = salary();
    teacher.statements.push({ month: "2026-01", snapshot, adjustments: [], settlement: null });
    assert.equal(overview([teacher], { view: "month", month: "2026-01" }).totals.complete, false);
  }
  const zero = salary();
  zero.statements.push({ month: "2026-01", snapshot: { ...calculateTeacher(zero, "2026-01"), gross: 0 }, adjustments: [], settlement: null });
  assert.equal(overview([zero], { view: "month", month: "2026-01" }).totals.amount, 0);
});

test("included ranges describe applicable elapsed cells rather than the whole selected calendar", () => {
  const former = { ...salary("former"), endMonth: "2026-03" };
  const future = { ...salary("future"), startMonth: "2026-12" };
  const result = overview([former, future]);
  assert.deepEqual(result.rows.find(row => row.teacherId === "former").totals.includedPeriodRange, { from: "2026-01", to: "2026-02" });
  assert.equal(result.rows.find(row => row.teacherId === "future").totals.includedPeriodRange, null);
  assert.deepEqual(result.totals.includedPeriodRange, { from: "2026-01", to: "2026-02" });
  assert.equal(result.monthTotals[2].includedPeriodRange, null);
  assert.equal(overview([]).totals.includedPeriodRange, null);
  const late = { ...salary("late"), startMonth: "2026-08" };
  assert.deepEqual(overview([late]).rows[0].totals.includedPeriodRange, { from: "2026-08", to: "2026-11" });
});
