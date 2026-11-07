import Link from "next/link";
import type { Metadata } from "next";
import { resolveParentToken, documentWindowStart } from "@/lib/parent-access";
import { loadPaymentReceipt } from "@/lib/payment-receipt";
import { PaymentReceiptDocument } from "@/components/operations/PaymentReceiptDocument";
import { ParentPrintButton } from "../../[invoiceId]/ParentPrintButton";
import { Unavailable } from "../../Unavailable";

export const metadata: Metadata = { title: "Payment receipt", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** A payment receipt on the parent link: only this family's payments, within the same window as their other documents. */
export default async function ParentPaymentReceipt({ params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const resolved = await resolveParentToken(token);
  if (!resolved) return <Unavailable />;
  const receipt = await loadPaymentReceipt(id, { phoneKey: resolved.access.phoneKey });
  if (!receipt || receipt.receivedAt < documentWindowStart()) return <Unavailable />;
  return <div className="bh-print-area" style={{ background: "#eee", minHeight: "100vh", paddingBottom: 24 }}>
    <div className="bh-no-print parent-toolbar">
      <Link href={`/p/${token}`}>← All documents</Link>
      <ParentPrintButton />
    </div>
    <div className="parent-doc-frame">
      <PaymentReceiptDocument receipt={receipt} org={resolved.org} />
    </div>
  </div>;
}
