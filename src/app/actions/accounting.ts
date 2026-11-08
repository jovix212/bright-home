"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { closeMonth, reopenMonth } from "@/lib/accounting-periods";
import { rebuildLedgerStep, type RebuildCursor } from "@/lib/accounting";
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

export type RebuildResult =
  | { ok: true; done: true; message: string }
  | { ok: true; done: false; next: RebuildCursor; progress: string }
  | { ok: false; error: string };

/**
 * One step of rebuilding the books from the records (about 45 seconds of work).
 * The button calls it again with `next` until done, so no request runs long and
 * an interrupted run can simply be started again. Closed months are kept.
 * Offered only while the checks disagree, so it cannot run needlessly.
 */
export async function rebuildBooksStep(cursor: RebuildCursor | null): Promise<RebuildResult> {
  requireFeature("accounting");
  const actor = await requireAdmin();
  try {
    if (cursor !== null && (typeof cursor !== "object" || !Number.isInteger(cursor.step) || cursor.step < 0 || cursor.step > 20 || typeof cursor.after !== "string" || cursor.after.length > 120)) return { ok: false, error: "Start the rebuild again." };
    if (!cursor && (await reconcileLedger(prisma)).every(c => c.ok)) return { ok: false, error: "The books already agree with the records. Nothing to rebuild." };
    const step = await rebuildLedgerStep(prisma, cursor);
    if (step.next) return { ok: true, done: false, next: step.next, progress: step.total ? `${step.label}: ${step.done.toLocaleString("en-MY")} of ${step.total.toLocaleString("en-MY")}` : `${step.label}…` };
    const failed = (await reconcileLedger(prisma)).filter(c => !c.ok);
    const entries = await prisma.journalEntry.count();
    await auditAfterCommit(prisma, { entity: "Ledger", entityId: "books", action: "REBUILD", actor, summary: `Rebuilt the books from the records: ${entries} journal entries${failed.length ? `; still not matching: ${failed.map(c => c.name).join("; ")}` : "; all checks agree"}` });
    if (failed.length) return { ok: false, error: `Rebuilt, but these still don't match: ${failed.map(c => c.name).join("; ")}. Contact your developer.` };
    revalidatePath("/settings/accounts"); revalidatePath("/reports/accounts");
    return { ok: true, done: true, message: `Books rebuilt: ${entries.toLocaleString("en-MY")} entries, and every check agrees.` };
  } catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Something went wrong." }; }
}
