import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { teacherViewer } from "@/lib/teacher-access";
import { validMonth, eligibleMonth } from "@/lib/tuition-calculation";
import { currentMonth } from "@/lib/teacher-calculation";
import { PageHeader } from "@/components/PageHeader";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { TeachingAssignmentForm } from "@/components/operations/TeachingAssignmentForm";
export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const access = await teacherViewer(); if (!access.canAssign) notFound();
  const sp = await searchParams, month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  const [enrollments, teachers] = await Promise.all([
    prisma.studentEnrollment.findMany({ where: { startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] }, include: { student: true, feePlan: { include: { subject: true } }, teachingAssignments: { include: { teacher: true } } }, orderBy: { student: { name: "asc" } } }),
    prisma.teacher.findMany({ include: { subjectTags: true }, orderBy: { name: "asc" } }),
  ]);
  const rows = enrollments.map(e => ({ id: e.id, student: e.student.name, subjectId: e.subjectId, subject: e.feePlan.subject.name, level: e.feePlan.level, teacher: e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month)).map(a => a.teacher.name).join(", ") }));
  return <><PageHeader wide title="Teaching assignments" subtitle="Assign a whole subject or form in one step. Selections work across every page." actions={<Link className="ops-button-secondary" href={`/teachers?month=${month}`}>Back to teachers</Link>} /><div className="ops-page space-y-5"><PeriodFilter month={month} /><section className="ops-card p-5"><TeachingAssignmentForm key={month} month={month} rows={rows} teachers={teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month)).map(t => ({ id: t.id, name: t.name, subjectIds: t.subjectTags.map(tag => tag.subjectId) }))} /></section></div></>;
}
