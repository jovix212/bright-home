"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { FEATURES } from "@/config/features";
import { announceMonthIfComplete } from "@/lib/announcements";
import { requestOrigin } from "@/lib/request-origin";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { requireStudentBillingAccess } from "@/lib/billing-access";
import { resolveMonthly, issueMonthly, type MonthlyPreview, type MiscLine } from "@/lib/tuition-billing";
import { isValidDateInput } from "@/lib/date-range";
import { lineAmount, validMonth } from "@/lib/tuition-calculation";

export type MonthlyResult = { studentId: string; invoiceId?: string; existing?: boolean; error?: string };

function checkBatch(ids: string[], month: string) {
  if (!validMonth(month) || !ids.length || ids.length > 25 || new Set(ids).size !== ids.length) throw new Error("Choose a valid month and 1–25 distinct students per group.");
}

export async function previewMonthlyInvoices(ids: string[], month: string): Promise<MonthlyPreview[]> {
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  checkBatch(ids, month);
  // Authorise the whole group before loading any student detail.
  for (const id of ids) await requireStudentBillingAccess(id, user);
  return Promise.all(ids.map(async studentId => {
    try { return await resolveMonthly(studentId, month); }
    catch (error) { return { studentId, studentName: "", billingMonth: month, lines: [], total: 0, fingerprint: "", error: error instanceof Error ? error.message : "Unable to preview student fees." }; }
  }));
}

export async function issueMonthlyInvoices(input: {
  month: string; issueDate: string; dueDate: string; notes: string;
  students: { studentId: string; fingerprint: string; extras: MiscLine[] }[];
}): Promise<MonthlyResult[]> {
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  checkBatch(input.students.map(s => s.studentId), input.month);
  if (!isValidDateInput(input.issueDate) || (input.dueDate && (!isValidDateInput(input.dueDate) || input.dueDate < input.issueDate))) throw new Error("Choose valid issue/due dates; due date must not precede issue date.");
  if (input.notes.length > 2000) throw new Error("Notes must be under 2,000 characters.");
  const canMisc = await hasPermission(user, "invoice.misc.add");
  for (const entry of input.students) {
    await requireStudentBillingAccess(entry.studentId, user);
    if (!Array.isArray(entry.extras) || entry.extras.length > 30) throw new Error("Too many miscellaneous rows.");
    if (entry.extras.length && !canMisc) throw new Error("You are not authorised to add miscellaneous charges.");
    for (const extra of entry.extras) {
      if (typeof extra.description !== "string" || !extra.description.trim() || extra.description.length > 500) throw new Error("Each miscellaneous charge needs a description under 500 characters.");
      lineAmount(extra.unitPrice, extra.quantity);
    }
  }
  const results: MonthlyResult[] = [];
  for (const entry of input.students) {
    try {
      // Keep completed results if access is revoked partway through this group.
      const actor = await requirePermission("invoice.monthly.create");
      await requireStudentBillingAccess(entry.studentId, actor);
      if (entry.extras.length && !(await hasPermission(actor, "invoice.misc.add"))) throw new Error("Miscellaneous-charge permission has been revoked.");
      const issued = await issueMonthly({ studentId: entry.studentId, month: input.month, fingerprint: entry.fingerprint,
        extras: entry.extras.map(e => ({ ...e, description: e.description.trim() })),
        issueDate: new Date(`${input.issueDate}T00:00:00+08:00`),
        dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00+08:00`) : null,
        notes: input.notes.trim() || null, userId: actor.id });
      results.push({ studentId: entry.studentId, invoiceId: issued.id, existing: issued.existing });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to issue invoice.";
      results.push({ studentId: entry.studentId, error: message.startsWith("NEXT_") ? "Billing access changed. Ask the owner to review your access." : (error as { code?: string }).code ? "Unable to issue this invoice. Preview and retry; existing monthly charges will not duplicate." : message });
    }
  }
  // The last group of the month tells parents on Telegram, once, after the response is sent.
  if (FEATURES.announcements && results.some(r => r.invoiceId && !r.existing)) {
    const origin = await requestOrigin();
    if (origin) after(() => announceMonthIfComplete(input.month, origin, user));
  }
  revalidatePath("/invoices", "layout"); revalidatePath("/students", "layout"); revalidatePath("/payments", "layout"); revalidatePath("/reports", "layout"); revalidatePath("/");
  return results;
}
