"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { closeMonth, reopenMonth } from "@/lib/accounting-periods";

export type PeriodResult = { ok: true; message: string } | { ok: false; error: string };

const done = (message: string): PeriodResult => { revalidatePath("/settings/accounts"); revalidatePath("/reports/accounts"); return { ok: true, message }; };
const failed = (error: unknown): PeriodResult => ({ ok: false, error: error instanceof Error ? error.message : "Something went wrong." });

export async function closeAccountingMonth(month: string): Promise<PeriodResult> {
  requireFeature("accounting");
  const actor = await requireAdmin();
  try { await closeMonth(prisma, String(month), actor); return done(`${month} is closed. Its figures will not change.`); }
  catch (error) { return failed(error); }
}

export async function reopenAccountingMonth(month: string, reason: string): Promise<PeriodResult> {
  requireFeature("accounting");
  const actor = await requireAdmin();
  try { await reopenMonth(prisma, String(month), String(reason ?? ""), actor); return done(`${month} is open again.`); }
  catch (error) { return failed(error); }
}
