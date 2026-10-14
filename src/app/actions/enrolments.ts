"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { type ActionState, actionError } from "@/lib/forms";
import { monthsOverlap, validMonth } from "@/lib/tuition-calculation";

export async function saveEnrollment(_prev: ActionState, form: FormData): Promise<ActionState> {
  requireFeature("tuitionBilling"); await requireAdmin();
  const studentId = String(form.get("studentId") ?? "");
  const id = String(form.get("id") ?? "");
  const feePlanId = String(form.get("feePlanId") ?? "");
  const startMonth = String(form.get("startMonth") ?? ""); const endMonth = String(form.get("endMonth") ?? "") || null;
  if (!validMonth(startMonth) || (endMonth && (!validMonth(endMonth) || endMonth <= startMonth))) return actionError("Use valid months; end month must be after start month and is not billed.");
  try {
    await prisma.$transaction(async tx => {
      // Serialize edits for a student's roster, so parallel forms cannot create overlapping subject enrolments.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Student" WHERE "id" = ${studentId} FOR UPDATE`;
      if (!locked.length) throw new Error("Student not found.");
      const plan = await tx.feePlan.findUnique({ where: { id: feePlanId }, include: { subject: true } });
      if (!plan || !plan.active || !plan.subject.active) throw new Error("Choose an active subject price tag.");
      if (id) {
        const existing = await tx.studentEnrollment.findUnique({ where: { id } });
        if (!existing || existing.studentId !== studentId || existing.feePlanId !== feePlanId) throw new Error("Enrolment does not match this student and price tag.");
      }
      const others = await tx.studentEnrollment.findMany({ where: { studentId, subjectId: plan.subjectId, ...(id ? { id: { not: id } } : {}) } });
      if (others.some(e => monthsOverlap(startMonth, endMonth, e.startMonth, e.endMonth))) throw new Error("This student's subject enrolment overlaps an existing one. End the earlier enrolment before adding its replacement.");
      if (id) await tx.studentEnrollment.update({ where: { id }, data: { startMonth, endMonth } });
      else await tx.studentEnrollment.create({ data: { studentId, subjectId: plan.subjectId, feePlanId, startMonth, endMonth } });
    });
  } catch (error) { return actionError((error as { code?: string }).code ? "Unable to save enrolment. Please retry." : error instanceof Error ? error.message : "Unable to save enrolment."); }
  revalidatePath(`/students/${studentId}`); revalidatePath("/invoices/monthly"); return { status: "idle" };
}
