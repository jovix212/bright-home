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
function fixture({ role = "STAFF", allowed = true, revoked = false, approved = false, activePlan = true } = {}) {
  let saved = [], writes = 0;
  const checks = [];
  const tx = {
    feePlan: { findFirst: async ({ where }) => activePlan && where.id === "english-form1" && where.active && where.subject.active && where.subject.teachers.some.teacherId === "teacher-a" ? { id: where.id } : null },
    teacherSubjectRate: {
      findUnique: async ({ where: { teacherId_feePlanId_effectiveMonth: key } }) => saved.find(r => r.teacherId === key.teacherId && r.feePlanId === key.feePlanId && r.effectiveMonth === key.effectiveMonth) ?? null,
      create: async ({ data }) => { writes++; saved.push({ ...data }); },
    },
  };
  const service = {
    assertFinanceAccess: async (_tx, actor, capability) => { checks.push([actor, capability]); if (revoked) throw new Error("Your finance permission changed."); },
    assertTeacherEditable: async (_tx, teacher, month) => { checks.push([teacher, month]); if (approved) throw new Error("This change affects an approved statement."); },
    // Mimic the enclosing transaction's rollback, including a later row failure.
    serializable: async fn => { const before = saved.map(r => ({ ...r })); try { return await fn(tx); } catch (e) { saved = before; throw e; } },
  };
  const commission = load("src/lib/teacher-commission.ts", { "./teacher-service": service });
  const actions = load("src/app/actions/teachers.ts", {
    "next/cache": { revalidatePath() {} }, "next/navigation": { redirect() { throw new Error("Unexpected redirect"); } },
    "@/lib/auth": { requireUser: async () => ({ id: "actor-a", role }), hasPermission: async (_u, key) => { checks.push(key); return allowed; }, requirePermission: async key => { checks.push(key); if (!allowed) throw new Error("Denied"); return { id: "actor-a", role }; } },
    "@/config/feature-guards": { requireFeature() {} }, "@/lib/forms": { actionError: message => ({ status: "error", message }) },
    "@/lib/tuition-calculation": { validMonth: s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s) },
    "@/lib/teacher-calculation": { money: n => { if (Math.abs(n * 100 - Math.round(n * 100)) > 0.00001) throw new Error("Invalid sen"); return n; } },
    "@/lib/teacher-service": service, "@/lib/date-range": {}, "@/lib/flash": { setFlash: async () => {} },
    "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": {}, "@/lib/teacher-pay-arrangement": {}, "@/lib/teacher-commission": commission,
  });
  function form(rates = [{ feePlanId: "english-form1", mode: "PERCENT", value: 40 }], effectiveMonth = "2026-11") {
    const f = new FormData(); Object.entries({ teacherId: "teacher-a", effectiveMonth, rates: JSON.stringify(rates) }).forEach(([k, v]) => f.set(k, v)); return f;
  }
  return { actions, form, checks, get saved() { return saved; }, get writes() { return writes; } };
}
test("full setup and recovery share one dated writer; replay does not duplicate or replace", async () => {
  const f = fixture();
  assert.equal((await f.actions.saveTeacherRates({ status: "idle" }, f.form())).status, "idle");
  const replay = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form());
  assert.equal(replay.status, "success"); assert.equal(replay.result.teacherId, "teacher-a");
  assert.equal(f.saved.length, 1); assert.equal(f.writes, 1);
  const conflict = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form([{ feePlanId: "english-form1", mode: "FIXED", value: 30 }]));
  assert.equal(conflict.status, "error"); assert.match(conflict.message, /different rule/); assert.equal(f.saved[0].value, 40);
});
test("later effective month preserves the earlier rule and fixed amounts including zero", async () => {
  const f = fixture();
  await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form());
  const result = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form([{ feePlanId: "english-form1", mode: "FIXED", value: 0 }], "2026-12"));
  assert.equal(result.status, "success"); assert.equal(f.saved.length, 2); assert.equal(f.saved[0].value, 40); assert.equal(f.saved[1].value, 0);
});
test("assignment/profile permission does not confer rule access; teacher role cannot write", async () => {
  for (const options of [{ allowed: false }, { role: "TEACHER" }]) {
    const f = fixture(options), result = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error"); assert.match(result.message, /pay-rule permission/); assert.equal(f.writes, 0);
  }
});
test("transaction revocation and approved statements reject recovery before any write", async () => {
  for (const options of [{ revoked: true }, { approved: true }]) {
    const f = fixture(options), result = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error"); assert.match(result.message, /permission changed|approved statement/); assert.equal(f.writes, 0);
    assert.deepEqual(f.checks.slice(0, 2), ["teacher.rules.manage", ["actor-a", "teacher.rules.manage"]]);
  }
});
test("empty, duplicate, malformed money/month and over-100 percentage are rejected", async () => {
  const base = { feePlanId: "english-form1", mode: "PERCENT", value: 40 };
  for (const [rates, month] of [[[], "2026-11"], [[base, base], "2026-11"], [[{ ...base, value: 100.01 }], "2026-11"], [[{ ...base, value: 1.001 }], "2026-11"], [[base], "2026-13"]]) {
    const f = fixture(), result = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form(rates, month));
    assert.equal(result.status, "error"); assert.equal(f.writes, 0);
  }
});
test("inactive/untagged targets and later invalid rows cannot leave partial saved rules", async () => {
  const f = fixture(), result = await f.actions.saveTeacherRatesInPlace({ status: "idle" }, f.form([
    { feePlanId: "english-form1", mode: "PERCENT", value: 40 }, { feePlanId: "forged-plan", mode: "FIXED", value: 10 },
  ]));
  assert.equal(result.status, "error"); assert.match(result.message, /active fee/); assert.equal(f.saved.length, 0);
  const inactive = fixture({ activePlan: false });
  assert.equal((await inactive.actions.saveTeacherRatesInPlace({ status: "idle" }, inactive.form())).status, "error"); assert.equal(inactive.writes, 0);
});
