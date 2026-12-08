"use server";
import crypto from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { setFlash } from "@/lib/flash";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { type ActionState, actionError, toFieldErrors } from "@/lib/forms";
import { validMonth, effectiveRate } from "@/lib/tuition-calculation";
import { writeAudit, auditAfterCommit, auditMoney } from "@/lib/audit-log";
import { subjectNameKey as nameKey } from "@/lib/subject-names";

async function catalogueManager() { requireFeature("tuitionBilling"); const user = await requirePermission("fee.manage"); if (user.role === "TEACHER") throw new Error("Authorised staff access required."); return user; }
const code = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens or underscores.");

// Two subjects with the same name look identical in every picker: a teacher set to teach
// one "Mathematics" was refused for students enrolled in the other. Names must be unique,
// ignoring case and spacing; only the code was unique before.
type SubjectReader = { subject: { findMany: typeof prisma.subject.findMany } };
async function subjectNameClash(name: string, exceptId?: string, client: SubjectReader = prisma) {
  const all = await client.subject.findMany({ where: exceptId ? { id: { not: exceptId } } : {}, select: { name: true, code: true, active: true } });
  const hit = all.find(s => nameKey(s.name) === nameKey(name));
  if (!hit) return null;
  return hit.active ? `A subject named ${hit.name} already exists (code ${hit.code}). Use that one, or give this subject a different name.`
    : `An archived subject is already named ${hit.name} (code ${hit.code}). Restore it in Price history instead of adding a new one.`;
}

export async function createSubject(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await catalogueManager();
  const parsed = z.object({ code, name: z.string().trim().min(1).max(120) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return toFieldErrors(parsed.error);
  if (await prisma.subject.findUnique({ where: { code: parsed.data.code } })) return actionError("That subject code already exists.");
  const clash = await subjectNameClash(parsed.data.name);
  if (clash) return actionError(clash);
  const subject = await prisma.subject.create({ data: parsed.data });
  await auditAfterCommit(prisma, { entity: "Subject", entityId: subject.id, action: "CREATE", actor, summary: `Added subject ${subject.name} (${subject.code})` });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function updateSubject(input: { id: string; name: string; code: string }): Promise<{ error?: string }> {
  const actor = await catalogueManager();
  const parsed = z.object({ id: z.string().min(1), code, name: z.string().trim().min(1).max(120) }).safeParse(input);
  if (!parsed.success) return { error: "Enter a subject name and a valid unique code (letters, numbers, hyphens or underscores)." };
  let clash: string | null = null;
  try {
    await prisma.$transaction(async tx => {
      const { id, name, code } = parsed.data;
      clash = await subjectNameClash(name, id, tx);
      if (clash) return;
      const before = await tx.subject.findUnique({ where: { id } });
      await tx.subject.update({ where: { id }, data: { name, code } });
      await writeAudit(tx, { entity: "Subject", entityId: id, action: "UPDATE", actor, summary: `Renamed subject ${before?.name ?? ""}`, changes: [
        ...(before?.name !== name ? [{ field: "name", label: "Subject name", from: before?.name ?? null, to: name }] : []),
        ...(before?.code !== code ? [{ field: "code", label: "Code", from: before?.code ?? null, to: code }] : []) ] });
      const plans = await tx.feePlan.findMany({ where: { subjectId: id } });
      // Future invoices use the revised name; issued item descriptions remain stored snapshots.
      for (const plan of plans) await tx.feePlan.update({ where: { id: plan.id }, data: { label: `${name} · ${plan.level}` } });
    });
  } catch (error) { return { error: (error as { code?: string }).code === "P2002" ? "That subject code is already used. Choose another code." : "Unable to update the subject. Reload and try again." }; }
  if (clash) return { error: clash };
  revalidatePath("/settings/subject-fees"); revalidatePath("/students", "layout"); revalidatePath("/invoices/monthly");
  return {};
}

export async function createFeePlan(_prev: ActionState, form: FormData): Promise<ActionState> {
  await catalogueManager();
  const parsed = z.object({ code, label: z.string().trim().min(1).max(160), subjectId: z.string().min(1),
    level: z.string().trim().min(1).max(80), mode: z.string().trim().max(80) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return toFieldErrors(parsed.error);
  if (!(await prisma.subject.findFirst({ where: { id: parsed.data.subjectId, active: true } }))) return actionError("Choose an active subject.");
  if (await prisma.feePlan.findUnique({ where: { code: parsed.data.code } })) return actionError("That price-tag code already exists.");
  // A second active fee for the same subject and form shows as a duplicate row when assigning subjects.
  if (await prisma.feePlan.findFirst({ where: { subjectId: parsed.data.subjectId, level: parsed.data.level, mode: parsed.data.mode, active: true } })) return actionError("This subject already has a fee for that form. Change its price on the Subject fees table instead.");
  await prisma.feePlan.create({ data: parsed.data });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function addFeeRate(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await catalogueManager();
  const parsed = z.object({ feePlanId: z.string().min(1), effectiveMonth: z.string().refine(validMonth, "Choose a valid month."),
    amount: z.coerce.number().finite().nonnegative() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return toFieldErrors(parsed.error);
  if (!(await prisma.feePlan.findUnique({ where: { id: parsed.data.feePlanId } }))) return actionError("Price tag not found.");
  if (await prisma.feePlanRate.findUnique({ where: { feePlanId_effectiveMonth: {
    feePlanId: parsed.data.feePlanId, effectiveMonth: parsed.data.effectiveMonth,
  } } })) return actionError("A rate already exists for this month. Add a new effective month to preserve rate history.");
  const plan = await prisma.feePlan.findUnique({ where: { id: parsed.data.feePlanId }, include: { rates: true } });
  const previous = plan ? effectiveRate(plan.rates, parsed.data.effectiveMonth) : undefined;
  const rate = await prisma.feePlanRate.create({ data: { ...parsed.data, amount: Math.round(parsed.data.amount * 100) / 100 } });
  await auditAfterCommit(prisma, { entity: "FeePlan", entityId: parsed.data.feePlanId, action: "PRICE", actor, reason: String(form.get("reason") ?? "") || null,
    summary: `${plan?.label ?? "Price"} from ${rate.effectiveMonth}`, changes: [{ field: "amount", label: `Monthly fee from ${rate.effectiveMonth}`, from: auditMoney(previous?.amount), to: auditMoney(rate.amount) }] });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function setCatalogueActive(_prev: ActionState, form: FormData): Promise<ActionState> {
  const actor = await catalogueManager();
  const id = String(form.get("id") ?? ""); const active = form.get("active") === "true";
  if (active && form.get("kind") === "subject") {
    const subject = await prisma.subject.findUnique({ where: { id }, select: { name: true } });
    const clash = subject && (await prisma.subject.findMany({ where: { id: { not: id }, active: true }, select: { name: true } })).find(s => nameKey(s.name) === nameKey(subject.name));
    if (clash) return actionError(`Another subject is already named ${clash.name}. Rename one of them before restoring this one.`);
  }
  if (active && form.get("kind") === "plan") {
    const plan = await prisma.feePlan.findUnique({ where: { id }, select: { subjectId: true, level: true, mode: true } });
    if (plan && await prisma.feePlan.findFirst({ where: { id: { not: id }, subjectId: plan.subjectId, level: plan.level, mode: plan.mode, active: true } })) return actionError("This subject already has an active fee for that form. Archive that one first.");
  }
  if (form.get("kind") === "subject") await prisma.subject.update({ where: { id }, data: { active } });
  else if (form.get("kind") === "plan") await prisma.feePlan.update({ where: { id }, data: { active } });
  else return actionError("Invalid catalogue entry.");
  await auditAfterCommit(prisma, { entity: form.get("kind") === "subject" ? "Subject" : "FeePlan", entityId: id, action: active ? "RESTORE" : "ARCHIVE", actor, summary: `${active ? "Restored" : "Archived"} a ${form.get("kind") === "subject" ? "subject" : "subject fee"}` });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

/** Delete a subject from Subject fees (Leo, 28 Nov). A subject no student, class or teacher pay
 *  ever used is deleted with its prices and teacher tags; one that was used is hidden instead,
 *  because past invoices, attendance and pay statements still point at it. */
export async function deleteSubject(form: FormData) {
  const actor = await catalogueManager();
  const id = String(form.get("id") ?? "");
  let message = "", tone: "info" | "error" = "info";
  try {
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Subject" WHERE "id" = ${id} FOR UPDATE`;
      const subject = await tx.subject.findUnique({ where: { id }, include: { plans: { select: { id: true } }, _count: { select: { enrollments: true } } } });
      if (!subject) throw new Error("This subject was already deleted. Refresh the page.");
      const planIds = subject.plans.map(p => p.id);
      const used = subject._count.enrollments + await tx.classSession.count({ where: { feePlanId: { in: planIds } } }) + await tx.teacherSubjectRate.count({ where: { feePlanId: { in: planIds } } });
      if (used) {
        await tx.subject.update({ where: { id }, data: { active: false } });
        await writeAudit(tx, { entity: "Subject", entityId: id, action: "ARCHIVE", actor, summary: `Hid subject ${subject.name} (${subject.code}); it has past records` });
        message = `${subject.name} has past enrolments, classes or teacher pay, so it was hidden from all lists instead of deleted. Show it again from Price history.`;
        return;
      }
      await tx.teacherSubject.deleteMany({ where: { subjectId: id } });
      await tx.feePlanRate.deleteMany({ where: { feePlanId: { in: planIds } } });
      await tx.feePlan.deleteMany({ where: { id: { in: planIds } } });
      await tx.subject.delete({ where: { id } });
      await writeAudit(tx, { entity: "Subject", entityId: id, action: "DELETE", actor, summary: `Deleted subject ${subject.name} (${subject.code})` });
      message = `${subject.name} deleted.`;
    });
  } catch (error) { message = (error as { code?: string }).code ? "The subject could not be deleted. Reload and try again." : error instanceof Error ? error.message : "The subject could not be deleted."; tone = "error"; }
  await setFlash(message, tone);
  revalidatePath("/settings/subject-fees"); revalidatePath("/students", "layout"); revalidatePath("/teachers", "layout");
  redirect("/settings/subject-fees");
}

export async function saveFeeMatrix(input: { month: string; cells: { subjectId: string; level: string; amount: number }[]; reason?: string }): Promise<{ error?: string }> {
  const actor = await catalogueManager();
  const parsed = z.object({ month: z.string().refine(validMonth), cells: z.array(z.object({
    subjectId: z.string().min(1), level: z.string().trim().min(1).max(80), amount: z.number().finite().nonnegative().max(1_000_000),
  })).min(1).max(500) }).safeParse(input);
  if (!parsed.success) return { error: "Enter valid prices and an effective month." };
  const { month, cells } = parsed.data;
  if (new Set(cells.map(c => `${c.subjectId}:${c.level}`)).size !== cells.length) return { error: "A price cell was submitted twice." };
  try {
    await prisma.$transaction(async tx => {
      // Lock subjects in stable order to prevent competing saves creating duplicate tags.
      for (const id of [...new Set(cells.map(c => c.subjectId))].sort()) {
        await tx.$queryRaw`SELECT "id" FROM "Subject" WHERE "id" = ${id} FOR UPDATE`;
      }
      for (const cell of cells) {
        const subject = await tx.subject.findUnique({ where: { id: cell.subjectId } });
        if (!subject?.active) throw new Error("A subject was archived. Reload the table before saving.");
        const plans = await tx.feePlan.findMany({ where: { subjectId: cell.subjectId, level: cell.level, mode: "", active: true } });
        if (plans.length > 1) throw new Error(`${subject.name}, ${cell.level} has more than one fee. Archive the extra one in Price history.`);
        const plan = plans[0] ?? await tx.feePlan.create({ data: { subjectId: subject.id, level: cell.level,
          code: `fee-${crypto.randomUUID()}`, label: `${subject.name} · ${cell.level}` } });
        const priorRates = await tx.feePlanRate.findMany({ where: { feePlanId: plan.id } });
        const existing = await tx.feePlanRate.findUnique({ where: { feePlanId_effectiveMonth: { feePlanId: plan.id, effectiveMonth: month } } });
        const amount = Math.round(cell.amount * 100) / 100;
        if (existing) {
          if (existing.amount !== amount) throw new Error(`${subject.name}, ${cell.level} already has a saved rate for ${month}. Choose a new effective month to preserve its price history.`);
        } else {
          const previous = effectiveRate(priorRates, month);
          await tx.feePlanRate.create({ data: { feePlanId: plan.id, effectiveMonth: month, amount } });
          await writeAudit(tx, { entity: "FeePlan", entityId: plan.id, action: "PRICE", actor, reason: input.reason?.slice(0, 300) || null,
            summary: `${subject.name} · ${cell.level} from ${month}`, changes: [{ field: "amount", label: `Monthly fee from ${month}`, from: auditMoney(previous?.amount), to: auditMoney(amount) }] });
        }
      }
    });
  } catch (error) { return { error: (error as { code?: string }).code ? "The table could not be saved. Reload and try again." : error instanceof Error ? error.message : "Unable to save prices." }; }
  revalidatePath("/settings/subject-fees"); revalidatePath("/students", "layout"); revalidatePath("/invoices/monthly");
  return {};
}
