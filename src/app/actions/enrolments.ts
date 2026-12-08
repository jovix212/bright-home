"use server";
import { writeAudit, changed } from "@/lib/audit-log";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { setFlash } from "@/lib/flash";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { type ActionState, actionError } from "@/lib/forms";
import { assertFinanceAccess } from "@/lib/teacher-service";
import { monthsOverlap, validMonth } from "@/lib/tuition-calculation";

export async function saveEnrollment(_prev: ActionState, form: FormData): Promise<ActionState> {
  requireFeature("tuitionBilling"); const actor = await requirePermission("student.subject.manage"); if (actor.role === "TEACHER") throw new Error("Authorised staff access required.");
  const studentId = String(form.get("studentId") ?? "");
  const id = String(form.get("id") ?? "");
  const feePlanId = String(form.get("feePlanId") ?? "");
  const startMonth = String(form.get("startMonth") ?? ""); const endMonth = String(form.get("endMonth") ?? "") || null;
  if (!validMonth(startMonth) || (endMonth && (!validMonth(endMonth) || endMonth <= startMonth))) return actionError("Use valid months; end month must be after start month and is not billed.");
  try {
    await prisma.$transaction(async tx => {
      await assertFinanceAccess(tx, actor.id, "student.subject.manage");
      // Serialize edits for a student's roster, so parallel forms cannot create overlapping subject enrolments.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR UPDATE`;
      if (!locked.length) throw new Error("Student not found.");
      const plan = await tx.feePlan.findUnique({ where: { id: feePlanId }, include: { subject: true } });
      if (!plan || !plan.active || !plan.subject.active) throw new Error("Choose a subject that has a fee and is switched on.");
      if (id) {
        const existing = await tx.studentEnrollment.findUnique({ where: { id } });
        if (!existing || existing.studentId !== studentId || existing.feePlanId !== feePlanId) throw new Error("This subject doesn’t belong to this student any more. Refresh and try again.");
      }
      const others = await tx.studentEnrollment.findMany({ where: { studentId, subjectId: plan.subjectId, ...(id ? { id: { not: id } } : {}) } });
      if (others.some(e => monthsOverlap(startMonth, endMonth, e.startMonth, e.endMonth))) throw new Error("This student's subject enrolment overlaps an existing one. End the earlier enrolment before adding its replacement.");
      const before = id ? await tx.studentEnrollment.findUnique({ where: { id } }) : null;
      if (id) await tx.studentEnrollment.update({ where: { id }, data: { startMonth, endMonth } });
      else await tx.studentEnrollment.create({ data: { studentId, subjectId: plan.subjectId, feePlanId, startMonth, endMonth } });
      await writeAudit(tx, { entity: "Enrollment", entityId: id || plan.id, studentId, action: id ? "UPDATE" : "CREATE", actor, summary: `${id ? "Changed dates for" : "Enrolled in"} ${plan.label}`,
        changes: changed({ startMonth: "Start month", endMonth: "First month not billed" }, before, { startMonth, endMonth }) });
    });
  } catch (error) { return actionError((error as { code?: string }).code ? "Unable to save enrolment. Please retry." : error instanceof Error ? error.message : "Unable to save enrolment."); }
  revalidatePath(`/students/${studentId}`); revalidatePath("/invoices/monthly"); revalidatePath("/teachers", "layout"); revalidatePath("/reports"); return { status: "idle" };
}

/** Stop a subject after a given month with one confirmed click (Leo, 28 Nov: "edit or delete button on the right").
 *  Same rules as saving dates: the last billed month stays, past invoices are untouched. */
export async function stopEnrollment(form: FormData) {
  const studentId = String(form.get("studentId") ?? ""), lastMonth = String(form.get("lastMonth") ?? "");
  const wanted = String(form.get("back") ?? "");
  const back = /^\/students\/[A-Za-z0-9_\-/?=&%.]*$/.test(wanted) ? wanted : `/students/${encodeURIComponent(studentId)}?tab=subjects`;
  let message = "Choose a valid month.";
  if (validMonth(lastMonth)) {
    const next = new Date(`${lastMonth}-01T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + 1);
    const data = new FormData();
    for (const key of ["id", "studentId", "feePlanId", "startMonth"]) data.set(key, String(form.get(key) ?? ""));
    data.set("endMonth", next.toISOString().slice(0, 7));
    const result = await saveEnrollment({ status: "idle" }, data);
    message = result.status === "error" ? result.message ?? "The subject could not be stopped." : "";
  }
  await setFlash(message || `Subject stopped after ${lastMonth}. Earlier invoices are unchanged.`, message ? "error" : "info");
  redirect(back);
}

export async function assignStudentSubjects(input: { studentId: string; startMonth: string; planIds: string[] }): Promise<{ error?: string }> {
  requireFeature("tuitionBilling"); const actor = await requirePermission("student.subject.manage"); if (actor.role === "TEACHER") throw new Error("Authorised staff access required.");
  if (!validMonth(input.startMonth) || !Array.isArray(input.planIds) || !input.planIds.length || input.planIds.length > 30 || new Set(input.planIds).size !== input.planIds.length) return { error: "Choose at least one subject and a valid start month." };
  try {
    await prisma.$transaction(async tx => {
      await assertFinanceAccess(tx, actor.id, "student.subject.manage");
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Student" WHERE "id" = ${input.studentId} FOR UPDATE`;
      if (!locked.length) throw new Error("Student not found.");
      const student = await tx.student.findUnique({ where: { id: input.studentId } });
      if (!student?.active) throw new Error("Reactivate the student before assigning new subjects.");
      const plans = await tx.feePlan.findMany({ where: { id: { in: input.planIds }, active: true, subject: { active: true } }, include: { subject: true, rates: true } });
      if (plans.length !== input.planIds.length || new Set(plans.map(p => p.subjectId)).size !== plans.length) throw new Error("Choose one active price per subject.");
      const others = await tx.studentEnrollment.findMany({ where: { studentId: input.studentId } });
      for (const plan of plans) {
        if (!plan.rates.some(r => r.effectiveMonth <= input.startMonth)) throw new Error(`${plan.subject.name} has no price for the start month. Set it in Subject fees first.`);
        if (others.some(e => e.subjectId === plan.subjectId && monthsOverlap(input.startMonth, null, e.startMonth, e.endMonth))) throw new Error(`${plan.subject.name} is already enrolled during that period. End its earlier enrolment first.`);
        await tx.studentEnrollment.create({ data: { studentId: input.studentId, subjectId: plan.subjectId, feePlanId: plan.id, startMonth: input.startMonth } });
      }
      await writeAudit(tx, { entity: "Enrollment", entityId: input.studentId, studentId: input.studentId, action: "CREATE", actor, summary: `Enrolled from ${input.startMonth} in ${plans.map(p => p.label).join(", ")}` });
    });
  } catch (error) { return { error: (error as { code?: string }).code ? "Subjects could not be saved. Reload and try again." : error instanceof Error ? error.message : "Unable to assign subjects." }; }
  revalidatePath(`/students/${input.studentId}`); revalidatePath("/invoices/monthly"); revalidatePath("/teachers", "layout"); revalidatePath("/reports"); return {};
}

/**
 * Remove a subject that was added by mistake. Only possible while nothing depends on it:
 * no invoice line, no attendance mark, and no approved teacher statement that could include it.
 * Otherwise the subject is ended with "First month not billed", so history stays intact.
 */
export async function removeEnrollment(form: FormData) {
  requireFeature("tuitionBilling"); const actor = await requirePermission("student.subject.manage"); if (actor.role === "TEACHER") throw new Error("Authorised staff access required.");
  const id = String(form.get("id") ?? ""), studentId = String(form.get("studentId") ?? "");
  const wanted = String(form.get("back") ?? "");
  const back = /^\/students\/[A-Za-z0-9_\-/?=&%.]*$/.test(wanted) ? wanted : `/students/${encodeURIComponent(studentId)}?tab=subjects`;
  let message = "", removed = "";
  try {
    await prisma.$transaction(async tx => {
      await assertFinanceAccess(tx, actor.id, "student.subject.manage");
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR UPDATE`;
      if (!locked.length) throw new Error("Student not found.");
      const e = await tx.studentEnrollment.findUnique({ where: { id }, include: { feePlan: true, teachingAssignments: { select: { teacherId: true, startMonth: true } }, _count: { select: { items: true, attendance: true } } } });
      if (!e || e.studentId !== studentId) throw new Error("This subject was already removed. Refresh the page.");
      if (e._count.items) throw new Error(`${e.feePlan.label} is on an invoice, so it can’t be removed. To stop it, set “First month not billed”.`);
      if (e._count.attendance) throw new Error(`${e.feePlan.label} has attendance marks, so it can’t be removed. To stop it, set “First month not billed”.`);
      for (const a of e.teachingAssignments) {
        const approved = await tx.teacherStatement.findFirst({ where: { teacherId: a.teacherId, month: { gte: a.startMonth } }, select: { month: true } });
        if (approved) throw new Error(`${e.feePlan.label} is part of a teacher’s approved pay for ${approved.month}, so it can’t be removed. To stop it, set “First month not billed”.`);
      }
      await tx.teachingAssignment.deleteMany({ where: { enrollmentId: id } });
      await tx.studentEnrollment.delete({ where: { id } });
      await writeAudit(tx, { entity: "Enrollment", entityId: id, studentId, action: "DELETE", actor, summary: `Removed ${e.feePlan.label} (added by mistake; never invoiced)`,
        changes: [{ field: "startMonth", label: "Start month", from: e.startMonth, to: null }] });
      removed = e.feePlan.label;
    });
  } catch (error) { message = (error as { code?: string }).code ? "The subject could not be removed. Reload and try again." : error instanceof Error ? error.message : "The subject could not be removed."; }
  await setFlash(removed ? `${removed} removed` : message, removed ? "info" : "error");
  revalidatePath(`/students/${studentId}`); revalidatePath("/invoices/monthly"); revalidatePath("/teachers", "layout"); revalidatePath("/reports");
  redirect(back);
}
