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
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, FormData, require: id => id in mocks ? mocks[id] : id === "@/lib/accounting" ? { postInvoice: async () => {}, postPayment: async () => {}, postAllocation: async () => {}, postStatement: async () => {}, postAdjustment: async () => {}, postSettlement: async () => {}, postHandover: async () => {}, postExpense: async () => {}, removeSource: async () => {}, SOURCES: {} } : id === "@/lib/password-policy" ? load("src/lib/password-policy.ts", {}) : id === "@/lib/audit-log" ? load("src/lib/audit-log.ts", {}) : id === "@/lib/db" ? { prisma: {} } : require(id) });
  return compiledModule.exports;
}
function userActions(target, profile = null) {
  let writes = 0;
  const actions = load("src/app/actions/users.ts", {
    "next/cache": { revalidatePath() {} },
    "@/lib/permission-registry": { normaliseStaffPermissions: keys => keys, DEFAULT_PERMISSIONS: [] },
    "@/lib/flash": { setFlash: async () => {} },
    "@/config/features": { FEATURES: { teachers: true } },
    "@/lib/db": { prisma: { user: { findUnique: async () => target, create: async () => { writes++; }, delete: async () => { writes++; } }, teacher: { findUnique: async () => profile }, $transaction: async () => { writes++; } } },
    "@/lib/auth": { requirePermission: async () => ({ id: "owner", role: "OWNER" }), hashPassword: async () => "hash" },
    "@/lib/forms": { actionError: message => ({ status: "error", message }), toFieldErrors: () => ({ status: "error" }) },
  });
  return { actions, get writes() { return writes; } };
}
const form = data => { const f = new FormData(); Object.entries(data).forEach(([k,v]) => f.set(k,v)); return f; };
test("Users cannot create a second disconnected teacher identity", async () => {
  const f = userActions(null);
  const result = await f.actions.createUser({}, form({ name: "Teacher", email: "teacher@test.local", password: "password123", role: "TEACHER" }));
  assert.match(result.message, /Teachers/); assert.equal(f.writes, 0);
});
test("Users cannot change teacher identity, role or access through a stale form", async () => {
  for (const role of ["TEACHER", "STAFF", "OWNER"]) {
    const f = userActions({ id: "teacher", role: "TEACHER" });
    const result = await f.actions.updateUser({}, form({ id: "teacher", name: "Renamed", role, active: "false", password: "" }));
    assert.match(result.message, /Manage this teacher/); assert.equal(f.writes, 0);
  }
});
test("Users cannot convert another role into an incomplete teacher account", async () => {
  const f = userActions({ id: "staff", role: "STAFF" });
  const result = await f.actions.updateUser({}, form({ id: "staff", name: "Teacher", role: "TEACHER", active: "true", password: "" }));
  assert.match(result.message, /Teachers/); assert.equal(f.writes, 0);
});
test("a legacy role mismatch cannot bypass teacher identity protection", async () => {
  const f = userActions({ id: "staff", role: "STAFF" }, { id: "teacher-profile" });
  const result = await f.actions.updateUser({}, form({ id: "staff", name: "Changed", role: "STAFF", active: "true", password: "" }));
  assert.match(result.message, /Manage this teacher/); assert.equal(f.writes, 0);
});
test("teacher account deletion gives a deliberate history-preservation error before database deletion", async () => {
  const f = userActions({ id: "teacher", role: "TEACHER" });
  await assert.rejects(f.actions.deleteUser(form({ id: "teacher" })), /retained for teaching and payroll history/); assert.equal(f.writes, 0);
});
function teacherActions() {
  const calls = [], redirected = new Error("redirect"), identity = {};
  const actions = load("src/app/actions/teachers.ts", {
    "next/cache": { revalidatePath() {} }, "next/navigation": { redirect: url => { calls.push(url); throw redirected; } },
    "@/lib/auth": { requirePermission: async key => { calls.push(key); return { id: "owner", role: "OWNER" }; }, hashPassword: async value => `hashed:${value}` },
    "@/config/feature-guards": { requireFeature() {} },
    "@/lib/forms": { actionError: message => ({ status: "error", message }) },
    "@/lib/tuition-calculation": { validMonth: v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v) },
    "@/lib/teacher-calculation": { money: v => v, currentMonth: () => "2026-10" },
    "@/lib/teacher-service": { serializable: async fn => fn({}) },
    "@/lib/date-range": { isValidDateInput: () => true },
    "@/lib/teacher-pay-arrangement": {}, "@/lib/teacher-commission": {},
    "@/lib/flash": { setFlash: async () => {} },
    "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": { saveTeacherIdentity: async (_tx, actor, input) => { Object.assign(identity, { actor, input }); return "saved-profile"; }, saveTeacherSignIn: async () => {} },
  });
  return { actions, calls, redirected, identity };
}
const teacherInput = { id: "", name: "Teacher", startMonth: "2026-11", endMonth: "", notes: "", mode: "COMMISSION", salary: "0", reportMonth: "2026-10" };
test("combined setup hashes the password and creates the identity before redirecting to its first teaching month", async () => {
  const f = teacherActions();
  await assert.rejects(f.actions.saveTeacher({}, form({ ...teacherInput, enableLogin: "yes", email: " Teacher@Test.Local ", password: "sample-password-1" })), e => e === f.redirected);
  assert.deepEqual(Array.from(f.calls), ["teacher.manage", "user.manage", "/teachers/saved-profile?month=2026-11&tab=details"]);
  assert.equal(f.identity.input.login.password, "hashed:sample-password-1");
  assert.equal(f.identity.input.login.email, "teacher@test.local");
});
test("saving teacher details preserves the selected reporting month", async () => {
  const f = teacherActions();
  await assert.rejects(f.actions.saveTeacher({}, form({ ...teacherInput, id: "saved-profile", startMonth: "2026-09" })), e => e === f.redirected);
  assert.equal(f.calls.at(-1), "/teachers/saved-profile?month=2026-10&tab=details");
  assert.equal(f.identity.input.login, undefined);
});
test("a stale manual-link form cannot reassign a teacher's account", async () => {
  const f = teacherActions();
  const result = await f.actions.saveTeacher({}, form({ ...teacherInput, id: "saved-profile", userId: "other-teacher" }));
  assert.match(result.message, /Reload/); assert.equal(f.identity.input, undefined);
});
