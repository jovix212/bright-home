import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { studentBillingScope } from "./billing-access";
import { requireUser } from "./auth";
import type { InvoiceRenderData, OrgRenderData, RenderMode } from "./templates/types";
import { invoiceBalance, roundMoney } from "./teacher-calculation";
import { formatBillingMonth } from "./format";
import { receiptNo, paidByLabel } from "./payment-receipt";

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
    { description: "Mathematics · Form 2", unitPriceLabel: "RM 90", unitPrice: 90, quantity: 1, amount: 90 },
    { description: "Workbook", unitPriceLabel: "RM 54", unitPrice: 54, quantity: 1, amount: 54 },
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

const renderInclude = {
  student: true,
  items: { orderBy: { sortOrder: "asc" } },
  allocations: { include: { payment: { include: { teacher: { select: { name: true } } } } }, orderBy: { createdAt: "asc" } },
} satisfies Prisma.InvoiceInclude;

export async function loadRenderData(invoiceId: string): Promise<{
  org: OrgRenderData;
  invoice: InvoiceRenderData;
  mode: RenderMode;
  templateKey: string;
} | null> {
  const scope = await studentBillingScope(await requireUser());
  const [org, inv] = await Promise.all([
    prisma.orgSettings.findUnique({ where: { id: 1 } }),
    prisma.invoice.findFirst({ where: { id: invoiceId, student: { is: scope } }, include: renderInclude }),
  ]);
  if (!org || !inv) return null;
  return buildRenderData(org, inv, await loadFamilyOwed(inv, scope));
}

/** Loads one invoice for the parent link, limited to that family. */
export async function loadParentRenderData(org: OrgRow, invoiceId: string, phoneKey: string, since: Date) {
  const inv = await prisma.invoice.findFirst({
    where: { id: invoiceId, status: { not: "DRAFT" }, issueDate: { gte: since }, student: { phoneKey } },
    include: renderInclude,
  });
  if (!inv) return null;
  return buildRenderData(org, inv, await loadFamilyOwed(inv, { phoneKey }));
}

type OrgRow = NonNullable<Awaited<ReturnType<typeof prisma.orgSettings.findUnique>>>;
type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof renderInclude }>;
type FamilyOwed = { otherOwed: NonNullable<InvoiceRenderData["otherOwed"]>; familyOwed: number };

/** Other issued fees the same family (same parent mobile) still owes, oldest first. */
async function loadFamilyOwed(inv: InvoiceRow, scope: Prisma.StudentWhereInput): Promise<FamilyOwed | undefined> {
  if (inv.status !== "SENT") return undefined;
  const family: Prisma.StudentWhereInput = inv.student.phoneKey ? { phoneKey: inv.student.phoneKey } : { id: inv.studentId };
  const others = await prisma.invoice.findMany({
    where: { id: { not: inv.id }, status: "SENT", student: { is: { AND: [scope, family] } } },
    include: { student: { select: { name: true } }, items: { select: { amount: true } }, allocations: { select: { amount: true } } },
    orderBy: [{ issueDate: "asc" }, { number: "asc" }],
  });
  const otherOwed = others.map(o => ({ studentName: o.student.name, label: o.billingMonth ? formatBillingMonth(o.billingMonth, o.issueDate) : "Other charges", number: o.number, due: invoiceBalance(o).due })).filter(o => o.due > 0);
  const familyOwed = roundMoney(invoiceBalance(inv).due + otherOwed.reduce((s, o) => s + o.due, 0));
  return { otherOwed, familyOwed };
}

/** Lines saved as "Mathematics · Form 3 — 2026-11" print the month in words. */
function readableDescription(description: string) {
  return description.replace(/ — (\d{4}-\d{2})$/, (_, month: string) => ` — ${formatBillingMonth(month, new Date())}`);
}

/** Shared by staff print and the parent document page; never applies access rules itself. */
export function buildRenderData(org: OrgRow, inv: InvoiceRow, family?: FamilyOwed): { org: OrgRenderData; invoice: InvoiceRenderData; mode: RenderMode; templateKey: string } {

  const balance = invoiceBalance(inv);
  const total = balance.total;
  // A payment that was already credit when this invoice was issued counts as "from credit".
  const payments = inv.allocations.map(a => ({
    receivedAt: a.payment.receivedAt > inv.issueDate ? a.payment.receivedAt : inv.issueDate,
    paidBy: paidByLabel(a.payment),
    receiptNo: receiptNo(a.payment),
    fromCredit: a.createdAt.getTime() - a.payment.createdAt.getTime() > 60_000,
  }));
  const lastPaid = payments.reduce<Date | null>((latest, p) => !latest || p.receivedAt > latest ? p.receivedAt : latest, null);

  return {
    templateKey: inv.templateKey,
    mode: inv.status === "PAID" ? "receipt" : "invoice",
    org: toOrgRenderData(org),
    invoice: {
      billingMonth: inv.billingMonth,
      number: inv.number,
      issueDate: inv.issueDate,
      status: inv.status,
      // Invoices marked paid by hand have no payments recorded against them; their saved date stands.
      paidAt: lastPaid ?? inv.paidAt,
      dueDate: inv.dueDate,
      studentName: inv.student.name,
      studentCode: inv.student.studentCode,
      schoolLevel: inv.student.schoolLevel,
      parentName: inv.student.parentName,
      parentPhone: inv.student.parentPhone,
      notes: inv.notes,
      items: inv.items.map((i) => ({
        description: readableDescription(i.description),
        unitPriceLabel: i.unitPriceLabel,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        amount: i.amount,
      })),
      total,
      paidAmount: balance.paid,
      outstandingAmount: balance.due,
      payments: payments.length ? payments : inv.paymentMethod && inv.paidAt ? [{ receivedAt: inv.paidAt, paidBy: inv.paymentMethod, receiptNo: "", fromCredit: false }] : [],
      otherOwed: family?.otherOwed,
      familyOwed: family?.familyOwed,
    },
  };
}
