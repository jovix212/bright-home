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
  const filename = resolve(root, file);
  const compiledModule = { exports: {} };
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  runInNewContext(code, {
    module: compiledModule,
    exports: compiledModule.exports,
    Buffer,
    URL,
    URLSearchParams,
    Date,
    FormData,
    Request,
    Response,
    process: { env: { OUTREACH_INBOUND_SECRET: "test-secret", SESSION_SECRET: "test-session-secret" } },
    console,
    require: (id) => {
      if (id in mocks) return mocks[id];
      if (id.startsWith("@/")) return load(`src/${id.slice(2)}.ts`, mocks);
      if (id.startsWith(".")) return load(resolve(dirname(filename), `${id}.ts`), mocks);
      return require(id);
    },
  }, { filename });
  return compiledModule.exports;
}

function form(values) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    for (const entry of Array.isArray(value) ? value : [value]) data.append(key, entry);
  }
  return data;
}

function actionMocks(prisma) {
  return {
    "@/lib/db": { prisma },
    "@/lib/student-accounts": { applyAvailableStudentCredit: async () => 0 },
    "@/lib/remarks": { markRemarksRead: async () => {} },
    "@/lib/menu-counts": { forgetMenuCounts() {} },
    "@/lib/teacher-service": { serializable: async fn => fn(prisma), assertFinanceAccess: async () => {} },
    "@/lib/auth": { requirePermission: async () => ({ id: "staff" }) },
    "@/config/feature-guards": { requireFeature() {}, featureDisabledResponse: () => null },
    "@/lib/flash": { setFlash: async () => {} },
    "next/cache": { revalidatePath() {} },
    "next/navigation": { redirect() { throw new Error("REDIRECT"); } },
  };
}

// In-memory student store for the student actions (profile, status, audit).
function studentStore(initial = {}) {
  const rows = new Map(Object.entries(initial).map(([id, r]) => [id, { id, birthYear: null, registeredOn: "2026-01-01", status: "ACTIVE", active: true, ...r }]));
  const log = { updates: [], creates: [], events: [], audits: [] };
  const prisma = {
    student: {
      findUnique: async ({ where }) => rows.get(where.id) ?? null,
      findUniqueOrThrow: async ({ where }) => { const r = rows.get(where.id); if (!r) throw new Error("missing"); return r; },
      findMany: async () => [],
      update: async ({ where, data }) => { log.updates.push(data); const r = { ...rows.get(where.id), ...data }; rows.set(where.id, r); return r; },
      create: async ({ data }) => { const r = { id: "created-student", ...data }; log.creates.push(data); rows.set(r.id, r); return r; },
    },
    studentStatusEvent: { create: async ({ data }) => log.events.push(data) },
    studentEnrollment: { findMany: async () => [] },
    auditLog: { create: async ({ data }) => log.audits.push(data) },
    $queryRaw: async () => [{ id: "locked" }],
    $transaction: async fn => fn(prisma),
  };
  return { prisma, rows, log };
}
function studentMocks(store) {
  const mocks = actionMocks(store.prisma);
  mocks["@/lib/auth"] = { requirePermission: async () => ({ id: "staff", name: "Staff", role: "STAFF" }), requireUser: async () => ({ id: "staff", name: "Staff", role: "STAFF" }), hasPermission: async () => true };
  mocks["@/lib/audit"] = { writeAudit: async (db, e) => db.auditLog.create({ data: e }) };
  return mocks;
}
const validStudent = { name: "Demo", parentName: "Parent", parentPhone: "012-345 6789", parentEmail: "", notes: "", birthYear: "2013" };

test("editing student details preserves status; only the status control changes it", async () => {
  const store = studentStore({ "inactive-student": { name: "Old", parentName: "Parent", parentPhone: "0123456789", status: "INACTIVE", active: false } });
  const actions = load("src/app/actions/students.ts", studentMocks(store));
  await assert.rejects(actions.updateStudent({ status: "idle" }, form({ id: "inactive-student", ...validStudent, active: "on", status: "ACTIVE" })), /REDIRECT/);
  assert.equal(Object.hasOwn(store.log.updates[0], "active"), false);
  assert.equal(Object.hasOwn(store.log.updates[0], "status"), false);
  assert.equal(store.rows.get("inactive-student").status, "INACTIVE");
  await assert.rejects(actions.deleteStudent(form({ id: "inactive-student", active: "true" })), /REDIRECT/);
  assert.equal(store.rows.get("inactive-student").active, true);
  assert.equal(store.rows.get("inactive-student").status, "ACTIVE");
  await assert.rejects(actions.deleteStudent(form({ id: "inactive-student", active: "false" })), /REDIRECT/);
  assert.equal(store.rows.get("inactive-student").active, false);
  assert.deepEqual(store.log.events.map(e => [e.fromStatus, e.toStatus]), [["INACTIVE", "ACTIVE"], ["ACTIVE", "INACTIVE"]]);
});

test("contextual student contact save returns committed identity, records old/new values and keeps status", async () => {
  const refreshed = [];
  const store = studentStore({ "inactive-student": { name: "Demo", parentName: "Parent", parentPhone: "0000000000", status: "INACTIVE", active: false } });
  const mocks = studentMocks(store);
  mocks["next/cache"] = { revalidatePath: path => refreshed.push(path) };
  const actions = load("src/app/actions/students.ts", mocks);
  const result = await actions.updateStudentInPlace({ status: "idle" }, form({ id: "inactive-student", ...validStudent, birthYear: "", changeReason: "Parent changed number", active: "true" }));
  assert.equal(result.status, "success");
  assert.equal(result.result.studentId, "inactive-student");
  assert.equal(Object.hasOwn(store.log.updates[0], "active"), false);
  assert.deepEqual(refreshed, ["/students", "/students/inactive-student"]);
  const change = store.log.audits[0].changes.find(c => c.field === "parentPhone");
  assert.equal(change.from, "0000000000"); assert.equal(change.to, "012-345 6789");
  assert.equal(store.log.audits[0].reason, "Parent changed number");
});

test("contextual student validation and permission failures never write", async () => {
  const store = studentStore({ student: { name: "Demo", parentName: "Parent", parentPhone: "0123456789", birthYear: 2013 } });
  const mocks = studentMocks(store);
  const actions = load("src/app/actions/students.ts", mocks);
  const result = await actions.updateStudentInPlace({ status: "idle" }, form({ id: "student", ...validStudent, name: " " }));
  assert.equal(result.status, "error");
  assert.equal(result.fieldErrors.name, "Student name is required.");
  const noYear = await actions.updateStudentInPlace({ status: "idle" }, form({ id: "student", ...validStudent, birthYear: "" }));
  assert.match(noYear.fieldErrors.birthYear, /required/, "a recorded birth year cannot be blanked");
  mocks["@/lib/auth"] = { requirePermission: async () => { throw new Error("DENIED"); } };
  await assert.rejects(load("src/app/actions/students.ts", mocks).updateStudentInPlace({ status: "idle" }, form({ id: "student" })), /DENIED/);
  assert.equal(store.log.updates.length, 0);
});

test("guided student creation requires a birth year, records registration and returns only the student identity", async () => {
  const store = studentStore();
  const actions = load("src/app/actions/students.ts", studentMocks(store));
  const invalid = await actions.createStudentForSetup({ status: "idle" }, form({ ...validStudent, name: " " }));
  assert.equal(invalid.status, "error");
  const noYear = await actions.createStudentForSetup({ status: "idle" }, form({ ...validStudent, name: "Setup student", birthYear: "" }));
  assert.match(noYear.fieldErrors.birthYear, /required/);
  assert.equal(store.log.creates.length, 0);
  const result = await actions.createStudentForSetup({ status: "idle" }, form({ ...validStudent, name: " Setup student " }));
  assert.equal(result.status, "success");
  assert.deepEqual(Object.keys(result.result), ["studentId"]);
  assert.equal(result.result.studentId, "created-student");
  assert.equal(store.log.creates.length, 1);
  assert.equal(store.log.creates[0].name, "Setup student");
  assert.equal(store.log.creates[0].studentCode, "S0001");
  assert.equal(store.log.creates[0].phoneKey, "0123456789");
  assert.equal(store.log.events[0].toStatus, "NEW");
});

test("contextual payments return the canonical receipt identity and retain the submission key", async () => {
  let received;
  const mocks = actionMocks({});
  mocks["@/lib/student-accounts"] = { recordPayment: async input => { received = input; return { id: "saved-payment", studentId: "student" }; } };
  const action = load("src/app/actions/student-accounts.ts", mocks);
  const result = await action.receiveStudentPaymentInPlace({ status: "idle" }, form({ studentId: "student", requestKey: "same-draft", amount: "150", receivedAt: "2026-11-02", method: "Cash", reference: "Fictional", holder: "CENTRE", teacherId: "", allocations: '[{"invoiceId":"invoice","amount":100}]' }));
  assert.equal(result.status, "success");
  assert.equal(result.result.paymentId, "saved-payment");
  assert.equal(received.requestKey, "same-draft");
  assert.equal(received.actorId, "staff");
  assert.equal(received.allocations[0].amount, 100);
});

test("contextual credit validates its student and creates no cash receipt", async () => {
  let applied = 0;
  const mocks = actionMocks({ studentPayment: { findUnique: async () => ({ studentId: "student" }) } });
  mocks["@/lib/student-accounts"] = { applyCredit: async (_id, _entries, _actor, key) => { assert.equal(key, "same-credit-draft"); applied++; return "student"; } };
  const action = load("src/app/actions/student-accounts.ts", mocks);
  const data = { studentId: "student", paymentId: "old-payment", requestKey: "same-credit-draft", allocations: '[{"invoiceId":"invoice","amount":50}]' };
  const result = await action.allocateStudentCreditInPlace({ status: "idle" }, form(data));
  assert.equal(result.status, "success");
  assert.equal(result.result.applied, true);
  assert.equal(Object.hasOwn(result.result, "paymentId"), false);
  const forged = await action.allocateStudentCreditInPlace({ status: "idle" }, form({ ...data, studentId: "another-student" }));
  assert.equal(forged.status, "error");
  assert.equal(applied, 1);
});

test("teacher and revoked finance access fail before a contextual payment write", async () => {
  let calls = 0;
  const mocks = actionMocks({});
  mocks["@/lib/student-accounts"] = { recordPayment: async () => { calls++; } };
  mocks["@/lib/auth"] = { requirePermission: async () => ({ id: "teacher", role: "TEACHER" }) };
  await assert.rejects(load("src/app/actions/student-accounts.ts", mocks).receiveStudentPaymentInPlace({ status: "idle" }, form({})), /Finance permission/);
  mocks["@/lib/auth"] = { requirePermission: async () => { throw new Error("REVOKED"); } };
  await assert.rejects(load("src/app/actions/student-accounts.ts", mocks).receiveStudentPaymentInPlace({ status: "idle" }, form({})), /REVOKED/);
  assert.equal(calls, 0);
});

function billingViewMocks(prisma) {
  const mocks = actionMocks(prisma), component = () => null;
  mocks["next/link"] = { __esModule: true, default: component };
  mocks["next/navigation"] = { notFound() { throw new Error("NOT_FOUND"); } };
  mocks["@/components/PageHeader"] = { PageHeader: component };
  mocks["@/components/Pagination"] = { Pagination: component };
  mocks["@/components/form/DatePicker"] = { DatePicker: component };
  mocks["@/components/PhoneFilters"] = { PhoneFilters: component };
  mocks["@/lib/billing-access"] = { studentBillingScope: async () => ({}) };
  mocks["./StudentPaymentContext"] = { StudentPaymentContext: component };
  return mocks;
}

test("payment list denies teacher and revoked finance grants before reading receipts", async () => {
  let reads = 0;
  const mocks = billingViewMocks({ studentPayment: { count: async () => { reads++; return 0; } } });
  mocks["@/lib/auth"] = { requirePermission: async () => ({ id: "teacher", role: "TEACHER" }) };
  await assert.rejects(load("src/components/operations/BillingViewController.tsx", mocks).BillingPaymentsView({ params: {} }), /NOT_FOUND/);
  mocks["@/lib/auth"] = { requirePermission: async () => { throw new Error("REVOKED"); } };
  await assert.rejects(load("src/components/operations/BillingViewController.tsx", mocks).BillingPaymentsView({ params: {} }), /REVOKED/);
  assert.equal(reads, 0);
});

test("payment list filters the inclusive Malaysia received day independently of billing month", async () => {
  const reads = [];
  const mocks = billingViewMocks({ studentPayment: { count: async input => { reads.push(input); return 1; }, findMany: async input => { reads.push(input); return []; } } });
  await load("src/components/operations/BillingViewController.tsx", mocks).BillingPaymentsView({ params: { from: "2026-11-02", to: "2026-11-02", month: "2026-10", page: "999999" } });
  assert.equal(reads[0].where.receivedAt.gte.toISOString(), "2026-11-01T16:00:00.000Z");
  assert.equal(reads[0].where.receivedAt.lte.toISOString(), "2026-11-02T15:59:59.999Z");
  assert.equal(Object.hasOwn(reads[0].where, "billingMonth"), false);
  assert.equal(reads[1].skip, 0);
  assert.equal(reads[1].take, 25);
});

test("invalid payment date filters do not fall back to reading every receipt", async () => {
  let reads = 0;
  const mocks = billingViewMocks({ studentPayment: { count: async () => { reads++; return 0; } } });
  const view = load("src/components/operations/BillingViewController.tsx", mocks);
  await view.BillingPaymentsView({ params: { from: "2026-02-30" } });
  await view.BillingPaymentsView({ params: { from: "2026-11-03", to: "2026-11-02" } });
  await view.BillingPaymentsView({ params: { q: ["first", "second"] } });
  await view.BillingPaymentsView({ params: { from: ["2026-11-02", "2026-11-03"] } });
  assert.equal(reads, 0);
});

test("onboarding does not expose teacher options when the teacher-view dependency is absent", async () => {
  let teacherReads = 0;
  const component = () => null;
  const mocks = billingViewMocks({ student: { findUnique: async () => ({ id: "student", name: "Demo" }) }, studentEnrollment: { findMany: async () => [] }, teacher: { findMany: async () => { teacherReads++; return []; } } });
  mocks["@/config/features"] = { FEATURES: { tuitionBilling: true, teachers: true } };
  mocks["@/lib/auth"] = { requirePermission: async () => ({ id: "staff", role: "STAFF" }), hasPermission: async (_user, key) => key === "teacher.assign" };
  mocks["@/lib/billing-access"] = { requireStudentBillingAccess: async () => ({ id: "staff", role: "STAFF" }) };
  mocks["@/components/EnrollmentPanel"] = { EnrollmentPanel: component };
  mocks["@/components/operations/TeachingAssignmentForm"] = { TeachingAssignmentForm: component };
  mocks["@/components/operations/PeriodFilter"] = { PeriodFilter: component };
  mocks["@/app/actions/students"] = {};
  mocks["../StudentForm"] = { StudentForm: component, StudentSetupDetails: component, StudentContactEditor: component };
  await load("src/app/(app)/students/new/page.tsx", mocks).default({ searchParams: Promise.resolve({ studentId: "student", stage: "subjects", month: "2026-11" }) });
  assert.equal(teacherReads, 0);
});

const validInvoice = {
  issueDate: "2026-09-11",
  dueDate: "",
  notes: "",
  studentId: ["student"],
  itemDescription: ["Tuition"],
  itemPriceLabel: [""],
  itemUnitPrice: ["100"],
  itemQuantity: ["1"],
};

for (const invalid of [
  { issueDate: "2026-02-30" },
  { dueDate: "2026-09-10" },
  { itemUnitPrice: ["-1"] },
  { itemUnitPrice: ["Infinity"] },
  { itemQuantity: ["0"] },
]) {
  test(`invoice rejects ${JSON.stringify(invalid)} before writing`, async () => {
    const actions = load("src/app/actions/invoices.ts", actionMocks({}));
    const result = await actions.createInvoice({}, form({ ...validInvoice, ...invalid }));
    assert.equal(result.status, "error");
  });
}

test("duplicate students create one invoice inside one transaction", async () => {
  let transactions = 0;
  let writes = 0;
  const prisma = { $transaction: async (fn) => {
    transactions++;
    return fn({
      orgSettings: { update: async () => ({ invoiceCounter: 1 }) },
      invoice: { create: async () => { writes++; return { id: "invoice" }; } },
    });
  } };
  const actions = load("src/app/actions/invoices.ts", actionMocks(prisma));
  await assert.rejects(
    actions.createInvoice({}, form({ ...validInvoice, studentId: ["student", "student"] })),
    /REDIRECT/,
  );
  assert.equal(transactions, 1);
  assert.equal(writes, 1);
});

test("paid invoice cannot be moved back to sent", async () => {
  const actions = load("src/app/actions/invoices.ts", actionMocks({ invoice: {
    updateMany: async ({ where }) => {
      assert.deepEqual(JSON.parse(JSON.stringify(where.status)), { in: ["DRAFT"] });
      return { count: 0 };
    },
  } }));
  await assert.rejects(actions.markInvoiceSent(form({ id: "paid" })), /Only draft/);
});

for (const payload of [null, [], "text", 123]) {
  test(`inbound webhook rejects ${JSON.stringify(payload)}`, async () => {
    const route = load("src/app/api/outreach/inbound/route.ts", actionMocks({}));
    const response = await route.POST(new Request("https://example.test/api", {
      method: "POST",
      headers: { "x-webhook-secret": "test-secret" },
      body: JSON.stringify(payload),
    }));
    assert.equal(response.status, 400);
  });
}

test("date and pagination helpers reject rollover and extreme input", () => {
  const dates = load("src/lib/date-range.ts");
  assert.equal(dates.isValidDateInput("2026-02-30"), false);
  assert.equal(dates.isValidDateInput("2026-09-11"), true);
  assert.equal(dates.parseDateRange("2026-02-30", "bad"), undefined);
  assert.equal(dates.pageNumber("9".repeat(400)), 1);
  assert.equal(dates.pageNumber("2"), 2);
});

test("spreadsheet text neutralises formula prefixes", () => {
  const { spreadsheetText } = load("src/lib/spreadsheet.ts");
  for (const value of ["=1+1", "+cmd", "-2+3", "@SUM(A1:A2)"]) {
    assert.equal(spreadsheetText(value), `'${value}`);
  }
  assert.equal(spreadsheetText("normal"), "normal");
});

test("session rejects malformed signatures and is revoked by a password change", async () => {
  let cookie;
  const user = { id: "staff", active: true, password: "original-hash" };
  const auth = load("src/lib/auth.ts", {
    "./db": { prisma: { user: { findUnique: async () => user } } },
    "next/headers": { cookies: async () => ({
      set: (_name, value) => { cookie = value; },
      get: () => ({ value: cookie }),
    }) },
  });
  await auth.createSession(user.id);
  const validCookie = cookie;
  assert.equal((await auth.getCurrentUser()).id, user.id);
  cookie = `${validCookie}junk`;
  assert.equal(await auth.getCurrentUser(), null);
  cookie = validCookie;
  user.password = "changed-hash";
  assert.equal(await auth.getCurrentUser(), null);
});

test("password verification rejects truncated or malformed stored hashes", async () => {
  const auth = load("src/lib/auth.ts", { "./db": {} });
  const stored = await auth.hashPassword("correct-password");
  assert.equal(auth.verifyPassword("correct-password", stored), true);
  assert.equal(auth.verifyPassword("wrong-password", stored), false);
  assert.equal(auth.verifyPassword("correct-password", `${stored}junk`), false);
  assert.equal(auth.verifyPassword("correct-password", "salt:ff"), false);
});

test("outreach rejects rollover dates before writing", async () => {
  const actions = load("src/app/actions/outreach.ts", actionMocks({}));
  const result = await actions.createOutreach({}, form({
    businessName: "Test", contactName: "", phone: "", email: "", website: "",
    sector: "Education", source: "Website", status: "NEW", remarks: "", date: "2026-02-30",
  }));
  assert.equal(result.status, "error");
  assert.equal(result.fieldErrors.date, "Enter a valid date.");
});

test("outreach status conflict does not create a stale audit entry", async () => {
  let audits = 0;
  const actions = load("src/app/actions/outreach.ts", actionMocks({
    outreach: { findUnique: async () => ({ status: "NEW" }) },
    $transaction: async (fn) => fn({
      outreach: { updateMany: async ({ where }) => {
        assert.equal(where.status, "NEW");
        return { count: 0 };
      } },
      outreachAuditLog: { create: async () => { audits++; } },
    }),
  }));
  const { OUTREACH_STATUSES } = load("src/lib/outreach.ts");
  const result = await actions.updateOutreachStatus("record", OUTREACH_STATUSES.find((s) => s !== "NEW"));
  assert.equal(result.ok, false);
  assert.equal(audits, 0);
});

test("staff permission replacement uses one transaction", async () => {
  const calls = [];
  const actions = load("src/app/actions/users.ts", {
    ...actionMocks({
      permission: { findMany: async () => [{ id: "permission", key: "invoice.create" }] },
      rolePermission: { findMany: async () => [] },
      $transaction: async (fn) => {
        calls.push("begin");
        await fn({ rolePermission: {
          deleteMany: async () => { calls.push("delete"); },
          createMany: async () => { calls.push("insert"); },
        } });
        calls.push("commit");
      },
    }),
    "@/lib/auth": { requireAdmin: async () => ({ id: "owner" }) },
  });
  await actions.updateRolePermissions(form({ permissions: ["invoice.create"] }));
  assert.deepEqual(calls, ["begin", "delete", "insert", "commit"]);
});

test("organisation settings clear optional fields and refresh app branding", async () => {
  let saved;
  const revalidated = [];
  const actions = load("src/app/actions/settings.ts", {
    ...actionMocks({ orgSettings: { findUnique: async () => ({}), update: async ({ data }) => { saved = data; } } }),
    "@/lib/auth": { requireAdmin: async () => ({ id: "owner" }) },
    "next/cache": { revalidatePath: (...args) => revalidated.push(args) },
  });
  await actions.updateOrgSettings({ status: "idle" }, form({
    name: "Demo", primaryColor: "#2EBFA5", attentionDays: "7", appInitials: "ABCDE",
    tagline: "", bankAccountNumber: "",
  }));
  assert.equal(saved.tagline, "");
  assert.equal(saved.bankAccountNumber, "");
  assert.equal(saved.appInitials, "AB");
  assert.deepEqual(revalidated, [["/", "layout"]]);
});

test("organisation settings reject oversized logos before writing", async () => {
  const actions = load("src/app/actions/settings.ts", {
    ...actionMocks({}),
    "@/lib/auth": { requireAdmin: async () => ({ id: "owner" }) },
  });
  const data = form({ primaryColor: "#2EBFA5", attentionDays: "7" });
  data.append("logo", new Blob([new Uint8Array(2 * 1024 * 1024 + 1)], { type: "image/png" }), "logo.png");
  // No orgSettings mock: reaching the database would throw instead of returning this message.
  const result = await actions.updateOrgSettings({ status: "idle" }, data);
  assert.equal(result.status, "error");
  assert.match(result.message, /under 2 MB/);
});
