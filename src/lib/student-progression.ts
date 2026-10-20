import crypto from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { eligibleMonth, effectiveRate, monthsOverlap, validMonth } from "./tuition-calculation";
import { currentMonth, shiftMonth } from "./teacher-calculation";
import { assertFinanceAccess, assertTeacherEditable } from "./teacher-service";
export function nextSchoolLevel(level: string): string | null {
  const match = /^(Standard|Form)\s+(\d+)$/i.exec(level.trim());
  if (!match) return null;
  const number = Number(match[2]);
  if (number < 1 || number > 12) return null;
  return match[1].toLowerCase() === "standard" ? number === 6 ? "Form 1" : `Standard ${number + 1}` : `Form ${number + 1}`;
}
export type ProgressionPreview = { fingerprint: string; effectiveMonth: string; rows: { enrollmentId: string; subject: string; code: string; from: string; to: string | null; fee: number | null; targetPlanId: string | null; teacherId: string | null; teacher: string; teacherEndMonth: string | null; endMonth: string | null }[]; issues: string[] };
export async function previewStudentProgression(tx: Prisma.TransactionClient, studentId: string, effectiveMonth: string): Promise<ProgressionPreview> {
  if (!validMonth(effectiveMonth) || effectiveMonth < currentMonth()) throw new Error("Choose the current month or a future month for progression.");
  const previous = shiftMonth(effectiveMonth, -1);
  const [student, plans, enrollments, issued] = await Promise.all([
    tx.student.findUniqueOrThrow({ where: { id: studentId } }),
    tx.feePlan.findMany({ where: { active: true, subject: { active: true } }, include: { subject: true, rates: true } }),
    tx.studentEnrollment.findMany({ where: { studentId }, include: { feePlan: true, subject: true, teachingAssignments: { include: { teacher: { include: { subjectTags: true } } } } }, orderBy: { id: "asc" } }),
    tx.invoice.findFirst({ where: { studentId, billingMonth: { gte: effectiveMonth } } }),
  ]);
  const issues: string[] = [];
  if (!student.active) issues.push("Reactivate this student before advancing subjects.");
  if (issued) issues.push(`Invoice #${issued.number} is already prepared for ${issued.billingMonth}. Choose a progression month after existing invoices.`);
  const source = enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, previous) && (!e.endMonth || e.endMonth > effectiveMonth));
  if (!source.length) issues.push(`No continuing subjects from ${previous} are available to advance.`);
  const rows = source.map(e => {
    const to = nextSchoolLevel(e.feePlan.level);
    const targets = plans.filter(p => p.subjectId === e.subjectId && p.level === to && p.mode === e.feePlan.mode);
    const target = targets.length === 1 ? targets[0] : null;
    const rate = target ? effectiveRate(target.rates, effectiveMonth) : null;
    if (!to) issues.push(`${e.subject.code}: “${e.feePlan.level}” has no recognised next school level. Change this subject manually.`);
    else if (!target) issues.push(`${e.subject.code}: ${targets.length > 1 ? "Multiple active prices" : "No active price"} for ${to}. Review Subject fees first.`);
    else if (!rate) issues.push(`${e.subject.code}: no ${to} price is effective in ${effectiveMonth}.`);
    if (enrollments.some(other => other.id !== e.id && other.subjectId === e.subjectId && monthsOverlap(effectiveMonth, e.endMonth, other.startMonth, other.endMonth))) issues.push(`${e.subject.code}: another enrolment overlaps the new form.`);
    if (e.teachingAssignments.some(a => a.startMonth >= effectiveMonth && (!a.endMonth || a.endMonth > effectiveMonth))) issues.push(`${e.subject.code}: a future teaching assignment must be reviewed first.`);
    const assigned = e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, previous));
    if (assigned.length > 1) issues.push(`${e.subject.code}: overlapping teacher assignments need review.`);
    const assignment = assigned[0];
    const carries = assignment && eligibleMonth(assignment.startMonth, assignment.endMonth, effectiveMonth) && eligibleMonth(assignment.teacher.startMonth, assignment.teacher.endMonth, effectiveMonth) && assignment.teacher.subjectTags.some(tag => tag.subjectId === e.subjectId);
    return { enrollmentId: e.id, subject: e.subject.name, code: e.subject.code, from: e.feePlan.level, to, fee: rate?.amount ?? null, targetPlanId: target?.id ?? null, teacherId: carries ? assignment.teacherId : null, teacher: carries ? assignment.teacher.name : "Assign teacher after progression", teacherEndMonth: carries ? assignment.teacher.endMonth : null, endMonth: e.endMonth };
  });
  // Changes to dates, prices, teacher tags or assignments invalidate the review.
  const fingerprint = crypto.createHash("sha256").update(JSON.stringify({ studentId, active: student.active, effectiveMonth, rows, issues, source: source.map(e => ({ id: e.id, start: e.startMonth, end: e.endMonth, assignments: e.teachingAssignments.map(a => ({ id: a.id, teacherId: a.teacherId, start: a.startMonth, end: a.endMonth })) })) })).digest("hex");
  return { fingerprint, effectiveMonth, rows, issues };
}
export async function advanceStudentYear(tx: Prisma.TransactionClient, actorId: string, studentId: string, effectiveMonth: string, fingerprint: string) {
  await assertFinanceAccess(tx, actorId, "student.progress");
  await tx.$queryRaw`SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR UPDATE`;
  const preview = await previewStudentProgression(tx, studentId, effectiveMonth);
  if (preview.fingerprint !== fingerprint) throw new Error("The student, fees or teaching setup changed. Preview the progression again before saving.");
  if (preview.issues.length) throw new Error(preview.issues.join(" "));
  for (const row of preview.rows) {
    const old = await tx.studentEnrollment.findUniqueOrThrow({ where: { id: row.enrollmentId }, include: { teachingAssignments: true } });
    const continuing = old.teachingAssignments.filter(a => a.startMonth < effectiveMonth && (!a.endMonth || a.endMonth > effectiveMonth));
    for (const a of continuing) await assertTeacherEditable(tx, a.teacherId, effectiveMonth);
    if (row.teacherId) await assertTeacherEditable(tx, row.teacherId, effectiveMonth);
    await tx.studentEnrollment.update({ where: { id: old.id }, data: { endMonth: effectiveMonth } });
    for (const a of continuing) await tx.teachingAssignment.update({ where: { id: a.id }, data: { endMonth: effectiveMonth } });
    const created = await tx.studentEnrollment.create({ data: { studentId, subjectId: old.subjectId, feePlanId: row.targetPlanId!, startMonth: effectiveMonth, endMonth: row.endMonth } });
    if (row.teacherId) {
      const previousAssignment = continuing.find(a => a.teacherId === row.teacherId)!;
      await tx.teachingAssignment.create({ data: { teacherId: row.teacherId, enrollmentId: created.id, startMonth: effectiveMonth, endMonth: [row.endMonth, previousAssignment.endMonth, row.teacherEndMonth].filter((m): m is string => Boolean(m)).sort()[0] ?? null } });
    }
  }
  return preview.rows.length;
}
