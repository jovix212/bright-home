import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { studentBillingScope } from "./billing-access";
import { requireUser } from "./auth";
import type { InvoiceRenderData, OrgRenderData, RenderMode } from "./templates/types";
import { invoiceBalance } from "./teacher-calculation";

/** Maps an OrgSettings row onto the shape templates render from. */
export function toOrgRenderData(org: {
  name: string; tagline: string; phone: string; email: string; address: string;
  bankName: string; bankAccountName: string; bankAccountNumber: string;
  primaryColor: string; logoUrl: string | null; attentionDays: number;
}): OrgRenderData {
  return {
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
  };
}

/**
 * A fixed, obviously-fictional invoice used to preview branding changes in
 * Settings without needing a real invoice to exist. Amounts are chosen to
 * exercise the layout: a plain line, a labelled unit price, and a quantity
 * greater than one.
 */
export function sampleInvoice(): InvoiceRenderData {
  const issueDate = new Date();
  const items = [
    { description: "Daycare Fee", unitPriceLabel: "RM 650", unitPrice: 650, quantity: 1, amount: 650 },
    { description: "Material Fee", unitPriceLabel: "RM 650/12", unitPrice: 54, quantity: 1, amount: 54 },
    { description: "Extra Class (per session)", unitPriceLabel: null, unitPrice: 40, quantity: 3, amount: 120 },
  ];
  return {
    number: 1234,
    issueDate,
    status: "SENT",
    paidAt: null,
    studentName: "Sample Student",
    parentName: "Sample Parent",
    parentPhone: "011-1100 0000",
    notes: "This is a preview. No such invoice exists.",
    items,
    total: items.reduce((s, i) => s + i.amount, 0),
  };
}

export async function loadRenderData(invoiceId: string): Promise<{
  org: OrgRenderData;
  invoice: InvoiceRenderData;
  mode: RenderMode;
  templateKey: string;
} | null> {
  const scope = await studentBillingScope(await requireUser());
  const [org, inv] = await Promise.all([
    prisma.orgSettings.findUnique({ where: { id: 1 } }),
    prisma.invoice.findFirst({
      where: { id: invoiceId, student: { is: scope } },
      include: {
        student: true,
        items: { orderBy: { sortOrder: "asc" } },
        allocations: true,
      },
    }),
  ]);
  if (!org || !inv) return null;
  return buildRenderData(org, inv);
}

type OrgRow = NonNullable<Awaited<ReturnType<typeof prisma.orgSettings.findUnique>>>;
type InvoiceRow = Prisma.InvoiceGetPayload<{ include: { student: true; items: true; allocations: true } }>;

/** Shared by staff print and the parent document page; never applies access rules itself. */
export function buildRenderData(org: OrgRow, inv: InvoiceRow): { org: OrgRenderData; invoice: InvoiceRenderData; mode: RenderMode; templateKey: string } {

  const balance = invoiceBalance(inv);
  const total = balance.total;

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
      billingMonth: inv.billingMonth,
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
      paidAmount: balance.paid,
      outstandingAmount: balance.due,
    },
  };
}
