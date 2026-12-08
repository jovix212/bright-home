import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireStudentBillingAccess } from "@/lib/billing-access";
import { FEATURES } from "@/config/features";
import { prisma } from "@/lib/db";
import { currentMonth } from "@/lib/teacher-calculation";
import { eligibleMonth, validMonth } from "@/lib/tuition-calculation";
import { PageHeader } from "@/components/PageHeader";
import { EnrollmentPanel } from "@/components/EnrollmentPanel";
import { TeachingAssignmentForm } from "@/components/operations/TeachingAssignmentForm";
import { sharedSubjectNames, subjectLabel } from "@/lib/subject-names";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { createStudent, createStudentForSetup, updateStudentInPlace } from "@/app/actions/students";
import { StudentForm, StudentSetupDetails, StudentContactEditor } from "../StudentForm";

export default async function NewStudentPage({ searchParams }: {
  searchParams: Promise<{ studentId?: string; stage?: string; month?: string }>;
}) {
  const user = await requirePermission("student.create");
  if (!FEATURES.tuitionBilling) return <><PageHeader wide title="Add student" subtitle="Add a new student to your roster." /><div className="ops-page"><StudentForm action={createStudent} submitLabel="Create student" /></div></>;
  const sp = await searchParams;
  const month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  const studentId = sp.studentId;
  if (studentId) await requireStudentBillingAccess(studentId, user);
  const student = studentId ? await prisma.student.findUnique({ where: { id: studentId } }) : null;
  if (studentId && !student) notFound();
  const stage = !student ? "details" : ["details", "subjects", "review"].includes(sp.stage ?? "") ? sp.stage! : "subjects";
  const canManageSubjects = user.role !== "TEACHER" && await hasPermission(user, "student.subject.manage");
  const canAssign = FEATURES.teachers && user.role !== "TEACHER" && await hasPermission(user, "teacher.view") && await hasPermission(user, "teacher.assign");
  const canEdit = await hasPermission(user, "student.edit");
  const enrollments = student ? await prisma.studentEnrollment.findMany({
    where: { studentId: student.id, startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] },
    include: { feePlan: { include: { subject: true } }, teachingAssignments: { include: { teacher: true } } },
  }) : [];
  const teachers = student && stage === "subjects" && canAssign ? await prisma.teacher.findMany({ include: { subjectTags: true }, orderBy: { name: "asc" } }) : [];
  const sharedNames = teachers.length ? sharedSubjectNames(await prisma.subject.findMany({ select: { id: true, name: true } })) : new Set<string>();
  const stageLink = (next: string) => `/students/new?${new URLSearchParams({ studentId: student!.id, stage: next, month })}`;
  return <>
    <PageHeader wide title={student ? `Student setup · ${student.name}` : "Add student"} subtitle="Save details, assign subjects and review the saved setup." />
    <div className="ops-page space-y-5">
      <nav className="ops-tabs" aria-label="Student setup steps">{[["details", "Details & mobile"], ["subjects", "Subjects & teaching"], ["review", "Review"]].map(([key, label]) => student ? <Link key={key} className="ops-tab" aria-current={stage === key ? "step" : undefined} href={stageLink(key)}>{label}</Link> : <span key={key} className="ops-tab" aria-current={stage === key ? "step" : undefined}>{label}</span>)}</nav>
      {student && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4 text-sm"><p>Student details are already saved. Subject and teaching changes save separately.</p><Link className="ops-link" href={`/students/${student.id}`}>Save and finish later</Link></div>}
      {stage === "details" ? student ? <div className="space-y-4">{canEdit ? <section className="ops-card p-5"><StudentContactEditor compact action={updateStudentInPlace} initial={student} /></section> : <p className="ops-note">Details are saved. Editing requires student-edit permission.</p>}<div className="flex justify-end"><Link className="ops-button-primary" href={stageLink("subjects")}>Continue to subjects</Link></div></div> : <StudentSetupDetails action={createStudentForSetup} />
        : student && <>
          <PeriodFilter month={month} fields={{ studentId: student.id, stage }} />
          {stage === "subjects" ? <>
            <EnrollmentPanel studentId={student.id} canManage={canManageSubjects} month={month} backPath={stageLink("subjects")} />
            {canAssign && (enrollments.length ? <details className="ops-card p-5"><summary className="cursor-pointer text-sm font-semibold">Assign teachers · {enrollments.length} subject enrolments</summary><div className="pt-4 space-y-4"><p className="ops-note">Assign the saved subject enrolments for {month}. Billing access is managed separately.</p><TeachingAssignmentForm key={`${student.id}:${month}:${enrollments.map(e => e.id).join(",")}`} month={month} rows={enrollments.map(e => ({ id: e.id, student: student.name, subjectId: e.subjectId, subject: subjectLabel(e.feePlan.subject, sharedNames), level: e.feePlan.level, teacher: e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, month)).map(a => a.teacher.name).join(", ") }))} teachers={teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month) || t.startMonth > month).map(t => ({ id: t.id, name: t.name, subjectIds: t.subjectTags.map(tag => tag.subjectId), ...(t.startMonth > month ? { unavailable: `first teaching month is ${t.startMonth}` } : {}) }))} /></div></details> : <p className="ops-note">Save subjects first, then assign their teachers here.</p>)}
            <Link className="ops-button-secondary" href={stageLink("review")}>Review saved setup</Link>
          </> : <>
            <section className="ops-card p-5 space-y-2"><h2 className="text-base font-semibold">Saved details</h2><p className="text-sm">{student.name} · {student.parentName} · {student.parentPhone}</p><p className="ops-note">{enrollments.length ? `${enrollments.length} subject enrolments apply in ${month}.` : `Setup is incomplete: no subject enrolments apply in ${month}. You can finish them on the student record.`}</p><p className="ops-note">Review does not issue an invoice or change previous invoices or teacher statements.</p></section>
            <EnrollmentPanel studentId={student.id} canManage={false} month={month} review />
            <div className="flex flex-wrap gap-3"><Link className="ops-button-secondary" href={stageLink("subjects")}>Back to subjects</Link><Link className="ops-button-secondary" href={`/students/${student.id}?tab=subjects&month=${month}`}>Open student record</Link></div>
          </>}
        </>}
    </div>
  </>;
}
