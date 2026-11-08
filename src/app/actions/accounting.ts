"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { closeMonth, reopenMonth } from "@/lib/accounting-periods";
import { rebuildLedger } from "@/lib/accounting";
import { reconcileLedger } from "@/lib/accounting-check";
import { auditAfterCommit } from "@/lib/audit-log";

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

/**
 * Rebuilds the books from the records: the first backfill after the module is
 * switched on, and the repair when the checks disagree. Closed months are kept.
 * Offered only while the checks disagree, so it cannot run needlessly.
 */
export async function rebuildBooks(): Promise<PeriodResult> {
  requireFeature("accounting");
  const actor = await requireAdmin();
  try {
    if ((await reconcileLedger(prisma)).every(c => c.ok)) return { ok: false, error: "The books already agree with the records. Nothing to rebuild." };
    const started = Date.now();
    const { entries } = await rebuildLedger(prisma);
    const failed = (await reconcileLedger(prisma)).filter(c => !c.ok);
    await auditAfterCommit(prisma, { entity: "Ledger", entityId: "books", action: "REBUILD", actor, summary: `Rebuilt the books from the records: ${entries} journal entries in ${Math.round((Date.now() - started) / 1000)} s${failed.length ? `; still not matching: ${failed.map(c => c.name).join("; ")}` : "; all checks agree"}` });
    if (failed.length) return { ok: false, error: `Rebuilt, but these still don't match: ${failed.map(c => c.name).join("; ")}. Contact your developer.` };
    return done(`Books rebuilt: ${entries.toLocaleString("en-MY")} entries, and every check agrees.`);
  } catch (error) { return failed(error); }
}
