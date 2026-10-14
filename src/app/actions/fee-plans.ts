"use server";
import crypto from "node:crypto";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { type ActionState, actionError, toFieldErrors } from "@/lib/forms";
import { validMonth } from "@/lib/tuition-calculation";

async function owner() { requireFeature("tuitionBilling"); await requireAdmin(); }
const code = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens or underscores.");

export async function createSubject(_prev: ActionState, form: FormData): Promise<ActionState> {
  await owner();
  const parsed = z.object({ code, name: z.string().trim().min(1).max(120) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return toFieldErrors(parsed.error);
  if (await prisma.subject.findUnique({ where: { code: parsed.data.code } })) return actionError("That subject code already exists.");
  await prisma.subject.create({ data: parsed.data });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function createFeePlan(_prev: ActionState, form: FormData): Promise<ActionState> {
  await owner();
  const parsed = z.object({ code, label: z.string().trim().min(1).max(160), subjectId: z.string().min(1),
    level: z.string().trim().min(1).max(80), mode: z.string().trim().max(80) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return toFieldErrors(parsed.error);
  if (!(await prisma.subject.findFirst({ where: { id: parsed.data.subjectId, active: true } }))) return actionError("Choose an active subject.");
  if (await prisma.feePlan.findUnique({ where: { code: parsed.data.code } })) return actionError("That price-tag code already exists.");
  await prisma.feePlan.create({ data: parsed.data });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function addFeeRate(_prev: ActionState, form: FormData): Promise<ActionState> {
  await owner();
  const parsed = z.object({ feePlanId: z.string().min(1), effectiveMonth: z.string().refine(validMonth, "Choose a valid month."),
    amount: z.coerce.number().finite().nonnegative() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return toFieldErrors(parsed.error);
  if (!(await prisma.feePlan.findUnique({ where: { id: parsed.data.feePlanId } }))) return actionError("Price tag not found.");
  if (await prisma.feePlanRate.findUnique({ where: { feePlanId_effectiveMonth: {
    feePlanId: parsed.data.feePlanId, effectiveMonth: parsed.data.effectiveMonth,
  } } })) return actionError("A rate already exists for this month. Add a new effective month to preserve rate history.");
  await prisma.feePlanRate.create({ data: { ...parsed.data, amount: Math.round(parsed.data.amount * 100) / 100 } });
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function setCatalogueActive(_prev: ActionState, form: FormData): Promise<ActionState> {
  await owner();
  const id = String(form.get("id") ?? ""); const active = form.get("active") === "true";
  if (form.get("kind") === "subject") await prisma.subject.update({ where: { id }, data: { active } });
  else if (form.get("kind") === "plan") await prisma.feePlan.update({ where: { id }, data: { active } });
  else return actionError("Invalid catalogue entry.");
  revalidatePath("/settings/subject-fees"); return { status: "idle" };
}

export async function saveFeeMatrix(input: { month: string; mode: string; cells: { subjectId: string; level: string; amount: number }[] }): Promise<{ error?: string }> {
  await owner();
  const parsed = z.object({ month: z.string().refine(validMonth), mode: z.string().trim().max(80), cells: z.array(z.object({
    subjectId: z.string().min(1), level: z.string().trim().min(1).max(80), amount: z.number().finite().nonnegative().max(1_000_000),
  })).min(1).max(500) }).safeParse(input);
  if (!parsed.success) return { error: "Enter valid prices and an effective month." };
  const { month, mode, cells } = parsed.data;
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
        const plans = await tx.feePlan.findMany({ where: { subjectId: cell.subjectId, level: cell.level, mode, active: true } });
        if (plans.length > 1) throw new Error(`${subject.name}, ${cell.level} has multiple price tags. Use a distinct class mode for each.`);
        const plan = plans[0] ?? await tx.feePlan.create({ data: { subjectId: subject.id, level: cell.level, mode,
          code: `fee-${crypto.randomUUID()}`, label: `${subject.name} · ${cell.level}${mode ? ` · ${mode}` : ""}` } });
        const existing = await tx.feePlanRate.findUnique({ where: { feePlanId_effectiveMonth: { feePlanId: plan.id, effectiveMonth: month } } });
        const amount = Math.round(cell.amount * 100) / 100;
        if (existing) {
          if (existing.amount !== amount) throw new Error(`${subject.name}, ${cell.level} already has a saved rate for ${month}. Choose a new effective month to preserve its price history.`);
        } else await tx.feePlanRate.create({ data: { feePlanId: plan.id, effectiveMonth: month, amount } });
      }
    });
  } catch (error) { return { error: (error as { code?: string }).code ? "The table could not be saved. Reload and try again." : error instanceof Error ? error.message : "Unable to save prices." }; }
  revalidatePath("/settings/subject-fees"); revalidatePath("/students", "layout"); revalidatePath("/invoices/monthly");
  return {};
}
