import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { teacherViewer } from "@/lib/teacher-access";
import { validMonth, eligibleMonth, effectiveRate } from "@/lib/tuition-calculation";
import { currentMonth, effective } from "@/lib/teacher-calculation";
import { PageHeader } from "@/components/PageHeader";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { TeachingAssignmentForm } from "@/components/operations/TeachingAssignmentForm";
import { sharedSubjectNames, subjectLabel } from "@/lib/subject-names";
export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const access = await teacherViewer(); if (!access.canAssign) notFound();
  const sp = await searchParams, month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  const [enrollments, teachers, subjects] = await Promise.all([
    prisma.studentEnrollment.findMany({ where: { startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] }, include: { student: true, feePlan: { include: { subject: true } }, teachingAssignments: { include: { teacher: true } } }, orderBy: { student: { name: "asc" } } }),
    prisma.teacher.findMany({ include: { subjectTags: true }, orderBy: { name: "asc" } }),
    prisma.subject.findMany({ select: { id: true, name: true, code: true }, orderBy: { name: "asc" } }),
  ]);
  // Same-named subjects carry their code, so "not set to teach Mathematics (F2-MM)" says which one.
  const shared = sharedSubjectNames(subjects);
  const rows = enrollments.map(e => ({ id: e.id, student: e.student.name, subjectId: e.subjectId, feePlanId: e.feePlanId, subject: subjectLabel(e.feePlan.subject, shared), level: e.feePlan.level, teacher: e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month)).map(a => a.teacher.name).join(", ") }));
  // Pay setup is a separate capability: assignment-only staff receive neither
  // rates nor salary amounts. Send current relevant summaries, never histories.
  const [payTeachers, payPlans] = access.canRules ? await Promise.all([
    prisma.teacher.findMany({ where: { id: { in: teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month)).map(t => t.id) } }, select: { id: true,
      payArrangements: { where: { effectiveMonth: { lte: month } }, orderBy: { effectiveMonth: "desc" }, take: 1, select: { mode: true, effectiveMonth: true } },
      subjectRates: { where: { effectiveMonth: { lte: month }, feePlanId: { in: [...new Set(rows.map(r => r.feePlanId))] } }, select: { feePlanId: true, effectiveMonth: true, mode: true, value: true } },
    } }),
    prisma.feePlan.findMany({ where: { id: { in: [...new Set(rows.map(r => r.feePlanId))] }, active: true, subject: { active: true } }, select: { id: true, subjectId: true, level: true, subject: { select: { name: true } }, rates: { where: { effectiveMonth: { lte: month } }, orderBy: { effectiveMonth: "desc" }, take: 1, select: { effectiveMonth: true, amount: true } } } }),
  ]) : [[], []];
  const paySetup = payTeachers.map(t => ({ teacherId: t.id, mode: t.payArrangements[0]?.mode ?? "MISSING", arrangementMonth: t.payArrangements[0]?.effectiveMonth ?? null, rules: [...new Set(t.subjectRates.map(r => r.feePlanId))].map(planId => effective(t.subjectRates.filter(r => r.feePlanId === planId), month)!) }));
  return <><PageHeader wide title="Teaching assignments" subtitle="Each row is one student’s subject. Filter by subject and form, tick the students (or Select all), then choose the teacher. Selections work across every page." actions={<Link className="ops-button-secondary" href={`/teachers?month=${month}`}>Back to teachers</Link>} /><div className="ops-page space-y-5"><PeriodFilter month={month} /><section className="ops-card p-5"><TeachingAssignmentForm key={month} month={month} rows={rows} teachers={teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month) || t.startMonth > month).map(t => ({ id: t.id, name: t.name, subjectIds: t.subjectTags.map(tag => tag.subjectId), ...(t.startMonth > month ? { unavailable: `first teaching month is ${t.startMonth}` } : {}) }))} subjects={access.canManage ? subjects : []} canManageSubjects={access.canManage} canManageRules={access.canRules} paySetup={paySetup} payPlans={payPlans.map(p => ({ id: p.id, subjectId: p.subjectId, subject: p.subject.name, level: p.level, fee: effectiveRate(p.rates, month)?.amount ?? null }))} /></section></div></>;
}
