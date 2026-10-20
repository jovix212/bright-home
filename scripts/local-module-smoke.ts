import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/lib/db";
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.NEON_LOCAL !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/bright_home_dev") throw Error("Local dev read-only smoke check only.");
  const [owner, student, teacher] = await Promise.all([prisma.user.findFirstOrThrow({ where: { role: "OWNER", active: true } }), prisma.student.findFirstOrThrow({ where: { active: true } }), prisma.teacher.findFirstOrThrow()]);
  const payload = `${owner.id}.${Date.now() + 600000}`, signature = crypto.createHmac("sha256", process.env.SESSION_SECRET!).update(`${payload}.${owner.password}`).digest("hex");
  const headers = { Cookie: `bh_session=${payload}.${signature}` };
  for (const [path, expected] of [["/reports?kind=overview", "Financial snapshot"], ["/reports?kind=enrolment&window=12", "12 months"], ["/reports?kind=teachers&window=12", "12-month teaching workload trend"], ["/reports?kind=billing", "Billing &amp; collections"], ["/reports?kind=finance", "Fees &amp; recorded costs"], ["/teachers", "<th>Subjects</th>"], [`/teachers/${teacher.id}?tab=details`, "Teaching subjects"], [`/teachers/${teacher.id}?tab=rules`, "Only tagged teaching subjects"], [`/students/${student.id}`, "advance subjects"], ["/admin/users", "Advance students by one year"], ["/invoices/monthly", "Monthly billing"]]) {
    const response = await fetch(`http://127.0.0.1:3015${path}`, { headers }); const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, "");
    assert.equal(response.status, 200, path); assert.ok(html.includes(expected), `Missing ${expected} at ${path}`);
    assert.ok(!html.includes('data-next-error-message'), path);
  }
  console.log(JSON.stringify({ result: "PASS", localDev: { students: await prisma.student.count(), invoices: await prisma.invoice.count(), teachers: await prisma.teacher.count(), teacherSubjectTags: await prisma.teacherSubject.count() }, checks: "11 authenticated read-only routes on port 3015" }));
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
