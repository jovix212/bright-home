import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
function fixture(user, keys = []) {
  const compiledModule = { exports: {} }, calls = [];
  const code = ts.transpileModule(readFileSync(resolve(import.meta.dirname, "../src/lib/report-access.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, require: id => {
    if (id === "./auth") return { getCurrentUser: async () => user, hasPermission: async (_, key) => keys.includes(key) };
    if (id === "./db") return { prisma: { teacher: { findFirst: async ({ where }) => { calls.push(where); return where.id === "own-profile" && where.userId === "teacher" ? { id: "own-profile" } : null; } } } };
    if (id === "@/config/features") return { FEATURES: { teachers: true, reports: true } };
    throw new Error(`Unexpected import ${id}`);
  } });
  return { access: compiledModule.exports.reportAccess, calls };
}
test("reports require a signed-in user", async () => {
  assert.equal(await fixture(null).access({ kind: "finance", month: "2026-10" }), 401);
});
test("teacher report/export scope is bound to the signed-in profile, not supplied teacherId", async () => {
  const f = fixture({ id: "teacher", role: "TEACHER" }, ["report.view", "data.export"]);
  assert.equal(await f.access({ kind: "teacher", teacherId: "own-profile", month: "2026-10" }, true), null);
  assert.equal(await f.access({ kind: "teacher", teacherId: "someone-else", month: "2026-10" }, true), 403);
  assert.equal(await f.access({ kind: "finance", month: "2026-10" }, true), 403);
  assert.equal(f.calls[1].userId, "teacher");
});
test("centre report permission alone does not allow bulk export", async () => {
  const f = fixture({ id: "staff", role: "STAFF" }, ["report.view"]);
  assert.equal(await f.access({ kind: "billing", month: "2026-10" }), null);
  assert.equal(await f.access({ kind: "billing", month: "2026-10" }, true), 403);
});
test("export permission alone does not expose teacher or centre reports", async () => {
  const f = fixture({ id: "staff", role: "STAFF" }, ["data.export"]);
  assert.equal(await f.access({ kind: "finance", month: "2026-10" }, true), 403);
  assert.equal(await f.access({ kind: "teacher", teacherId: "own-profile", month: "2026-10" }, true), 403);
});
