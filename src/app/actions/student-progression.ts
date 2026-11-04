"use server";
import { writeAudit } from "@/lib/audit-log";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { serializable } from "@/lib/teacher-service";
import { previewStudentProgression, advanceStudentYear } from "@/lib/student-progression";
import { revalidatePath } from "next/cache";
import { z } from "zod";
const input = z.object({ studentId: z.string().min(1).max(150), effectiveMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });
export async function previewYearProgression(data: { studentId: string; effectiveMonth: string }) {
  requireFeature("tuitionBilling"); const user = await requirePermission("student.progress");
  if (user.role === "TEACHER") return { error: "Only authorised centre staff can advance students." };
  try { const parsed = input.parse(data); return { preview: await serializable(tx => previewStudentProgression(tx, parsed.studentId, parsed.effectiveMonth)) }; }
  catch (error) { return { error: error instanceof Error ? error.message : "Unable to preview progression." }; }
}
export async function confirmYearProgression(data: { studentId: string; effectiveMonth: string; fingerprint: string }) {
  requireFeature("tuitionBilling"); const user = await requirePermission("student.progress");
  if (user.role === "TEACHER") return { error: "Only authorised centre staff can advance students." };
  try {
    const parsed = input.extend({ fingerprint: z.string().regex(/^[a-f0-9]{64}$/) }).parse(data);
    const count = await serializable(async tx => {
      const advanced = await advanceStudentYear(tx, user.id, parsed.studentId, parsed.effectiveMonth, parsed.fingerprint);
      await writeAudit(tx, { entity: "Enrollment", entityId: parsed.studentId, studentId: parsed.studentId, action: "PROGRESS", actor: user, summary: `Advanced ${advanced} subject${advanced === 1 ? "" : "s"} to the next school year from ${parsed.effectiveMonth}` });
      return advanced;
    });
    revalidatePath("/students", "layout"); revalidatePath("/teachers", "layout"); revalidatePath("/reports"); revalidatePath("/invoices/monthly");
    return { count };
  } catch (error) { return { error: error instanceof Error ? error.message : "Unable to advance subjects." }; }
}
