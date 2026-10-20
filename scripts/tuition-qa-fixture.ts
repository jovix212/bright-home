import crypto from "node:crypto";
import { prisma } from "../src/lib/db";

async function main() {
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (process.env.BRIGHT_HOME_QA !== "1" || process.env.NEON_LOCAL !== "1" ||
      process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(target.hostname) ||
      target.pathname !== "/bright_home_qa_20261015") throw new Error("Fixture only supports the isolated local QA database.");
  if (await prisma.user.count() || await prisma.student.count()) throw new Error("QA fixture requires an empty database; it never resets records.");
  const salt = crypto.randomBytes(16).toString("hex");
  const password = `${salt}:${crypto.scryptSync("local-qa-only", salt, 64).toString("hex")}`;
  await prisma.orgSettings.create({ data: { id: 1, name: "Fictional QA Centre", appName: "Tuition QA", appInitials: "QA" } });
  await prisma.user.createMany({ data: [
    { id: "qa-owner", email: "owner@qa.test", name: "QA Owner", role: "OWNER", password },
    ...Array.from({ length: 15 }, (_, i) => ({ id: `qa-teacher-${i + 1}`, email: `teacher${i + 1}@qa.test`, name: `QA Teacher ${i + 1}`, role: "TEACHER", password })),
  ] });
  await prisma.permission.createMany({ data: [
    { id: "qa-monthly", key: "invoice.monthly.create", label: "Monthly billing" },
    { id: "qa-misc", key: "invoice.misc.add", label: "Extra charges" },
  ] });
  await prisma.userPermission.createMany({ data: Array.from({ length: 14 }, (_, i) => [
    { userId: `qa-teacher-${i + 1}`, permissionId: "qa-monthly" },
    { userId: `qa-teacher-${i + 1}`, permissionId: "qa-misc" },
  ]).flat() });
  for (const [code, name, amount] of [["BM", "Bahasa Melayu", 60], ["ENG", "English", 70], ["CHI", "Chinese", 80]] as const) {
    await prisma.subject.create({ data: { id: `qa-${code}`, code, name } });
    await prisma.feePlan.create({ data: { id: `qa-plan-${code}`, code: `${code}-F1`, label: `${name} Form 1`, level: "Form 1", subjectId: `qa-${code}`, rates: { create: { effectiveMonth: "2026-09", amount } } } });
  }
  await prisma.student.createMany({ data: Array.from({ length: 500 }, (_, i) => ({ id: `qa-student-${i + 1}`, name: `QA Student ${String(i + 1).padStart(3, "0")}`, parentName: `QA Parent ${String(i + 1).padStart(3, "0")}`, parentPhone: `000${String(i + 1).padStart(7, "0")}` })) });
  await prisma.student.create({ data: { id: "qa-inactive", name: "QA Inactive", parentName: "QA Parent Inactive", parentPhone: "0000000999", active: false } });
  await prisma.studentEnrollment.createMany({ data: Array.from({ length: 500 }, (_, i) => ["BM", "ENG", "CHI"].map(code => ({ studentId: `qa-student-${i + 1}`, subjectId: `qa-${code}`, feePlanId: `qa-plan-${code}`, startMonth: "2026-09" }))).flat() });
  await prisma.studentBillingAccess.createMany({ data: Array.from({ length: 25 }, (_, i) => ({ userId: "qa-teacher-1", studentId: `qa-student-${i + 1}` })) });
  await prisma.expenseCategory.create({ data: { name: "Materials" } });
  console.log("Isolated QA fixture ready: 500 active students, 15 teachers, three subjects. No dev records modified.");
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
