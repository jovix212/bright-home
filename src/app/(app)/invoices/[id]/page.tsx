import { requireUser, hasPermission } from "@/lib/auth";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadRenderData } from "@/lib/render-invoice";
import { getTemplate } from "@/lib/templates/registry";
import { PageHeader } from "@/components/PageHeader";
import { DocPreview } from "@/components/DocPreview";
import { formatRM, formatDateShort, statusLabel } from "@/lib/format";
import { FEATURES } from "@/config/features";
import { prisma } from "@/lib/db";
import { invoiceBalance } from "@/lib/teacher-calculation";
import { StudentPaymentContext } from "@/components/operations/StudentPaymentContext";
import { BillingNavigation } from "@/components/operations/BillingViewController";
import {
  markInvoiceSent,
  markInvoicePaid,
  reopenInvoice,
  deleteInvoice,
} from "@/app/actions/invoices";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const canStatus = await hasPermission(user, "invoice.status");
  const canDelete = await hasPermission(user, "invoice.delete");
  const data = await loadRenderData(id);
  if (!data) notFound();
  const accountInvoice = await prisma.invoice.findUniqueOrThrow({ where: { id }, include: { items: true, allocations: true } });
  const balance = invoiceBalance(accountInvoice);
  const canPayment = FEATURES.studentAccounts && user.role !== "TEACHER" && await hasPermission(user, "account.manage");

  const Template = getTemplate(data.templateKey).Component;
  const isPaid    = data.invoice.status === "PAID";
  const isDraft   = data.invoice.status === "DRAFT";
  const docLabel  = isPaid ? "Receipt" : "Invoice";

  return (
    <>
      <BillingNavigation view="documents" month={accountInvoice.billingMonth ?? undefined} wide={false} />
      <PageHeader
        title={`${docLabel} #${data.invoice.number}`}
        subtitle={`${data.invoice.studentName} · ${formatDateShort(data.invoice.issueDate)}`}
        actions={
          <div className="flex items-center gap-2">
            <Link
              href={`/invoices/${id}/print`}
              target="_blank"
              className="px-3.5 py-2 rounded-lg text-sm border border-border bg-[var(--surface)] hover:bg-[var(--surface-soft)] transition"
            >
              View / Print
            </Link>
            <a
              href={shareWhatsAppLink(data)}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg text-sm border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition"
            >
              Send via WhatsApp
            </a>
          </div>
        }
      />

      <div className="ops-page">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6 items-start">

          {/* ── Document preview (centered, with zoom) ── */}
          <DocPreview>
            <Template org={data.org} invoice={data.invoice} mode={data.mode} />
          </DocPreview>

          {/* ── Right panel ── */}
          <div className="space-y-4">

            {/* Summary */}
            <div className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-3">
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
                Summary
              </div>
              <SummaryRow label="Student"  value={data.invoice.studentName} />
              <SummaryRow label="Parent"   value={data.invoice.parentName} />
              <SummaryRow label="Phone"    value={data.invoice.parentPhone} />
              <div className="pt-1 border-t border-border">
                <SummaryRow label="Total" value={formatRM(data.invoice.total)} bold />
                {FEATURES.studentAccounts && <><SummaryRow label="Paid / credit applied" value={formatRM(balance.paid)} /><SummaryRow label="Outstanding" value={formatRM(balance.due)} /></>}
              </div>
              {/* Status pill */}
              <div className="flex items-center justify-between pt-0.5">
                <span className="text-sm text-[var(--muted)]">Status</span>
                <StatusPill status={data.invoice.status} monthly={Boolean(data.invoice.billingMonth)} />
              </div>
            </div>

            {/* Actions */}
            {!isPaid ? (canStatus || canPayment) && (
              <div className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-3">
                <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
                  Actions
                </div>

                {isDraft && canStatus && (
                  <form action={markInvoiceSent}>
                    <input type="hidden" name="id" value={id} />
                    <button className="w-full px-3 py-2 rounded-lg text-sm font-medium border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 transition">
                      Mark as sent
                    </button>
                  </form>
                )}

                {FEATURES.studentAccounts ? <p className="ops-note">Partial payments and excess credit are recorded in the student&apos;s account. Issue draft invoices before applying a payment.</p> : <form action={markInvoicePaid} className="space-y-2">
                  <input type="hidden" name="id" value={id} />
                  <input
                    name="paymentMethod"
                    placeholder="Payment method (e.g. Maybank transfer)"
                    className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
                  />
                  <input
                    name="paymentProofUrl"
                    placeholder="Proof / screenshot URL (optional)"
                    className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
                  />
                  <button className="w-full px-3 py-2.5 rounded-lg text-sm font-medium bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
                    Mark as paid → generate receipt
                  </button>
                  <p className="text-xs text-[var(--muted)]">
                    When marked paid, this document re-renders as a Receipt.
                  </p>
                </form>}
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-2">
                <div className="text-[11px] uppercase tracking-wider text-emerald-600 font-medium">
                  Paid ✓
                </div>
                {data.invoice.paidAt && (
                  <div className="text-sm text-emerald-800">
                    Received on {formatDateShort(data.invoice.paidAt)}
                  </div>
                )}
                {canStatus && !accountInvoice.allocations.length && <form action={reopenInvoice}>
                  <input type="hidden" name="id" value={id} />
                  <button className="text-xs text-emerald-700 underline hover:no-underline transition">
                    Re-open this invoice
                  </button>
                </form>}
              </div>
            )}

            {canPayment && !isDraft && <div key="student-payment" className="ops-card p-5"><StudentPaymentContext studentId={accountInvoice.studentId} highlightInvoiceId={id} /></div>}

            {/* Danger zone */}
            {canDelete && !data.invoice.billingMonth && !accountInvoice.allocations.length && <div className="rounded-2xl border border-border bg-[var(--surface)] p-5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium mb-3">
                Danger zone
              </div>
              <form action={deleteInvoice}>
                <input type="hidden" name="id" value={id} />
                <button className="w-full px-3 py-2 rounded-lg text-sm text-red-600 border border-red-200 hover:bg-red-50 transition">
                  Delete invoice
                </button>
              </form>
            </div>}

          </div>
        </div>
      </div>
    </>
  );
}

function SummaryRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-[var(--muted)]">{label}</span>
      <span className={bold ? "font-semibold text-[var(--foreground)]" : "text-[var(--foreground)]"}>
        {value}
      </span>
    </div>
  );
}

function StatusPill({ status, monthly }: { status: string; monthly: boolean }) {
  const s = status.toUpperCase();
  let cls = "bg-[var(--surface-soft)] text-[var(--muted)]";
  if (s === "PAID")  cls = "bg-[var(--success)]/10 text-[var(--success)]";
  if (s === "SENT")  cls = "bg-[var(--warning)]/10 text-[var(--warning)]";
  if (s === "DRAFT") cls = "bg-[var(--border)] text-[var(--muted)]";
  return (
    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${cls}`}>
      {monthly && s === "SENT" ? "Issued" : statusLabel(s)}
    </span>
  );
}

function shareWhatsAppLink(data: NonNullable<Awaited<ReturnType<typeof loadRenderData>>>): string {
  const docLabel = data.mode === "receipt" ? "Receipt" : "Invoice";
  const phone = data.invoice.parentPhone.replace(/\D/g, "");
  const msg = encodeURIComponent(
    `Hi ${data.invoice.parentName}, here's ${docLabel} #${data.invoice.number} for ${data.invoice.studentName}. Total: ${formatRM(data.invoice.total)}.${data.mode !== "receipt" && (data.invoice.paidAmount ?? 0) > 0 ? ` Payments / credit applied: ${formatRM(data.invoice.paidAmount!)}. Amount due: ${formatRM(data.invoice.outstandingAmount ?? data.invoice.total)}.` : ""} Thank you!`,
  );
  const intl = phone.startsWith("0") ? `60${phone.slice(1)}` : phone;
  return `https://wa.me/${intl}?text=${msg}`;
}
