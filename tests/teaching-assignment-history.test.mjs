import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as malaysiaDate from '../src/lib/malaysia-date.ts';
const require = createRequire(import.meta.url);
function load(file, mocks) {
  const compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(resolve(import.meta.dirname, "..", file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, FormData, Error, require: id => /malaysia-date$/.test(id) ? malaysiaDate : id in mocks ? mocks[id] : id === "@/lib/accounting" ? { postInvoice: async () => {}, postPayment: async () => {}, postAllocation: async () => {}, postStatement: async () => {}, postAdjustment: async () => {}, postSettlement: async () => {}, postHandover: async () => {}, postExpense: async () => {}, removeSource: async () => {}, SOURCES: {} } : id === "@/lib/password-policy" ? load("src/lib/password-policy.ts", {}) : id === "@/lib/audit-log" ? load("src/lib/audit-log.ts", {}) : id === "@/lib/db" ? { prisma: {} } : require(id) });
  return compiledModule.exports;
}
function fixture({ role = "STAFF", permitted = true, revoked = false, active = true, approved = false, endMonth = null, feature = true } = {}) {
  const record = { id: "assignment-a", teacherId: "teacher-a", enrollmentId: "enrolment-a", startMonth: "2026-09", endMonth }, writes = [], checks = [];
  const tx = {
    user: { findUnique: async () => ({ id: "actor-a", role, active }) },
    rolePermission: { findFirst: async ({ where }) => { checks.push(where.permission.key); return revoked ? null : { id: "permission-a" }; } },
    teacherStatement: { findFirst: async ({ where }) => { checks.push({ teacherId: where.teacherId, fromMonth: where.month.gte }); return approved && where.teacherId === "teacher-a" && where.month.gte <= "2026-11" ? { id: "approved-november" } : null; } },
    teachingAssignment: {
      findUniqueOrThrow: async ({ where }) => { if (where.id !== record.id) throw new Error("Assignment not found."); return { ...record }; },
      update: async ({ where, data }) => { writes.push({ id: where.id, ...data }); Object.assign(record, data); },
    },
  };
  const service = load("src/lib/teacher-service.ts", {
    "./db": { prisma: { $transaction: async (fn, options) => { assert.equal(options.isolationLevel, "Serializable"); return fn(tx); } } }, "./teacher-calculation": {},
  });
  const actions = load("src/app/actions/teachers.ts", {
    "next/cache": { revalidatePath() {} }, "next/navigation": { redirect() { throw new Error("Unexpected redirect"); } },
    "@/lib/auth": { requireUser: async () => ({ id: "actor-a", role }), hasPermission: async (_user, key) => { checks.push(key); return permitted; }, requirePermission: async key => { checks.push(key); if (!permitted) throw new Error("Denied"); return { id: "actor-a", role }; } },
    "@/config/feature-guards": { requireFeature() { if (!feature) throw new Error("Teachers feature is unavailable."); } },
    "@/lib/forms": { actionError: message => ({ status: "error", message }) },
    "@/lib/tuition-calculation": { validMonth: value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value) }, "@/lib/teacher-calculation": {},
    "@/lib/teacher-service": service, "@/lib/date-range": {}, "@/lib/flash": {},
    "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": {}, "@/lib/teacher-commission": {}, "@/lib/teacher-pay-arrangement": {},
  });
  function form(overrides = {}) { const f = new FormData(); Object.entries({ id: record.id, endMonth: "2027-01", ...overrides }).forEach(([key, value]) => f.set(key, value)); return f; }
  return { actions, form, record, writes, checks };
}
test("legacy and contextual end-month entries share the guarded write and minimal result", async () => {
  const f = fixture();
  assert.equal((await f.actions.endTeachingAssignment({ status: "idle" }, f.form())).status, "idle");
  const replay = await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form());
  assert.equal(replay.status, "success");
  assert.deepEqual(Object.keys(replay.result).sort(), ["assignmentId", "endMonth"]);
  assert.equal(replay.result.assignmentId, "assignment-a"); assert.equal(replay.result.endMonth, "2027-01");
  assert.equal(f.record.teacherId, "teacher-a"); assert.equal(f.record.enrollmentId, "enrolment-a"); assert.equal(f.record.startMonth, "2026-09");
  assert.ok(f.writes.every(row => row.id === "assignment-a" && row.endMonth === "2027-01"));
});
test("assignment permission is independent of teacher profile/pay permissions; teachers cannot write", async () => {
  for (const options of [{ permitted: false }, { role: "TEACHER" }]) {
    const f = fixture(options), result = await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error"); assert.match(result.message, /assignment permission/); assert.equal(f.writes.length, 0);
  }
});
test("disabled actor and revoked permission are checked inside the actual transaction service", async () => {
  for (const options of [{ active: false }, { revoked: true }]) {
    const f = fixture(options), result = await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error"); assert.match(result.message, /finance staff|permission changed/); assert.equal(f.writes.length, 0);
  }
});
test("approved teacher history uses the stored teacher identity and blocks affected periods", async () => {
  const f = fixture({ approved: true });
  const rejected = await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form({ endMonth: "2026-10", teacherId: "forged-other-teacher" }));
  assert.equal(rejected.status, "error"); assert.match(rejected.message, /approved statement/); assert.equal(f.writes.length, 0);
  assert.ok(f.checks.some(check => check.teacherId === "teacher-a" && check.fromMonth === "2026-10"));
  assert.equal((await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form())).status, "success");
  assert.equal(f.record.endMonth, "2027-01");
});
test("end month stays exclusive and cannot extend an existing boundary", async () => {
  for (const endMonth of ["2026-08", "2026-09", "2027-03"]) {
    const f = fixture({ endMonth: "2027-02" }), result = await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form({ endMonth }));
    assert.equal(result.status, "error"); assert.match(result.message, /after the first month/); assert.equal(f.writes.length, 0);
  }
  const f = fixture({ endMonth: "2027-02" });
  assert.equal((await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form())).status, "success"); assert.equal(f.record.endMonth, "2027-01");
});
test("invalid month, deleted target and disabled module fail without changing history", async () => {
  for (const [options, overrides] of [[{}, { endMonth: "2026-13" }], [{}, { id: "deleted-assignment" }], [{ feature: false }, {}]]) {
    const f = fixture(options), result = await f.actions.endTeachingAssignmentInPlace({ status: "idle" }, f.form(overrides));
    assert.equal(result.status, "error"); assert.equal(f.writes.length, 0); assert.equal(f.record.endMonth, null);
  }
});
