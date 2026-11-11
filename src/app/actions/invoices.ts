"use server";

import { revalidatePath } from "next/cache";
import { writeAudit, auditAfterCommit, auditMoney } from "@/lib/audit-log";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { isValidDateInput } from "@/lib/date-range";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";
import { FEATURES } from "@/config/features";
import { applyAvailableStudentCredit } from "@/lib/student-accounts";
import { serializable, assertFinanceAccess } from "@/lib/teacher-service";
import { postInvoice } from "@/lib/accounting";
import { INVOICE, INVOICE_START } from "@/lib/lifecycles";

interface ItemInput {
  description: string;
  unitPriceLabel: string | null;
  unitPrice: number;
  quantity: number;
}

function parseItemsFromForm(formData: FormData): ItemInput[] {
  const descs = formData.getAll("itemDescription").map(String);
  const labels = formData.getAll("itemPriceLabel").map(String);
  const prices = formData.getAll("itemUnitPrice").map((v) => Number(v));
  const qtys = formData.getAll("itemQuantity").map((v) => Number(v));
  const items: ItemInput[] = [];
  for (let i = 0; i < descs.length; i++) {
    const description = descs[i]?.trim();
    if (!description) continue;
    items.push({
      description,
      unitPriceLabel: labels[i]?.trim() || null,
      unitPrice: prices[i],
      quantity: qtys[i],
    });
  }
  return items;
}

const invoiceSchema = z.object({
  issueDate: z.string().trim().refine(isValidDateInput, "Enter a valid issue date."),
  dueDate: z.string().trim().refine((value) => !value || isValidDateInput(value), "Enter a valid due date."),
  notes: z.string().trim().transform((v) => v || null),
});

export async function createInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("invoicing");
  const user = await requirePermission("invoice.create");
  const studentIds = [...new Set(formData.getAll("studentId").map(String).filter(Boolean))];
  const parsed = invoiceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const { issueDate: issueDateStr, dueDate: dueDateStr, notes } = parsed.data;
  const items = parseItemsFromForm(formData);

  if (studentIds.length === 0) return actionError("Pick at least one student.");
  if (items.length === 0) return actionError("At least one line item is required.");
  if (items.some((item) =>
    !Number.isFinite(item.unitPrice) || item.unitPrice < 0 ||
    !Number.isFinite(item.quantity) || item.quantity <= 0 ||
    !Number.isFinite(item.unitPrice * item.quantity * 100)
  )) {
    return actionError("Each line item needs a non-negative price and a positive quantity.");
  }
  if (dueDateStr && dueDateStr < issueDateStr) {
    return actionError("Due date cannot be before the issue date.");
  }
  const issueDate = new Date(issueDateStr);
  const dueDate   = dueDateStr   ? new Date(dueDateStr)   : null;

  const created = await prisma.$transaction(async (tx) => {
    const ids: string[] = [];
    for (const studentId of studentIds) {
      const { invoiceCounter: number } = await tx.orgSettings.update({
        where: { id: 1 },
        data: { invoiceCounter: { increment: 1 } },
      });
      const invoice = await tx.invoice.create({
        data: {
          number,
          studentId,
          issueDate,
          dueDate,
          notes,
          createdById: user.id,
          status: INVOICE_START.manual,
          items: {
            create: items.map((it, idx) => ({
              description: it.description,
              unitPriceLabel: it.unitPriceLabel,
              unitPrice: it.unitPrice,
              quantity: it.quantity,
              amount: Math.round(it.unitPrice * it.quantity * 100) / 100,
              sortOrder: idx,
            })),
          },
        },
      });
      ids.push(invoice.id);
      const total = Math.round(items.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0) * 100) / 100;
      await writeAudit(tx, { entity: "Invoice", entityId: invoice.id, studentId, action: "CREATE", actor: user, summary: `Created draft invoice #${number} for ${auditMoney(total)} (${items.map(i => i.description).join(", ").slice(0, 200)})` });
    }
    return ids;
  });

  await setFlash(
    created.length === 1 ? "Invoice created" : `${created.length} invoices created`,
  );
  revalidatePath("/invoices");
  revalidatePath("/");
  if (created.length === 1) redirect(`/invoices/${created[0]}`);
  redirect("/invoices");
}

export async function markInvoiceSent(formData: FormData) {
  requireFeature("invoicing");
  const user = await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  const { studentId, applied } = await serializable(async tx => {
    await assertFinanceAccess(tx, user.id, "invoice.status");
    const result = await tx.invoice.updateMany({ where: { id, status: { in: [...INVOICE.issue.from] } }, data: { status: INVOICE.issue.to } });
    if (result.count !== 1) throw new Error("Only draft invoices can be marked as sent.");
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id }, select: { studentId: true, number: true } });
    await postInvoice(tx, id);
    await writeAudit(tx, { entity: "Invoice", entityId: id, studentId: invoice.studentId, action: "STATUS", actor: user, summary: `Issued invoice #${invoice.number}`, changes: [{ field: "status", label: "Status", from: "Draft", to: "Sent" }] });
    const applied = FEATURES.studentAccounts ? await applyAvailableStudentCredit(tx, invoice.studentId, user.id) : 0;
    return { studentId: invoice.studentId, applied };
  });
  await setFlash(applied > 0 ? "Invoice issued; existing credit applied" : "Marked as sent");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices", "layout");
  revalidatePath("/payments", "layout");
  revalidatePath(`/students/${studentId}`);
  revalidatePath("/reports", "layout");
  revalidatePath("/");
}

export async function markInvoicePaid(formData: FormData) {
  requireFeature("invoicing");
  const actor = await requirePermission("invoice.status");
  if (FEATURES.studentAccounts) throw new Error("Record the payment or apply existing credit from the student's account so the balance and receipt stay linked.");
  const id = String(formData.get("id") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const paymentProofUrl = String(formData.get("paymentProofUrl") ?? "").trim() || null;
  if (!id) throw new Error("Invoice id required.");
  const result = await prisma.$transaction(async tx => {
    const updated = await tx.invoice.updateMany({
      where: { id, status: { in: [...INVOICE.markPaidByHand.from] } },
      data: {
        status: INVOICE.markPaidByHand.to,
        paidAt: new Date(),
        paymentMethod,
        paymentProofUrl,
      },
    });
    if (updated.count === 1) await postInvoice(tx, id);
    return updated;
  });
  if (result.count !== 1) throw new Error("Invoice is already paid or no longer exists.");
  const paidInvoice = await prisma.invoice.findUnique({ where: { id }, select: { number: true, studentId: true } });
  await auditAfterCommit(prisma, { entity: "Invoice", entityId: id, studentId: paidInvoice?.studentId, action: "STATUS", actor, summary: `Marked invoice #${paidInvoice?.number ?? ""} as paid${paymentMethod ? ` (${paymentMethod})` : ""}`, changes: [{ field: "status", label: "Status", from: null, to: "Paid" }] });
  await setFlash("Marked as paid — receipt generated");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
  revalidatePath("/");
}

export async function reopenInvoice(formData: FormData) {
  requireFeature("invoicing");
  const actor = await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  // Only an invoice marked paid by hand comes back as a draft; one with recorded payments needs a payment correction.
  // Checked and moved in one serializable transaction, so a payment recorded meanwhile can't slip past.
  const reopened = await serializable(async tx => {
    if (await tx.paymentAllocation.findFirst({ where: { invoiceId: id }, select: { id: true } })) throw new Error("This invoice has recorded payments. It cannot be reopened without a separate payment correction.");
    const moved = await tx.invoice.updateMany({ where: { id, status: { in: [...INVOICE.reopenToDraft.from] } }, data: { status: INVOICE.reopenToDraft.to, paidAt: null, paymentMethod: null, paymentProofUrl: null } });
    if (moved.count !== 1) throw new Error("Only an invoice marked paid by hand can be re-opened. Reload the page.");
    await postInvoice(tx, id); // a draft carries no ledger entry
    return tx.invoice.findUniqueOrThrow({ where: { id }, select: { number: true, studentId: true } });
  });
  await auditAfterCommit(prisma, { entity: "Invoice", entityId: id, studentId: reopened.studentId, action: "STATUS", actor, summary: `Re-opened invoice #${reopened.number} as a draft`, changes: [{ field: "status", label: "Status", from: "Paid", to: "Draft" }] });
  await setFlash("Invoice re-opened", "info");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
}

export async function deleteInvoice(formData: FormData) {
  requireFeature("invoicing");
  const actor = await requirePermission("invoice.delete");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  // The rules are checked inside the same serializable transaction as the delete, so a payment recorded meanwhile can't slip past.
  await serializable(async tx => {
    const invoice = await tx.invoice.findUnique({ where: { id }, select: { billingMonth: true, number: true, studentId: true, items: { select: { amount: true } } } });
    if (!invoice) throw new Error("This invoice has already been deleted. Reload the page.");
    if (invoice.billingMonth) throw new Error("Monthly invoices cannot be deleted or reissued. Ask the owner to review the existing document.");
    if (await tx.paymentAllocation.findFirst({ where: { invoiceId: id }, select: { id: true } })) throw new Error("Invoices with recorded payments cannot be deleted.");
    await tx.invoice.delete({ where: { id } });
    await postInvoice(tx, id); // removes any entry left for this invoice
    await writeAudit(tx, { entity: "Invoice", entityId: id, studentId: invoice.studentId, action: "DELETE", actor, summary: `Deleted invoice #${invoice.number} (${auditMoney(invoice.items.reduce((s, i) => s + i.amount, 0))})` });
  });
  await setFlash("Invoice deleted", "info");
  revalidatePath("/invoices");
  redirect("/invoices");
}
