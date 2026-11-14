import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import { runInNewContext } from "node:vm";
import * as malaysiaDate from '../src/lib/malaysia-date.ts';
const nativeRequire = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const m = { exports: {} };
  const js = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  runInNewContext(js, { module: m, exports: m.exports, URLSearchParams, FormData, Date, Error, require: key => /malaysia-date$/.test(key) ? malaysiaDate : key === "@/lib/accounting" ? { postInvoice: async () => {}, postPayment: async () => {}, postAllocation: async () => {}, postStatement: async () => {}, postAdjustment: async () => {}, postSettlement: async () => {}, postHandover: async () => {}, postExpense: async () => {}, removeSource: async () => {}, SOURCES: {} } : key === "@/lib/password-policy" ? load("src/lib/password-policy.ts") : key === "@/lib/audit-log" && !(key in mocks) ? load("src/lib/audit-log.ts") : key === "@/lib/db" && !(key in mocks) ? { prisma: {} } : ["@/lib/teacher-commission", "@/lib/teacher-pay-arrangement"].includes(key) ? load(key.replace("@/", "src/") + ".ts", { "./teacher-service": mocks["@/lib/teacher-service"], "./tuition-calculation": tuition }) : key in mocks ? mocks[key] : nativeRequire(key) });
  return m.exports;
}
const tuition = load("src/lib/tuition-calculation.ts");
const calc = load("src/lib/teacher-calculation.ts", { "./tuition-calculation": tuition });
const features = { teachers: true, tuitionBilling: true, studentAccounts: true, invoicing: true, students: true, reports: true, expenses: true, outreach: true };
const registry = load("src/lib/permission-registry.ts", { "@/config/features": { FEATURES: features } });
test("staff permissions include current modules, keep teacher view dependencies, and reject owner/unknown grants", () => {
  const keys = registry.normaliseStaffPermissions(["teacher.rules.manage", "student.progress", "fee.manage", "user.manage", "arbitrary"]);
  assert.deepEqual(Array.from(keys).sort(), ["fee.manage", "student.progress", "teacher.rules.manage", "teacher.view"]);
  assert.equal(registry.normaliseStaffPermissions(["report.view"]).includes("teacher.view"), false);
  const disabled = load("src/lib/permission-registry.ts", { "@/config/features": { FEATURES: {} } });
  assert.equal(disabled.normaliseStaffPermissions(["teacher.rules.manage", "student.progress", "fee.manage"]).length, 0);
});
test("teacher action permissions are split by responsibility, rather than profile management", async () => {
  const seen = [];
  const actions = load("src/app/actions/teachers.ts", {
    "@/lib/auth": { requirePermission: async key => { seen.push(key); throw Error("denied"); } },
    "next/cache": {}, "next/navigation": {}, "@/config/feature-guards": { requireFeature() {} },
    "@/lib/forms": {}, "@/lib/tuition-calculation": tuition, "@/lib/teacher-calculation": calc,
    "@/lib/teacher-service": {}, "@/lib/date-range": {}, "@/lib/flash": {}, "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": {},
  });
  for (const [name, key] of [["saveTeacher", "teacher.manage"], ["assignTeacher", "teacher.assign"], ["endTeachingAssignment", "teacher.assign"], ["savePayArrangement", "teacher.rules.manage"], ["saveTeacherRates", "teacher.rules.manage"], ["approveTeacherStatement", "teacher.statement.manage"], ["approveTeacherStatements", "teacher.statement.manage"], ["settleTeacherStatement", "teacher.statement.manage"], ["recordTeacherHandover", "teacher.collection.manage"]]) {
    await assert.rejects(actions[name]({}, new FormData()), /denied/); assert.equal(seen.at(-1), key);
  }
});
test("school progression recognises standard/form progression and refuses to guess custom levels", () => {
  const progression = load("src/lib/student-progression.ts", { "./tuition-calculation": tuition, "./teacher-calculation": calc, "./teacher-service": {} });
  assert.equal(progression.nextSchoolLevel("Form 1"), "Form 2");
  assert.equal(progression.nextSchoolLevel("Standard 6"), "Form 1");
  assert.equal(progression.nextSchoolLevel("Standard 1"), "Standard 2");
  assert.equal(progression.nextSchoolLevel("Advanced"), null);
});
test("report period accepts only six/twelve months and filter scopes remain enforced", () => {
  const reports = load("src/lib/tuition-reports.ts", { "./db": {}, "./teacher-service": {}, "./teacher-calculation": calc, "./tuition-calculation": tuition });
  assert.equal(reports.parseReport(new URLSearchParams("kind=teachers&month=2026-10&window=12")).window, "12");
  assert.equal(reports.parseReport(new URLSearchParams("kind=enrolment&month=2026-10")).window, "6");
  assert.throws(() => reports.parseReport(new URLSearchParams("window=999")), /six- or twelve/);
  assert.throws(() => reports.parseReport(new URLSearchParams("kind=overview&teacherId=x")), /filters apply/);
});
test("export trend mirrors the report purpose and selected period", () => {
  const { reportTrend } = load("src/lib/report-trend.ts");
  const report = { chart: [{ month: "2026-10", students: 500, enrolments: 1000, teachers: 15, partial: true }] };
  const teacher = reportTrend(report, { kind: "teachers", window: "12" });
  assert.match(teacher.title, /12-month teaching/); assert.equal(teacher.rows[0][1], 15);
  assert.equal(reportTrend(report, { kind: "enrolment" }).rows[0][1], 500);
});
test("forged pay-rule rows outside a teacher’s tagged subjects are rejected before a write", async () => {
  let wrote = false, subjectScope;
  const actions = load("src/app/actions/teachers.ts", {
    "@/lib/auth": { requirePermission: async key => { assert.equal(key, "teacher.rules.manage"); return { id: "staff", role: "STAFF" }; } },
    "next/cache": { revalidatePath() {} }, "next/navigation": {}, "@/config/feature-guards": { requireFeature() {} },
    "@/lib/forms": { actionError: message => ({ status: "error", message }) }, "@/lib/tuition-calculation": tuition, "@/lib/teacher-calculation": calc,
    "@/lib/teacher-service": { assertFinanceAccess: async () => {}, assertTeacherEditable: async () => {}, serializable: async fn => fn({ feePlan: { findFirst: async ({ where }) => { subjectScope = where.subject.teachers.some.teacherId; return null; } }, teacherSubjectRate: { create: async () => { wrote = true; } } }) },
    "@/lib/date-range": {}, "@/lib/flash": {}, "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": {},
  });
  const form = new FormData(); form.set("teacherId", "bm-teacher"); form.set("effectiveMonth", "2026-10"); form.set("rates", JSON.stringify([{ feePlanId: "untagged-english", mode: "PERCENT", value: 80 }]));
  const result = await actions.saveTeacherRates({}, form);
  assert.match(result.message, /tagged subjects/); assert.equal(subjectScope, "bm-teacher"); assert.equal(wrote, false);
});
test("tag mismatch blocks a forged teaching assignment before transfers are written", async () => {
  let wrote = false;
  const actions = load("src/app/actions/teachers.ts", {
    "@/lib/auth": { requirePermission: async key => { assert.equal(key, "teacher.assign"); return { id: "staff", role: "STAFF" }; } },
    "next/cache": { revalidatePath() {} }, "next/navigation": {}, "@/config/feature-guards": { requireFeature() {} },
    "@/lib/forms": { actionError: message => ({ status: "error", message }) }, "@/lib/tuition-calculation": tuition, "@/lib/teacher-calculation": calc,
    "@/lib/teacher-service": { assertFinanceAccess: async () => {}, assertTeacherEditable: async () => {}, serializable: async fn => fn({ teacher: { findUniqueOrThrow: async () => ({ id: "teacher", startMonth: "2026-01", endMonth: null, subjectTags: [{ subjectId: "BM" }] }) }, studentEnrollment: { findMany: async () => [{ id: "english-enrolment", subjectId: "ENG", startMonth: "2026-01", endMonth: null, teachingAssignments: [] }] }, teachingAssignment: { create: async () => { wrote = true; } } }) },
    "@/lib/date-range": {}, "@/lib/flash": {}, "@/lib/teacher-code": { signInName: v => v }, "@/lib/teacher-identity": {},
  });
  const form = new FormData(); form.set("teacherId", "teacher"); form.set("month", "2026-10"); form.append("enrollmentId", "english-enrolment");
  const result = await actions.assignTeacher({}, form);
  assert.match(result.message, /not tagged/); assert.equal(wrote, false);
});
test("twelve-month print matrices retain every month and identity in readable six-month groups", () => {
  const { printableReportSections } = load("src/lib/report-trend.ts");
  const months = Array.from({length:12},(_,i)=>`2026-${String(i+1).padStart(2,'0')}`);
  const section = { title:"12-month teaching workload trend", columns:["Teacher","Subject","Form",...months], rows:[["Teacher A","BM","Form 1",...Array.from({length:12},(_,i)=>i)]] };
  const parts = printableReportSections([section]); assert.equal(parts.length,2); assert.ok(parts.every(p=>p.columns.length===9));
  assert.deepEqual(Array.from(parts[0].rows[0]).slice(0,3),["Teacher A","BM","Form 1"]);
  assert.deepEqual(Array.from(parts[1].rows[0]).slice(0,3),["Teacher A","BM","Form 1"]);
  assert.deepEqual([...parts[0].rows[0].slice(3),...parts[1].rows[0].slice(3)],Array.from({length:12},(_,i)=>i));
  assert.equal(printableReportSections([{title:"Financial totals",columns:["Month","RM"],rows:[["2026-10",100]]}]).length,1);
});

test("staff presets only name real, non-admin permissions", () => {
  const keys = new Set(registry.ALL_PERMISSIONS.filter(p => !p.adminOnly).map(p => p.key));
  for (const preset of registry.STAFF_PRESETS) for (const key of preset.keys) assert.ok(keys.has(key), `${preset.key}: ${key}`);
  const frontDesk = registry.STAFF_PRESETS.find(p => p.key === "front-desk");
  assert.ok(frontDesk.keys.includes("account.manage") && frontDesk.keys.includes("student.outstanding.view"));
});
