"use server";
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
