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

function fixture({ role = "STAFF", permitted = true, revokedInTransaction = false, startMonth = "2026-09", endMonth = null } = {}) {
  const tags = new Set(["math", "science-added-by-other-staff"]), writes = [], checks = [];
  const tx = {
    teacher: { findUniqueOrThrow: async ({ where }) => {
      if (where.id !== "teacher-a") throw new Error("Teacher not found.");
      return { id: "teacher-a", startMonth, endMonth, subjectTags: [...tags].map(subjectId => ({ subjectId })) };
    } },
    subject: { findMany: async ({ where }) => where.id.in.filter(id => ["math", "science-added-by-other-staff", "english"].includes(id)).map(id => ({ id })) },
    teachingAssignment: { findFirst: async () => null },
    teacherSubject: {
      deleteMany: async ({ where }) => { writes.push("tag-update"); for (const tag of tags) if (!where.subjectId.notIn.includes(tag)) tags.delete(tag); },
      createMany: async ({ data }) => { for (const row of data) tags.add(row.subjectId); },
    },
  };
  const calculation = { currentMonth: () => "2026-11" };
  const tuition = { validMonth: value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value), eligibleMonth: (start, end, month) => start <= month && (!end || end > month) };
  const service = {
    serializable: async fn => fn(tx),
    assertFinanceAccess: async (_tx, actor, key) => { checks.push([actor, key]); if (revokedInTransaction) throw new Error("Your finance permission changed."); },
  };
  const subjects = load("src/lib/teacher-subjects.ts", { "./teacher-calculation": calculation });
  const identity = load("src/lib/teacher-identity.ts", { "./teacher-subjects": subjects, "./teacher-service": service, "./tuition-calculation": tuition, "./teacher-code": load("src/lib/teacher-code.ts", {}) });
  const actions = load("src/app/actions/teachers.ts", {
    "next/cache": { revalidatePath() {} }, "next/navigation": { redirect() { throw new Error("Unexpected redirect"); } },
    "@/lib/auth": { requireUser: async () => ({ id: "staff-a", role }), hasPermission: async (_user, key) => { checks.push(key); return permitted; } },
    "@/config/feature-guards": { requireFeature() {} }, "@/lib/forms": { actionError: message => ({ status: "error", message }) },
    "@/lib/tuition-calculation": tuition, "@/lib/teacher-calculation": calculation, "@/lib/teacher-service": service,
    "@/lib/date-range": {}, "@/lib/flash": {}, "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": identity,
    "@/lib/teacher-pay-arrangement": {}, "@/lib/teacher-commission": {},
  });
  function form(subjectIds = ["math", "english"], overrides = {}) {
    const result = new FormData();
    Object.entries({ teacherId: "teacher-a", month: "2026-11", ...overrides }).forEach(([key, value]) => result.set(key, value));
    subjectIds.forEach(subjectId => result.append("subjectId", subjectId));
    return result;
  }
  return { actions, form, tags, writes, checks };
}

test("assignment recovery adds subjects without replacing a newer staff tag or changing identity", async () => {
  const f = fixture();
  const result = await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form());
  assert.equal(result.status, "success");
  assert.equal(result.result.teacherId, "teacher-a");
  assert.deepEqual([...f.tags].sort(), ["english", "math", "science-added-by-other-staff"]);
  assert.deepEqual(Array.from(result.result.subjectIds).sort(), [...f.tags].sort());
  assert.deepEqual(f.checks, ["teacher.manage", ["staff-a", "teacher.manage"]]);
  // No teacher/user/payroll/assignment writer exists in the transaction fixture.
});

test("replaying subject recovery adds no duplicate capabilities", async () => {
  const f = fixture();
  await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form());
  const replay = await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form());
  assert.equal(replay.status, "success");
  assert.equal(f.tags.size, 3);
});

test("empty recovery explains the next step without a write", async () => {
  const f = fixture();
  const result = await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form([]));
  assert.equal(result.status, "error"); assert.equal(result.message, "Choose at least one teaching subject."); assert.equal(f.writes.length, 0);
});

test("assignment permission alone and own-teacher role cannot update teaching subjects", async () => {
  for (const options of [{ permitted: false }, { role: "TEACHER" }]) {
    const f = fixture(options);
    const result = await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form());
    assert.equal(result.status, "error");
    assert.match(result.message, /profile permission/);
    assert.equal(f.writes.length, 0);
  }
});

test("permission revocation is checked again inside the write transaction", async () => {
  const f = fixture({ revokedInTransaction: true });
  const result = await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form());
  assert.equal(result.status, "error"); assert.match(result.message, /permission changed/); assert.equal(f.writes.length, 0);
});

test("invalid subjects, deleted teachers and inactive-period requests retain an error without writes", async () => {
  for (const [options, ids, overrides] of [
    [{}, ["missing-subject"], {}], [{}, ["english"], { teacherId: "deleted-teacher" }],
    [{ endMonth: "2026-11" }, ["english"], {}], [{ startMonth: "2026-12" }, ["english"], {}],
    [{}, ["english"], { month: "2026-13" }],
  ]) {
    const f = fixture(options);
    const result = await f.actions.addTeacherSubjectsInPlace({ status: "idle" }, f.form(ids, overrides));
    assert.equal(result.status, "error"); assert.equal(f.writes.length, 0);
  }
});
