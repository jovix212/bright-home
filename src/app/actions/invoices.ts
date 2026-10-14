"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { isValidDateInput } from "@/lib/date-range";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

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
  await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  const result = await prisma.invoice.updateMany({
    where: { id, status: "DRAFT" },
    data: { status: "SENT" },
  });
  if (result.count !== 1) throw new Error("Only draft invoices can be marked as sent.");
  await setFlash("Marked as sent");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
}

export async function markInvoicePaid(formData: FormData) {
  requireFeature("invoicing");
  await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const paymentProofUrl = String(formData.get("paymentProofUrl") ?? "").trim() || null;
  if (!id) throw new Error("Invoice id required.");
  const result = await prisma.invoice.updateMany({
    where: { id, status: { in: ["DRAFT", "SENT"] } },
    data: {
      status: "PAID",
      paidAt: new Date(),
      paymentMethod,
      paymentProofUrl,
    },
  });
  if (result.count !== 1) throw new Error("Invoice is already paid or no longer exists.");
  await setFlash("Marked as paid — receipt generated");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
  revalidatePath("/");
}

export async function reopenInvoice(formData: FormData) {
  requireFeature("invoicing");
  await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  await prisma.invoice.update({
    where: { id },
    data: { status: "DRAFT", paidAt: null, paymentMethod: null, paymentProofUrl: null },
  });
  await setFlash("Invoice re-opened", "info");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
}

export async function deleteInvoice(formData: FormData) {
  requireFeature("invoicing");
  await requirePermission("invoice.delete");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  const invoice = await prisma.invoice.findUnique({ where: { id }, select: { billingMonth: true } });
  if (invoice?.billingMonth) throw new Error("Monthly invoices cannot be deleted or reissued. Ask owner to review the existing document.");
  await prisma.invoice.delete({ where: { id } });
  await setFlash("Invoice deleted", "info");
  revalidatePath("/invoices");
  redirect("/invoices");
}
