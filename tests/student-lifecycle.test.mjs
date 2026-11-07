import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
function load(file) {
  const filename = resolve(import.meta.dirname, "..", file), compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, Date, Intl, Set, Map, Math, Error, require: id => load(resolve(dirname(filename), `${id.replace(/^\.\//, "")}.ts`)) });
  return compiledModule.exports;
}
const plain = v => JSON.parse(JSON.stringify(v));
const eq = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);
const l = load("src/lib/student-lifecycle.ts");
const h = load("src/lib/headcount.ts");
const a = load("src/lib/attendance.ts");
const o = load("src/lib/outstanding.ts");
const imp = load("src/lib/student-import.ts");

test("Malaysian mobile numbers in different formats share one family key", () => {
  assert.equal(l.phoneKey("+60 12-345 6789"), "0123456789");
  assert.equal(l.phoneKey("012-3456789"), "0123456789");
  assert.equal(l.phoneKey("(012) 345 6789"), "0123456789");
});

test("birth year comes from the date of birth when given, and must agree with a typed year", () => {
  eq(l.resolveBirthYear({ dateOfBirth: "2013-05-14", birthYear: "" }, 2026), { birthYear: 2013, dateOfBirth: "2013-05-14" });
  eq(l.resolveBirthYear({ birthYear: "2012" }, 2026), { birthYear: 2012, dateOfBirth: null });
  assert.equal(l.resolveBirthYear({ dateOfBirth: "2013-05-14", birthYear: "2012" }, 2026).error.field, "birthYear");
  assert.equal(l.resolveBirthYear({ dateOfBirth: "2013-02-30" }, 2026).error.field, "dateOfBirth");
  assert.equal(l.resolveBirthYear({ birthYear: "2031" }, 2026).error.field, "birthYear");
  eq(l.resolveBirthYear({}, 2026), { birthYear: null, dateOfBirth: null });
});

test("duplicate suggestions flag the same child but not siblings sharing a mobile", () => {
  const existing = [
    { id: "a", name: "Tan Wei Ming", birthYear: 2013, phoneKey: "0123456789" },
    { id: "b", name: "Tan Wei Ling", birthYear: 2015, phoneKey: "0123456789" },
    { id: "c", name: "Lim Ah Kow", birthYear: 2013, phoneKey: "0199999999" },
  ];
  const strong = l.findDuplicateStudents({ name: "tan  wei ming", birthYear: 2013, phoneKey: "0111111111" }, existing);
  assert.equal(strong[0].id, "a"); assert.equal(strong[0].strength, "strong");
  const sibling = l.findDuplicateStudents({ name: "Tan Wei Hao", birthYear: 2017, phoneKey: "0123456789" }, existing);
  assert.ok(sibling.every(m => m.strength !== "strong"), "a new sibling is never a strong duplicate");
  eq(l.findDuplicateStudents({ name: "Tan Wei Ming", birthYear: 2013, phoneKey: "0123456789" }, existing, "a"), []);
});

test("field diffs list only changed values with labels", () => {
  const d = l.diffFields({ name: "A", parentPhone: "1", notes: null }, { name: "A", parentPhone: "2", notes: "" }, { name: "Name", parentPhone: "Mobile", notes: "Notes" });
  eq(d, [{ field: "parentPhone", label: "Mobile", from: "1", to: "2" }]);
});

test("student codes continue from the highest existing code", () => {
  assert.equal(l.nextStudentCode(["S0009", "S0120", null, "X1"]), "S0121");
  assert.equal(l.nextStudentCode([]), "S0001");
});

function assignment(teacherId, studentId, start, end, opts = {}) {
  return { teacherId, teacherName: teacherId.toUpperCase(), startMonth: start, endMonth: end ?? null, enrollment: {
    id: opts.enrollmentId ?? `${studentId}-${opts.subject ?? "BM"}`, studentId, startMonth: opts.enrolStart ?? "2026-01", endMonth: opts.enrolEnd ?? null,
    student: { name: studentId, studentCode: null, status: "ACTIVE", registeredOn: opts.registeredOn ?? null },
    feePlan: { id: opts.subject ?? "BM", level: "Form 1", subject: { id: opts.subject ?? "BM", name: opts.subject ?? "BM" } } } };
}

test("headcount: start + new − left = end, from dated assignments", () => {
  const all = [
    assignment("t1", "ali", "2026-01", null),
    assignment("t1", "bala", "2026-01", "2026-03"),
    assignment("t1", "chen", "2026-03", null, { registeredOn: "2026-03-02" }),
    assignment("t1", "dina", "2026-01", "2026-03", { enrollmentId: "dina-BM" }),
    assignment("t2", "dina", "2026-03", null, { enrollmentId: "dina-BM" }),
  ];
  const m = h.movement(all, { teacherId: "t1" }, "2026-03");
  eq({ ...m }, { month: "2026-03", opening: 3, joined: 1, left: 2, closing: 2 });
  assert.equal(m.opening + m.joined - m.left, m.closing);
  const left = h.movementStudents(all, [{ studentId: "bala", toStatus: "WITHDRAWN", effectiveDate: "2026-02-20", reason: "Moved away" }], { teacherId: "t1" }, "2026-03", "left");
  eq(left.map(s => [s.studentId, s.note]), [["bala", "Withdrew from 20 Feb 2026 — Moved away"], ["dina", "Moved to T2"]]);
  const joined = h.movementStudents(all, [], { teacherId: "t2" }, "2026-03", "joined");
  assert.equal(joined[0].note, "Moved from T1");
  // History is rebuilt, not overwritten: February still shows four students.
  assert.equal(h.movement(all, { teacherId: "t1" }, "2026-02").closing, 3);
});

test("headcount: a student with two subjects counts once for the teacher, once per subject in the breakdown", () => {
  const all = [assignment("t1", "ali", "2026-01", null, { subject: "BM" }), assignment("t1", "ali", "2026-01", null, { subject: "ENG" })];
  assert.equal(h.movement(all, { teacherId: "t1" }, "2026-02").closing, 1);
  eq(h.classBreakdown(all, "t1", "2026-02").map(b => [b.subject, b.closing]), [["BM", 1], ["ENG", 1]]);
});

test("attendance rate counts present and late as attended and leaves excused out", () => {
  const s = a.attendanceSummary([{ status: "PRESENT", date: "2026-11-01" }, { status: "LATE", date: "2026-11-08" }, { status: "ABSENT", date: "2026-11-15" }, { status: "EXCUSED", date: "2026-11-22" }]);
  assert.equal(s.attended, 2); assert.equal(s.rate, 66.7); assert.equal(s.lastAttended, "2026-11-08");
  assert.equal(a.attendanceSummary([]).rate, null);
});

test("outstanding age buckets follow the service month", () => {
  assert.equal(o.ageBucket("2026-11", "2026-11"), "current");
  assert.equal(o.ageBucket("2026-10", "2026-11"), "1");
  assert.equal(o.ageBucket("2026-08", "2026-11"), "3");
  assert.equal(o.ageBucket("2025-12", "2026-11"), "long");
  assert.equal(o.ageBucket("2026-12", "2026-11"), "current");
});

test("import validation keeps unknown details blank and rejects broken rows", () => {
  const { rows, missingColumns } = imp.validateImport([
    { "Student name": "Ali", "Parent name": "Abu", "Parent mobile": "012-3456789", "Birth year": "2013", Status: "Temporary stop", "Marketing permission": "Allowed" },
    { "Student name": "Siti", "Parent name": "Aminah", "Parent mobile": "123", "Date of birth": "14/05/2012" },
    { "Student name": "Ali", "Parent name": "Abu", "Parent mobile": "+60 12-345 6789" },
    { "Student name": "Mei", "Parent name": "Ling", "Parent mobile": "0198887777", Status: "Sleeping" },
  ], 2026);
  eq(missingColumns, []);
  assert.equal(rows[0].status, "TEMPORARY_STOP"); assert.equal(rows[0].marketingStatus, "ALLOWED"); eq(rows[0].errors, []);
  assert.equal(rows[1].birthYear, 2012); assert.match(rows[1].errors[0], /9–15 digits/);
  assert.match(rows[2].errors.join(), /row 2/);
  assert.match(rows[3].errors.join(), /Unknown status/);
  eq(imp.validateImport([{ Name: "x" }], 2026).missingColumns, ["Student name", "Parent name", "Parent mobile"]);
});

test("families behind on fees count their whole balance, siblings together", () => {
  const lines = [
    { family: "0111", month: "2026-09", due: 260 }, { family: "0111", month: "2026-10", due: 260 }, // child A
    { family: "0111", month: "2026-09", due: 140 }, { family: "0111", month: "2026-11", due: 140 }, // child B
    { family: "0222", month: "2026-10", due: 300 },                                                  // only 1 month behind
    { family: "0333", month: "2026-08", due: 0 },                                                    // paid off
  ];
  const r = o.familiesBehind(lines, "2026-11");
  assert.equal(r.families, 1);
  assert.equal(r.total, 800);
  assert.equal(r.oldest, "2026-09");
  assert.equal(o.familyKey({ id: "s1", phoneKey: "" }), "s1");
  assert.equal(o.familyKey({ id: "s1", phoneKey: "0111" }), "0111");
});
