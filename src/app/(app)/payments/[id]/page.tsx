import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { getOrgSettings } from "@/lib/org";
import { formatRM } from "@/lib/format";
import { loadPaymentReceipt } from "@/lib/payment-receipt";
import { PaymentReceiptDocument } from "@/components/operations/PaymentReceiptDocument";
import { PrintButton } from "@/components/operations/PrintButton";
import { ActionForm } from "@/components/operations/ActionForm";
import { cancelStudentPayment } from "@/app/actions/student-accounts";
export default async function PaymentReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  requireFeature("studentAccounts"); const user = await requirePermission("account.manage"); if (user.role === "TEACHER") notFound();
  const { id } = await params;
  const [receipt, org] = await Promise.all([loadPaymentReceipt(id), getOrgSettings()]);
  if (!receipt) notFound();
  const invoices = [...new Set(receipt.lines.map(l => `#${l.invoice.number}`))];
  return <><PageHeader narrow title={`Payment receipt ${receipt.number}`} subtitle={`${receipt.parentName} · ${receipt.students.map(st => st.name).join(", ")}`}
    actions={<><Link className="ops-button-secondary" href={`/students/${receipt.students[0].id}?tab=account#sections`}>Student account</Link><PrintButton /></>} />
  <div className="ops-page"><PaymentReceiptDocument receipt={receipt} org={org} />
    {user.role === "OWNER" && <details className="ops-card mt-6 p-5 sm:px-10 bh-no-print max-w-3xl mx-auto"><summary className="cursor-pointer text-sm font-medium text-[var(--danger)]">Cancel this payment (entered by mistake)</summary>
      <div className="pt-4 space-y-3 text-sm">
        <p>This removes receipt <strong>{receipt.number}</strong> ({formatRM(receipt.total)} for {receipt.students.map(s => s.name).join(", ")}).{invoices.length ? ` ${invoices.length > 1 ? "Invoices" : "Invoice"} ${invoices.join(", ")} will show as unpaid again.` : " It was unused credit."}</p>
        <p className="ops-note">The receipt number is not reused. The activity log keeps a full copy with your reason. If the parent did pay, record the correct payment again after cancelling.</p>
        <ActionForm action={cancelStudentPayment} submit="Cancel payment"><input type="hidden" name="paymentId" value={receipt.id} />
          <label className="ops-label">Reason<input name="reason" className="ops-field" minLength={5} maxLength={500} required placeholder="e.g. Typed RM 520 instead of RM 250" /></label></ActionForm>
      </div></details>}
  </div></>;
}
