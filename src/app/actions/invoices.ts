"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser, requirePermission } from "@/lib/auth";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

interface ItemInput {
  description: string;
  unitPriceLabel: string | null;
  unitPrice: number;
  quantity: number;
}

// Get next invoice number atomically by incrementing OrgSettings.invoiceCounter.
async function nextInvoiceNumber(): Promise<number> {
  const updated = await prisma.orgSettings.update({
    where: { id: 1 },
    data: { invoiceCounter: { increment: 1 } },
  });
  return updated.invoiceCounter;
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
      unitPrice: Number.isFinite(prices[i]) ? prices[i] : 0,
      quantity: Number.isFinite(qtys[i]) && qtys[i] > 0 ? qtys[i] : 1,
    });
  }
  return items;
}

const invoiceSchema = z.object({
  issueDate: z.string().trim(),
  dueDate: z.string().trim(),
  notes: z.string().trim().transform((v) => v || null),
});

export async function createInvoice(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await requirePermission("invoice.create");
  const studentIds = formData.getAll("studentId").map(String).filter(Boolean);
  const parsed = invoiceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const { issueDate: issueDateStr, dueDate: dueDateStr, notes } = parsed.data;
  const items = parseItemsFromForm(formData);

  if (studentIds.length === 0) return actionError("Pick at least one student.");
  if (items.length === 0) return actionError("At least one line item is required.");
  const issueDate = issueDateStr ? new Date(issueDateStr) : new Date();
  const dueDate   = dueDateStr   ? new Date(dueDateStr)   : null;

  const created: string[] = [];
  for (const studentId of studentIds) {
    const number = await nextInvoiceNumber();
    const invoice = await prisma.invoice.create({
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
    created.push(invoice.id);
  }

  await setFlash(
    created.length === 1 ? "Invoice created" : `${created.length} invoices created`,
  );
  revalidatePath("/invoices");
  revalidatePath("/");
  if (created.length === 1) redirect(`/invoices/${created[0]}`);
  redirect("/invoices");
}

export async function markInvoiceSent(formData: FormData) {
  await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  await prisma.invoice.update({ where: { id }, data: { status: "SENT" } });
  await setFlash("Marked as sent");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
}

export async function markInvoicePaid(formData: FormData) {
  await requirePermission("invoice.status");
  const id = String(formData.get("id") ?? "");
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const paymentProofUrl = String(formData.get("paymentProofUrl") ?? "").trim() || null;
  if (!id) throw new Error("Invoice id required.");
  await prisma.invoice.update({
    where: { id },
    data: {
      status: "PAID",
      paidAt: new Date(),
      paymentMethod,
      paymentProofUrl,
    },
  });
  await setFlash("Marked as paid — receipt generated");
  revalidatePath(`/invoices/${id}`);
  revalidatePath("/invoices");
  revalidatePath("/");
}

export async function reopenInvoice(formData: FormData) {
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
  await requirePermission("invoice.delete");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Invoice id required.");
  await prisma.invoice.delete({ where: { id } });
  await setFlash("Invoice deleted", "info");
  revalidatePath("/invoices");
  redirect("/invoices");
}
