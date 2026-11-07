// Template engine — public types
//
// Architecture:
// - Each template is a React Server Component that takes InvoiceRenderData and renders the document.
// - Templates are registered in `registry.ts`. Adding a new design = drop in a new component + register.
// - The same template renders both INVOICE mode (Sub Total / Total) and RECEIPT mode (Paid / Total)
//   based on `mode`. This matches Bright Home's existing logic exactly.
// - Templates must be print-friendly: A4 size, no external fonts required at print-time, all colors
//   inline so they survive PDF conversion.

export type RenderMode = "invoice" | "receipt";

export interface OrgRenderData {
  name: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  primaryColor: string;
  logoUrl: string;
  paymentTermDays: number;
}

export interface InvoiceItemRenderData {
  description: string;
  unitPriceLabel: string | null;
  unitPrice: number;
  quantity: number;
  amount: number;
}

export interface InvoiceRenderData {
  billingMonth?: string | null;
  number: number;
  issueDate: Date;
  status: string;
  paidAt: Date | null;
  studentName: string;
  parentName: string;
  parentPhone: string;
  notes: string | null;
  items: InvoiceItemRenderData[];
  total: number;
  paidAmount?: number;
  outstandingAmount?: number;
  /** Chosen when the invoice was issued; when missing, the centre's usual payment term applies. */
  dueDate?: Date | null;
  studentCode?: string | null;
  schoolLevel?: string | null;
  /** Payments that settled this invoice, oldest first (receipt mode). */
  payments?: { receivedAt: Date; paidBy: string; receiptNo: string; fromCredit: boolean }[];
  /** Other fees the same family still owes (invoice mode). */
  otherOwed?: { studentName: string; label: string; number: number; due: number }[];
  /** Everything the family still owes, this invoice included. */
  familyOwed?: number;
}

export interface TemplateRenderProps {
  org: OrgRenderData;
  invoice: InvoiceRenderData;
  mode: RenderMode;
}

export interface TemplateDefinition {
  key: string;
  name: string;
  description: string;
  preview?: string;
  Component: (props: TemplateRenderProps) => React.ReactElement;
}
