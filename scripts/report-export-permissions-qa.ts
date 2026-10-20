import assert from "node:assert/strict";
import crypto from "node:crypto";
import * as XLSX from "xlsx";
import { prisma } from "../src/lib/db";
import { buildTuitionReport } from "../src/lib/tuition-reports";
import { currentMonth } from "../src/lib/teacher-calculation";
const base = "http://localhost:3016";
function cookie(user: { id: string; password: string }) { const value = `${user.id}.${Date.now() + 600000}`; const signature = crypto.createHmac("sha256", process.env.SESSION_SECRET!).update(`${value}.${user.password}`).digest("hex"); return `bh_session=${value}.${signature}`; }
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.BRIGHT_HOME_QA !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/bright_home_qa_20261015") throw Error("Isolated QA only.");
  const owner = await prisma.user.findFirstOrThrow({ where: { role: "OWNER", active: true } });
  const headers = { Cookie: cookie(owner) }, month = currentMonth();
  for (const kind of ["overview", "enrolment", "teachers", "billing", "finance"] as const) {
    const model = await buildTuitionReport({ kind, month, window: "12" });
    const xlsx = await fetch(`${base}/api/reports/export?kind=${kind}&month=${month}&window=12&format=xlsx`, { headers });
    assert.equal(xlsx.status, 200); const wb = XLSX.read(Buffer.from(await xlsx.arrayBuffer()), { type: "buffer" });
    assert.equal(wb.SheetNames.includes("Trend"), kind === "enrolment");
    const metrics = XLSX.utils.sheet_to_json<(string | number | null)[]>(wb.Sheets.Summary, { header: 1 });
    assert.equal(metrics[1][1], model.metrics[0].value); assert.equal(typeof metrics[1][1], "number");
    const sectionNames = wb.SheetNames.filter(n => /^\d+ /.test(n)); assert.equal(sectionNames.length, model.sections.length);
    model.sections.forEach((section, index) => {
      const actual = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sectionNames[index]], { header: 1, defval: null });
      assert.equal(actual.length, section.rows.length + 1); assert.deepEqual(actual[0], section.columns);
    });
    if (kind === "enrolment") assert.equal(XLSX.utils.sheet_to_json(wb.Sheets.Trend, { header: 1 }).length, 13);
    if (kind === "teachers") assert.equal(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sectionNames[0]], { header: 1 })[0].length, 15);
    const csv = await fetch(`${base}/api/reports/export?kind=${kind}&month=${month}&window=12&format=csv`, { headers });
    assert.equal(csv.status, 200); const text = await csv.text(); assert.ok(text.includes(model.title)); assert.ok(text.includes(model.sections[0].title));
    const pdf = await fetch(`${base}/reports/print?kind=${kind}&month=${month}&window=12`, { headers });
    assert.equal(pdf.status, 200); assert.ok((await pdf.text()).includes(model.sections[0].title));
  }
  const existing = await prisma.rolePermission.findMany({ where: { role: "STAFF" } });
  const staff = await prisma.user.create({ data: { name: "Temporary permission QA", email: `qa-permission-${crypto.randomUUID()}@qa.test`, password: crypto.randomBytes(32).toString("hex"), role: "STAFF" } });
  const staffHeaders = { Cookie: cookie(staff) };
  async function grant(keys: string[]) {
    const permissions = await prisma.permission.findMany({ where: { key: { in: keys } } });
    await prisma.$transaction(async tx => { await tx.rolePermission.deleteMany({ where: { role: "STAFF" } }); if (permissions.length) await tx.rolePermission.createMany({ data: permissions.map(p => ({ role: "STAFF", permissionId: p.id })) }); });
  }
  try {
    await grant(["report.view"]);
    assert.equal((await fetch(`${base}/reports?kind=teachers`, { headers: staffHeaders })).status, 200);
    assert.match(await (await fetch(`${base}/teachers`, { headers: staffHeaders })).text(), /This page could not be found|NEXT_HTTP_ERROR_FALLBACK;404/);
    assert.equal((await fetch(`${base}/api/reports/export?kind=teachers`, { headers: staffHeaders })).status, 403);
    await grant(["report.view", "data.export"]);
    assert.equal((await fetch(`${base}/api/reports/export?kind=teachers&format=xlsx`, { headers: staffHeaders })).status, 200);
    await grant(["teacher.view"]);
    const readOnly = await (await fetch(`${base}/teachers/qa-profile-1?tab=rules`, { headers: staffHeaders })).text();
    assert.ok(!readOnly.includes("Save  commission rules")); assert.ok(!readOnly.includes("Commission effective month"));
    assert.match(await (await fetch(`${base}/teachers/assignments`, { headers: staffHeaders })).text(), /This page could not be found|NEXT_HTTP_ERROR_FALLBACK;404/);
    await grant(["teacher.view", "teacher.assign"]);
    assert.equal((await fetch(`${base}/teachers/assignments`, { headers: staffHeaders })).status, 200);
    await grant(["student.progress"]);
    const studentPage = await (await fetch(`${base}/students/qa-student-1`, { headers: staffHeaders })).text();
    assert.ok(studentPage.includes("advance subjects")); assert.ok(!studentPage.includes("Save changes"));
    await grant([]);
    assert.ok(!(await (await fetch(`${base}/students/qa-student-1`, { headers: staffHeaders })).text()).includes("advance subjects"));
    const teacher = await prisma.user.findFirstOrThrow({ where: { id: "qa-teacher-1" } });
    const teacherHeaders = { Cookie: cookie(teacher) };
    assert.equal((await fetch(`${base}/api/reports/export?kind=teachers`, { headers: teacherHeaders })).status, 403);
    assert.equal((await fetch(`${base}/api/reports/export?kind=teacher&teacherId=qa-profile-1`, { headers: teacherHeaders })).status, 200);
    assert.equal((await fetch(`${base}/api/reports/export?kind=teacher&teacherId=qa-profile-2`, { headers: teacherHeaders })).status, 403);
  } finally {
    await prisma.$transaction(async tx => { await tx.rolePermission.deleteMany({ where: { role: "STAFF" } }); if (existing.length) await tx.rolePermission.createMany({ data: existing }); await tx.user.delete({ where: { id: staff.id } }); });
  }
  console.log(JSON.stringify({ result: "PASS", checks: ["all five report Excel/CSV/print exports", "numeric Excel values", "all matching report rows", "12-month export columns", "overview has no duplicated trend", "report-only staff independent of teacher profiles", "export grant enforced", "read-only teacher profile", "assignment-only staff access", "progression-only staff control", "teacher self export only", "QA staff permissions restored"] }));
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
