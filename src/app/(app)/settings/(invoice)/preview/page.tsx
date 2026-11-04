import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getOrgSettings } from "@/lib/org";
import { getTemplate } from "@/lib/templates/registry";
import { toOrgRenderData, sampleInvoice } from "@/lib/render-invoice";
import { DocumentPreviewTabs } from "./DocumentPreviewTabs";

// Branding changes are made on the Organisation tab but only ever seen on a
// real invoice. This renders the document from a fixed sample so the effect of
// a logo, colour or bank-detail change is visible immediately, without needing
// an invoice to exist or dirtying data to check.
export default async function DocumentPreviewPage() {
  await requireAdmin();

  const org = await getOrgSettings();
  const Template = getTemplate(org.defaultTemplate).Component;
  const orgData = toOrgRenderData(org);
  const base = sampleInvoice();

  const invoiceDoc = <Template org={orgData} invoice={base} mode="invoice" />;
  const receiptDoc = (
    <Template
      org={orgData}
      invoice={{ ...base, status: "PAID", paidAt: new Date() }}
      mode="receipt"
    />
  );

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <p className="text-sm text-[var(--muted)]">
        A live preview of your invoice and receipt, drawn with the details on the{" "}
        <Link href="/settings/org" className="text-[var(--brand-dark)] underline">
          Organisation
        </Link>{" "}
        tab. Change your logo, brand colour or bank details there and they appear here
        straight away. Sample data — no such invoice exists.
      </p>

      <DocumentPreviewTabs invoice={invoiceDoc} receipt={receiptDoc} />

      <p className="text-xs text-[var(--muted-soft)]">
        This is exactly what prints and what a parent receives as a PDF. An invoice
        becomes a receipt automatically once it is marked paid — same record, no second
        document to produce.
      </p>
    </div>
  );
}
