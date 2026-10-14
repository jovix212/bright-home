// Targeted fictional fixtures and live checks. Never resets existing data.
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import { resolveMonthly, issueMonthly } from "../src/lib/tuition-billing";

async function main() {
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (process.env.NODE_ENV === "production" || process.env.NEON_LOCAL !== "1" ||
      !["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== "/bright_home_dev") {
    throw new Error("This fixture/check is restricted to the isolated local bright_home_dev database.");
  }
  await prisma.orgSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  const owner = await prisma.user.upsert({ where: { email: "owner@tuition.test" }, update: {}, create: {
    email: "owner@tuition.test", name: "Demo Owner", role: "OWNER", password: await hashPassword("local-demo-only"),
  } });
  const teacher = await prisma.user.upsert({ where: { email: "teacher@tuition.test" }, update: {}, create: {
    email: "teacher@tuition.test", name: "Demo Teacher", role: "TEACHER", password: await hashPassword("local-demo-only"),
  } });
  const ali = await prisma.student.upsert({ where: { id: "tuition-demo-ali" }, update: {}, create: { id: "tuition-demo-ali", name: "Ali Demo", parentName: "Demo Parent", parentPhone: "0000000000" } });
  const other = await prisma.student.upsert({ where: { id: "tuition-demo-other" }, update: {}, create: { id: "tuition-demo-other", name: "Other Demo", parentName: "Other Demo Parent", parentPhone: "0000000001" } });
  for (const [code, label, amount] of [["BM", "Bahasa Melayu", 60], ["ENG", "English", 70], ["CHI", "Chinese", 80]] as const) {
    const subject = await prisma.subject.upsert({ where: { code: `DEMO-${code}` }, update: {}, create: { code: `DEMO-${code}`, name: label } });
    const plan = await prisma.feePlan.upsert({ where: { code: `DEMO-${code}-F1` }, update: {}, create: { code: `DEMO-${code}-F1`, label: `${label} Form 1`, level: "Form 1", subjectId: subject.id } });
    await prisma.feePlanRate.upsert({ where: { feePlanId_effectiveMonth: { feePlanId: plan.id, effectiveMonth: "2026-09" } }, update: {}, create: { feePlanId: plan.id, effectiveMonth: "2026-09", amount } });
    for (const student of code === "BM" ? [ali, other] : [ali]) {
      await prisma.studentEnrollment.upsert({ where: { id: `${student.id}-${code}` }, update: {}, create: { id: `${student.id}-${code}`, studentId: student.id, subjectId: subject.id, feePlanId: plan.id, startMonth: "2026-09" } });
    }
  }
  for (const key of ["invoice.monthly.create", "invoice.misc.add"]) {
    const permission = await prisma.permission.findUniqueOrThrow({ where: { key } });
    await prisma.userPermission.upsert({ where: { userId_permissionId: { userId: teacher.id, permissionId: permission.id } }, update: {}, create: { userId: teacher.id, permissionId: permission.id } });
  }
  await prisma.studentBillingAccess.upsert({ where: { userId_studentId: { userId: teacher.id, studentId: ali.id } }, update: {}, create: { userId: teacher.id, studentId: ali.id } });
  const month = "2026-10";
  const preview = await resolveMonthly(ali.id, month);
  if (!preview.existingId) assert.equal(preview.total, 210);
  const input = { studentId: ali.id, month, fingerprint: preview.fingerprint, extras: [{ description: "Demo materials", unitPrice: 10, quantity: 1 }], issueDate: new Date("2026-10-01T00:00:00+08:00"), dueDate: null, notes: "Fictional local acceptance fixture", userId: owner.id };
  const results = await Promise.all([issueMonthly(input), issueMonthly(input)]);
  assert.equal(results[0].id, results[1].id);
  assert.equal(await prisma.invoice.count({ where: { studentId: ali.id, billingMonth: month } }), 1);
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: results[0].id }, include: { items: true } });
  assert.equal(invoice.status, "SENT"); assert.equal(invoice.items.length, 4);
  assert.equal(invoice.items.reduce((sum, item) => sum + item.amount, 0), 220);
  const otherPreview = await resolveMonthly(other.id, month);
  if (otherPreview.existingId) {
    const otherInvoice = await prisma.invoice.findUniqueOrThrow({ where: { id: otherPreview.existingId }, include: { items: true } });
    assert.equal(otherInvoice.items.reduce((sum, item) => sum + item.amount, 0), 60);
  } else assert.equal(otherPreview.total, 60);
  await assert.rejects(issueMonthly({ ...input, studentId: other.id, userId: teacher.id }), /no longer assigned/);
  console.log("Live local checks passed: personalised fees, four stored lines, concurrent duplicate protection and teacher assignment denial.");
  console.log("Fictional login: owner@tuition.test / teacher@tuition.test; password: local-demo-only");
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
