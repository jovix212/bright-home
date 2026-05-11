import { prisma } from "./db";
import type { InvoiceRenderData, OrgRenderData, RenderMode } from "./templates/types";

export async function loadRenderData(invoiceId: string): Promise<{
  org: OrgRenderData;
  invoice: InvoiceRenderData;
  mode: RenderMode;
  templateKey: string;
} | null> {
  const [org, inv] = await Promise.all([
    prisma.orgSettings.findUnique({ where: { id: 1 } }),
    prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        student: true,
        items: { orderBy: { sortOrder: "asc" } },
      },
    }),
  ]);
  if (!org || !inv) return null;

  const total = inv.items.reduce((sum, i) => sum + i.amount, 0);

  return {
    templateKey: inv.templateKey,
    mode: inv.status === "PAID" ? "receipt" : "invoice",
    org: {
      name: org.name,
      tagline: org.tagline,
      phone: org.phone,
      email: org.email,
      address: org.address,
      bankName: org.bankName,
      bankAccountName: org.bankAccountName,
      bankAccountNumber: org.bankAccountNumber,
      primaryColor: org.primaryColor,
      logoUrl: org.logoUrl ?? "",
      paymentTermDays: org.attentionDays,
    },
    invoice: {
      number: inv.number,
      issueDate: inv.issueDate,
      status: inv.status,
      paidAt: inv.paidAt,
      studentName: inv.student.name,
      parentName: inv.student.parentName,
      parentPhone: inv.student.parentPhone,
      notes: inv.notes,
      items: inv.items.map((i) => ({
        description: i.description,
        unitPriceLabel: i.unitPriceLabel,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        amount: i.amount,
      })),
      total,
    },
  };
}
