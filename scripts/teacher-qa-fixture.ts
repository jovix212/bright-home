import { prisma } from "../src/lib/db";
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.BRIGHT_HOME_QA !== "1" || process.env.NEON_LOCAL !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/bright_home_qa_20261015") throw new Error("Separate local QA database only.");
  for (let i = 1; i <= 15; i++) {
    await prisma.teacher.upsert({ where: { id: `qa-profile-${i}` }, update: {}, create: { id: `qa-profile-${i}`, name: `QA Teacher ${String(i).padStart(2, "0")}`, userId: `qa-teacher-${i}`, startMonth: "2026-09" } });
    await prisma.teacherPayArrangement.upsert({ where: { teacherId_effectiveMonth: { teacherId: `qa-profile-${i}`, effectiveMonth: "2026-09" } }, update: {}, create: { teacherId: `qa-profile-${i}`, effectiveMonth: "2026-09", mode: i === 15 ? "SALARY" : "COMMISSION", salary: i === 15 ? 3000 : 0 } });
    for (const code of ["BM", "ENG", "CHI"]) {
      const mode = i === 1 && code === "ENG" ? "FIXED" : "PERCENT", value = mode === "FIXED" ? 20 : code === "CHI" ? 70 : 80;
      await prisma.teacherSubjectRate.upsert({ where: { teacherId_feePlanId_effectiveMonth: { teacherId: `qa-profile-${i}`, feePlanId: `qa-plan-${code}`, effectiveMonth: "2026-09" } }, update: {}, create: { teacherId: `qa-profile-${i}`, feePlanId: `qa-plan-${code}`, effectiveMonth: "2026-09", mode, value } });
    }
  }
  const enrollments = await prisma.studentEnrollment.findMany({ where: { studentId: { startsWith: "qa-student-" } } });
  for (const e of enrollments) {
    const i = (Number(e.studentId.replace("qa-student-", "")) - 1) % 15 + 1;
    await prisma.teachingAssignment.upsert({ where: { id: `qa-teaching-${e.id}` }, update: {}, create: { id: `qa-teaching-${e.id}`, teacherId: `qa-profile-${i}`, enrollmentId: e.id, startMonth: e.startMonth, endMonth: e.endMonth } });
  }
  console.log(`QA-only teacher setup: 15 profiles, ${enrollments.length} subject assignments, percentage/fixed rules and one salaried teacher.`);
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
