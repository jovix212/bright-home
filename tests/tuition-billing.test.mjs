import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");
function load(file, mocks = {}) {
  const filename = resolve(root, file); const compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, Buffer, URL, Date, Error, console, process: { env: {} },
    require: id => id in mocks ? mocks[id] : id.startsWith("@/") ? load(`src/${id.slice(2)}.ts`, mocks) : id.startsWith(".") ? load(resolve(dirname(filename), `${id}.ts`), mocks) : require(id),
  }, { filename }); return compiledModule.exports;
}
const calc = load("src/lib/tuition-calculation.ts");
test("monthly roster follows start/end dates and re-enrolment gaps", () => {
  const rows = [
    { id: "october", enrollments: [{ startMonth: "2026-10", endMonth: null }] },
    { id: "september-only", enrollments: [{ startMonth: "2026-09", endMonth: "2026-10" }] },
    { id: "returns-november", enrollments: [{ startMonth: "2026-09", endMonth: "2026-10" }, { startMonth: "2026-11", endMonth: null }] },
    { id: "unassigned", enrollments: [] },
  ];
  const ids = month => Array.from(calc.studentsForBillingMonth(rows, month), s => s.id);
  assert.deepEqual(ids("2026-08"), []);
  assert.deepEqual(ids("2026-09"), ["september-only", "returns-november"]);
  assert.deepEqual(ids("2026-10"), ["october"]);
  assert.deepEqual(ids("2026-11"), ["october", "returns-november"]);
  assert.deepEqual(ids("2026-13"), []);
});
test("monthly roster retains issued history when enrolment dates later change", () => {
  const rows = [{ id: "history", enrollments: [{ startMonth: "2026-10", endMonth: null }], invoicedMonths: ["2026-09"] }];
  assert.equal(calc.studentsForBillingMonth(rows, "2026-09").length, 1);
  assert.equal(calc.studentsForBillingMonth(rows, "2026-08").length, 0);
});
test("invoice and receipt month uses the service period even when issued in another month", () => {
  const { formatBillingMonth } = load("src/lib/format.ts");
  const issued = new Date("2026-10-15T00:00:00+08:00");
  assert.equal(formatBillingMonth("2026-11", issued), "November 2026");
  assert.equal(formatBillingMonth("2027-01", issued), "January 2027");
  assert.equal(formatBillingMonth(null, issued), "October 2026");
});
test("month validation and enrolment boundaries preserve service periods", () => {
  for (const v of ["2026-00", "2026-13", "2026-10-01", "26-10", "0000-01"]) assert.equal(calc.validMonth(v), false);
  assert.equal(calc.eligibleMonth("2026-09", "2026-11", "2026-09"), true);
  assert.equal(calc.eligibleMonth("2026-09", "2026-11", "2026-11"), false);
  assert.equal(calc.monthsOverlap("2026-09", "2026-11", "2026-11", null), false);
  assert.equal(calc.monthsOverlap("2026-09", null, "2026-11", null), true);
});
test("future rates do not change old months; amounts round per line", () => {
  const rates = [{ effectiveMonth: "2026-09", amount: 60 }, { effectiveMonth: "2026-11", amount: 75 }];
  assert.equal(calc.effectiveRate(rates, "2026-10").amount, 60);
  assert.equal(calc.effectiveRate(rates, "2026-11").amount, 75);
  assert.equal(calc.effectiveRate(rates, "2026-08"), undefined);
  assert.equal(calc.lineAmount(1.235, 2), 2.47);
  for (const [price, qty] of [[Infinity, 1], [-1, 1], [1, 0], [NaN, 1]]) assert.throws(() => calc.lineAmount(price, qty));
});
function enrollment(id, amount, subjectId = id) {
  return { id, subjectId, startMonth: "2026-09", endMonth: null, feePlan: {
    id: `plan-${id}`, subjectId, label: id, active: true, subject: { active: true },
    rates: [{ id: `rate-${id}`, effectiveMonth: "2026-09", amount }],
  } };
}
function fixture() {
  const students = {
    ali: { id: "ali", name: "Ali", active: true, enrollments: [enrollment("BM", 60), enrollment("ENG", 70), enrollment("Chinese", 80)] },
    other: { id: "other", name: "Other", active: true, enrollments: [enrollment("BM", 60)] },
  };
  const invoices = []; let creates = 0;
  const db = { student: { findUnique: async ({ where }) => students[where.id] },
    studentPayment: { findMany: async () => [] },
    user: { findUnique: async () => ({ id: "owner", role: "OWNER", active: true }) },
    orgSettings: { update: async () => ({ invoiceCounter: invoices.length + 1 }) },
    invoice: { findFirst: async ({ where }) => invoices.find(i => i.studentId === where.studentId && i.billingMonth === where.billingMonth),
      create: async ({ data }) => { creates++; const invoice = { ...data, id: `invoice-${creates}` }; invoices.push(invoice); return invoice; } },
  };
  const prisma = { ...db, $transaction: async (fn, options) => { assert.equal(options.isolationLevel, "Serializable"); return fn(db); } };
  const lib = load("src/lib/tuition-billing.ts", { "./db": { prisma } });
  return { lib, db, prisma, students, invoices, get creates() { return creates; } };
}
const input = { studentId: "ali", month: "2026-10", extras: [{ description: "Materials", unitPrice: 10, quantity: 1 }], issueDate: new Date("2026-10-01"), dueDate: null, notes: null, userId: "owner" };
test("October enrolments cannot be billed in September", async () => {
  const f = fixture();
  f.students.ali.enrollments.forEach(e => { e.startMonth = "2026-10"; });
  await assert.rejects(f.lib.resolveMonthly("ali", "2026-09"), /No subjects this month/);
  await assert.rejects(f.lib.issueMonthly({ ...input, month: "2026-09", fingerprint: "stale" }), /No subjects this month/);
  assert.equal(f.creates, 0);
  assert.equal((await f.lib.resolveMonthly("ali", "2026-10")).total, 210);
});
test("whole-month preview matches the single-student preview and can still be issued", async () => {
  const f = fixture();
  f.db.student.findMany = async ({ where }) => Object.values(f.students).filter(st => where.id.in.includes(st.id) && st.active);
  f.db.invoice.findMany = async ({ where }) => f.invoices.filter(i => where.studentId.in.includes(i.studentId) && i.billingMonth === where.billingMonth).map(i => ({ id: i.id, studentId: i.studentId }));
  f.students.broken = { id: "broken", name: "Broken", active: true, enrollments: [enrollment("BM", 60), enrollment("BM2", 50, "BM")] };
  const batch = await f.lib.previewMonthlyBatch(["ali", "other", "broken"], "2026-10");
  const single = await f.lib.resolveMonthly("ali", "2026-10");
  const ali = batch.find(p => p.studentId === "ali");
  assert.equal(ali.fingerprint, single.fingerprint);
  assert.equal(ali.total, 210);
  assert.match(batch.find(p => p.studentId === "broken").error, /same subject twice/i);
  await f.lib.issueMonthly({ ...input, fingerprint: ali.fingerprint });
  assert.equal(f.creates, 1);
  const after = await f.lib.previewMonthlyBatch(["ali"], "2026-10");
  assert.equal(after[0].existingId, "invoice-1");
});
test("personalised previews use each student's enrolled subjects", async () => {
  const { lib } = fixture();
  assert.equal((await lib.resolveMonthly("ali", "2026-10")).total, 210);
  assert.equal((await lib.resolveMonthly("other", "2026-10")).total, 60);
});
test("one monthly invoice snapshots subject fees and extras; retry adds no second charge", async () => {
  const f = fixture(); const preview = await f.lib.resolveMonthly("ali", "2026-10");
  const first = await f.lib.issueMonthly({ ...input, fingerprint: preview.fingerprint });
  assert.equal(first.existing, false); assert.equal(f.invoices[0].status, "SENT");
  assert.equal(f.invoices[0].items.create.reduce((sum, l) => sum + l.amount, 0), 220);
  f.students.ali.enrollments[0].feePlan.rates[0].amount = 999;
  const second = await f.lib.issueMonthly({ ...input, fingerprint: preview.fingerprint });
  assert.equal(second.id, first.id); assert.equal(second.existing, true); assert.equal(f.creates, 1);
  assert.equal(f.invoices[0].items.create.find(l => l.enrollmentId === "BM").amount, 60);
});
test("stale preview and conflicting enrolments cannot create charges", async () => {
  const f = fixture(); const preview = await f.lib.resolveMonthly("ali", "2026-10");
  f.students.ali.enrollments[0].feePlan.rates[0].amount = 65;
  await assert.rejects(f.lib.issueMonthly({ ...input, fingerprint: preview.fingerprint }), /Preview again/);
  assert.equal(f.creates, 0);
  f.students.ali.enrollments.push(enrollment("second-BM", 65, "BM"));
  await assert.rejects(f.lib.resolveMonthly("ali", "2026-10"), /same subject twice/i);
});
test("serialization conflicts retry and a uniqueness collision returns the winning invoice", async () => {
  const f = fixture(); const preview = await f.lib.resolveMonthly("ali", "2026-10");
  let attempts = 0;
  f.prisma.$transaction = async fn => {
    if (++attempts === 1) throw Object.assign(new Error("serialization"), { code: "P2034" });
    return fn(f.db);
  };
  const issued = await f.lib.issueMonthly({ ...input, fingerprint: preview.fingerprint });
  assert.equal(attempts, 2); assert.equal(f.creates, 1);
  f.prisma.$transaction = async () => { throw Object.assign(new Error("duplicate"), { code: "P2002" }); };
  const collision = await f.lib.issueMonthly({ ...input, fingerprint: preview.fingerprint });
  assert.equal(collision.id, issued.id); assert.equal(collision.existing, true); assert.equal(f.creates, 1);
});
test("missing rates and inactive catalogue entries are errors, not zero-priced invoices", async () => {
  const f = fixture(); f.students.ali.enrollments[0].feePlan.rates = [];
  await assert.rejects(f.lib.resolveMonthly("ali", "2026-10"), /No fee set/);
  f.students.ali.enrollments[0].feePlan.active = false;
  await assert.rejects(f.lib.resolveMonthly("ali", "2026-10"), /switched off/);
});
test("revoked teacher assignment is checked within invoice transaction", async () => {
  const f = fixture(); const preview = await f.lib.resolveMonthly("ali", "2026-10");
  f.db.user.findUnique = async () => ({ id: "teacher", role: "TEACHER", active: true });
  f.db.userPermission = { findMany: async () => [{ permission: { key: "invoice.monthly.create" } }, { permission: { key: "invoice.misc.add" } }] };
  f.db.studentBillingAccess = { findFirst: async () => null };
  await assert.rejects(f.lib.issueMonthly({ ...input, fingerprint: preview.fingerprint }), /no longer assigned/);
  assert.equal(f.creates, 0);
});
test("teacher permissions do not inherit staff grants or arbitrary individual permissions", async () => {
  const auth = load("src/lib/auth.ts", {
    "./db": { prisma: { userPermission: { findMany: async () => [{ permission: { key: "invoice.monthly.create" } }, { permission: { key: "user.manage" } }] }, rolePermission: { findMany: async () => { throw new Error("Staff permissions must not be read for a teacher"); } } } },
    "next/headers": {}, "@/config/features": { FEATURES: { tuitionBilling: true } },
  });
  assert.deepEqual(Array.from(await auth.getPermissionsForUser({ id: "teacher", role: "TEACHER" })), ["invoice.monthly.create"]);
  assert.equal(await auth.hasPermission({ id: "teacher", role: "TEACHER" }, "user.manage"), false);
});
test("teacher scope requires both a grant and assigned-student predicate", async () => {
  let grant = true;
  const access = load("src/lib/billing-access.ts", { "./auth": { hasPermission: async () => grant }, "./db": {}, "@/config/features": { FEATURES: { tuitionBilling: true } }, "next/navigation": { notFound() { throw new Error("NOT_FOUND"); } } });
  const scope = await access.studentBillingScope({ id: "teacher", role: "TEACHER" });
  assert.equal(scope.billingTeachers.some.userId, "teacher");
  grant = false; await assert.rejects(access.studentBillingScope({ id: "teacher", role: "TEACHER" }), /NOT_FOUND/);
});

test("matrix saves append future rates and refuse rewriting a saved month", async () => {
  const rates = [{ id: "old-rate", feePlanId: "plan", effectiveMonth: "2026-09", amount: 60 }];
  const db = { $queryRaw: async () => [{ id: "BM" }], subject: { findUnique: async () => ({ id: "BM", name: "Bahasa Melayu", active: true }) },
    feePlan: { findMany: async () => [{ id: "plan" }] }, feePlanRate: {
      findUnique: async ({ where }) => rates.find(r => r.effectiveMonth === where.feePlanId_effectiveMonth.effectiveMonth),
      findMany: async () => rates.slice(),
      create: async ({ data }) => rates.push(data),
    },
  };
  const actions = load("src/app/actions/fee-plans.ts", { "@/lib/db": { prisma: { $transaction: async fn => fn(db) } },
    "@/lib/auth": { requirePermission: async key => { assert.equal(key, "fee.manage"); return { id: "owner", role: "OWNER" }; } }, "@/config/feature-guards": { requireFeature() {} }, "next/cache": { revalidatePath() {} },
  });
  const cell = { subjectId: "BM", level: "Form 1", amount: 75 };
  const refused = await actions.saveFeeMatrix({ month: "2026-09", mode: "", cells: [cell] });
  assert.match(refused.error, /new effective month/); assert.equal(rates[0].amount, 60); assert.equal(rates.length, 1);
  const saved = await actions.saveFeeMatrix({ month: "2026-11", mode: "", cells: [cell] });
  assert.equal(saved.error, undefined); assert.equal(rates.length, 2); assert.equal(rates[0].amount, 60); assert.equal(rates[1].amount, 75);
});

test("a batch preserves issued results when billing access is revoked before the next student", async () => {
  let checks = 0; let issues = 0; const scheduled = [];
  const actions = load("src/app/actions/monthly-invoices.ts", {
    "@/lib/auth": { requirePermission: async () => { if (++checks >= 3) throw new Error("NEXT_REDIRECT"); return { id: "teacher", role: "TEACHER" }; }, hasPermission: async () => false },
    "@/config/feature-guards": { requireFeature() {} }, "@/lib/billing-access": { requireStudentBillingAccess: async () => {} },
    "@/lib/tuition-billing": { issueMonthly: async () => { issues++; return { id: "issued-first", existing: false }; } }, "next/cache": { revalidatePath() {} },
    "next/server": { after: fn => scheduled.push(fn) }, "@/config/features": { FEATURES: { announcements: true } },
    "@/lib/announcements": { announceMonthIfComplete: async () => {} }, "@/lib/request-origin": { requestOrigin: async () => "https://centre.example" },
  });
  const result = await actions.issueMonthlyInvoices({ month: "2026-10", issueDate: "2026-10-01", dueDate: "", notes: "", students: [{ studentId: "first", fingerprint: "a", extras: [] }, { studentId: "second", fingerprint: "b", extras: [] }] });
  assert.equal(result[0].invoiceId, "issued-first"); assert.match(result[1].error, /Billing access changed/); assert.equal(issues, 1);
  // A newly issued invoice schedules the once-a-month Telegram check after the response.
  assert.equal(scheduled.length, 1);
});

test("subject editing changes future plan labels without touching stored invoice prices", async () => {
  const subjectWrites = []; const labelWrites = [];
  const others = [{ name: "Mathematics", code: "MATH", active: true }];
  const db = { subject: { findUnique: async () => ({ name: "Bahasa Melayu", code: "BM" }), findMany: async () => others, update: async input => subjectWrites.push(input) }, feePlan: {
    findMany: async () => [{ id: "BM-F1", level: "Form 1" }, { id: "BM-F2", level: "Form 2" }],
    update: async input => labelWrites.push(input),
  } };
  const actions = load("src/app/actions/fee-plans.ts", { "@/lib/db": { prisma: { $transaction: async fn => fn(db) } },
    "@/lib/auth": { requirePermission: async key => { assert.equal(key, "fee.manage"); return { id: "owner", role: "OWNER" }; } }, "@/config/feature-guards": { requireFeature() {} }, "next/cache": { revalidatePath() {} },
  });
  const result = await actions.updateSubject({ id: "BM", name: "Malay Language", code: "MALAY" });
  assert.equal(result.error, undefined); assert.equal(subjectWrites[0].where.id, "BM");
  assert.equal(subjectWrites[0].data.code, "MALAY"); assert.equal(labelWrites[0].data.label, "Malay Language · Form 1");
  assert.equal(labelWrites[1].data.label, "Malay Language · Form 2");
  // Renaming onto another subject's name (any case or spacing) is refused and writes nothing.
  const clash = await actions.updateSubject({ id: "BM", name: " mathematics ", code: "BM" });
  assert.match(clash.error, /A subject named Mathematics already exists \(code MATH\)/);
  assert.equal(subjectWrites.length, 1);
});
