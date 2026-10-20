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
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  runInNewContext(code, {
    module: compiledModule,
    exports: compiledModule.exports,
    Buffer,
    URL,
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
    "@/lib/teacher-service": { serializable: async fn => fn(prisma), assertFinanceAccess: async () => {} },
    "@/lib/auth": { requirePermission: async () => ({ id: "staff" }) },
    "@/config/feature-guards": { requireFeature() {}, featureDisabledResponse: () => null },
    "@/lib/flash": { setFlash: async () => {} },
    "next/cache": { revalidatePath() {} },
    "next/navigation": { redirect() { throw new Error("REDIRECT"); } },
  };
}

test("editing student details preserves status; only the status control changes it", async () => {
  const writes = [];
  const mocks = actionMocks({ student: { update: async input => writes.push(input.data) } });
  const actions = load("src/app/actions/students.ts", mocks);
  await assert.rejects(actions.updateStudent({ status: "idle" }, form({ id: "inactive-student", name: "Demo", parentName: "Parent", parentPhone: "0000000000", parentEmail: "", notes: "", active: "on" })), /REDIRECT/);
  assert.equal(Object.hasOwn(writes[0], "active"), false);
  await assert.rejects(actions.deleteStudent(form({ id: "inactive-student", active: "true" })), /REDIRECT/);
  assert.equal(writes[1].active, true);
  await assert.rejects(actions.deleteStudent(form({ id: "inactive-student", active: "false" })), /REDIRECT/);
  assert.equal(writes[2].active, false);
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
      assert.equal(where.status, "DRAFT");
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
    ...actionMocks({ orgSettings: { update: async ({ data }) => { saved = data; } } }),
    "@/lib/auth": { requireAdmin: async () => ({ id: "owner" }) },
    "next/cache": { revalidatePath: (...args) => revalidated.push(args) },
  });
  await actions.updateOrgSettings(form({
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
  await assert.rejects(actions.updateOrgSettings(data), /under 2 MB/);
});
