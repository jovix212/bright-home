import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";
const require = createRequire(import.meta.url);
function load(file, mocks) {
  const compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(resolve(import.meta.dirname, "..", file), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, FormData, Error, require: id => id in mocks ? mocks[id] : id === "@/lib/accounting" ? { postInvoice: async () => {}, postPayment: async () => {}, postAllocation: async () => {}, postStatement: async () => {}, postAdjustment: async () => {}, postSettlement: async () => {}, postHandover: async () => {}, postExpense: async () => {}, removeSource: async () => {}, SOURCES: {} } : id === "@/lib/password-policy" ? load("src/lib/password-policy.ts", {}) : id === "@/lib/audit-log" ? load("src/lib/audit-log.ts", {}) : id === "@/lib/db" ? { prisma: {} } : require(id) });
  return compiledModule.exports;
}
function fixture({ role = "STAFF", allowed = true, revoked = false, approved = false, endMonth = null, missingTeacher = false } = {}) {
  const saved = [{ teacherId: "teacher-a", effectiveMonth: "2026-09", mode: "COMMISSION", salary: 0 }], checks = [];
  let writes = 0;
  const tx = {
    teacher: { findUniqueOrThrow: async () => { if (missingTeacher) throw new Error("Teacher not found."); return { id: "teacher-a", startMonth: "2026-09", endMonth }; } },
    teacherPayArrangement: {
      findUnique: async ({ where: { teacherId_effectiveMonth: key } }) => saved.find(r => r.teacherId === key.teacherId && r.effectiveMonth === key.effectiveMonth) ?? null,
      create: async ({ data }) => { writes++; saved.push({ ...data }); },
    },
  };
  const tuition = { validMonth: s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s), eligibleMonth: (start, end, month) => start <= month && (!end || month < end) };
  const service = {
    serializable: async fn => fn(tx),
    assertFinanceAccess: async (_tx, actor, capability) => { checks.push([actor, capability]); if (revoked) throw new Error("Your finance permission changed."); },
    assertTeacherEditable: async (_tx, teacherId, month) => { checks.push([teacherId, month]); if (approved) throw new Error("This change affects an approved statement."); },
  };
  const pay = load("src/lib/teacher-pay-arrangement.ts", { "./teacher-service": service, "./tuition-calculation": tuition });
  const actions = load("src/app/actions/teachers.ts", {
    "next/cache": { revalidatePath() {} }, "next/navigation": { redirect() { throw new Error("Unexpected redirect"); } },
    "@/lib/auth": { requireUser: async () => ({ id: "actor-a", role }), hasPermission: async (_u, key) => { checks.push(key); return allowed; }, requirePermission: async key => { checks.push(key); if (!allowed) throw new Error("Denied"); return { id: "actor-a", role }; } },
    "@/config/feature-guards": { requireFeature() {} }, "@/lib/forms": { actionError: message => ({ status: "error", message }) },
    "@/lib/tuition-calculation": tuition,
    "@/lib/teacher-calculation": { money: n => { if (Math.abs(n * 100 - Math.round(n * 100)) > 0.00001) throw new Error("Invalid sen"); return n; } },
    "@/lib/teacher-service": service, "@/lib/date-range": {}, "@/lib/flash": { setFlash: async () => {} },
    "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": {}, "@/lib/teacher-commission": {}, "@/lib/teacher-pay-arrangement": pay,
  });
  function form(overrides = {}) { const f = new FormData(); Object.entries({ teacherId: "teacher-a", effectiveMonth: "2026-12", mode: "SALARY", salary: "2000", ...overrides }).forEach(([k, v]) => f.set(k, v)); return f; }
  return { actions, form, checks, saved, get writes() { return writes; } };
}
test("profile and recovery share dated arrangement persistence with safe identical replay", async () => {
  const f = fixture();
  assert.equal((await f.actions.savePayArrangement({ status: "idle" }, f.form())).status, "idle");
  const replay = await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form());
  assert.equal(replay.status, "success"); assert.equal(replay.result.effectiveMonth, "2026-12"); assert.equal(f.writes, 1);
  assert.equal(f.saved.length, 2); assert.equal(f.saved[0].mode, "COMMISSION"); assert.equal(f.saved[1].salary, 2000);
});
test("different same-month structure or salary cannot replace history", async () => {
  const f = fixture();
  await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form());
  for (const overrides of [{ salary: "2001" }, { mode: "COMMISSION" }]) {
    const result = await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form(overrides));
    assert.equal(result.status, "error"); assert.match(result.message, /different pay arrangement/);
  }
  assert.equal(f.writes, 1); assert.equal(f.saved[1].salary, 2000);
});
test("commission normalizes ignored salary to zero; replay and zero salary retain existing semantics", async () => {
  const f = fixture();
  assert.equal((await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form({ effectiveMonth: "2026-09", mode: "COMMISSION", salary: "999" }))).status, "success");
  assert.equal(f.writes, 0);
  assert.equal((await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form({ salary: "0" }))).status, "success"); assert.equal(f.saved[1].salary, 0);
});
test("assignment/profile permission alone and teacher role cannot set pay arrangement", async () => {
  for (const options of [{ allowed: false }, { role: "TEACHER" }]) {
    const f = fixture(options), result = await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error"); assert.match(result.message, /pay-rule permission/); assert.equal(f.writes, 0);
  }
});
test("fresh transaction revocation and approved-period guard reject before writing", async () => {
  for (const options of [{ revoked: true }, { approved: true }]) {
    const f = fixture(options), result = await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error"); assert.match(result.message, /permission changed|approved statement/); assert.equal(f.writes, 0);
    assert.deepEqual(f.checks.slice(0, 2), ["teacher.rules.manage", ["actor-a", "teacher.rules.manage"]]);
  }
});
test("employment start/end bounds and deleted teacher remain guarded", async () => {
  for (const [options, overrides] of [[{}, { effectiveMonth: "2026-08" }], [{ endMonth: "2026-12" }, {}], [{ missingTeacher: true }, {}]]) {
    const f = fixture(options), result = await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form(overrides));
    assert.equal(result.status, "error"); assert.match(result.message, /employment period|not found/); assert.equal(f.writes, 0);
  }
});
test("explicit structure, valid month and bounded sen amount are required", async () => {
  for (const overrides of [{ mode: "" }, { mode: "ATTENDANCE" }, { salary: "-1" }, { salary: "1.001" }, { salary: "100000001" }, { salary: "NaN" }, { effectiveMonth: "2026-13" }]) {
    const f = fixture(), result = await f.actions.savePayArrangementInPlace({ status: "idle" }, f.form(overrides));
    assert.equal(result.status, "error"); assert.equal(f.writes, 0);
  }
});
