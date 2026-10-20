import { requireStudentBillingAccess } from "@/lib/billing-access";
import { hasPermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { EnrollmentPanel } from "@/components/EnrollmentPanel";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { updateStudent, deleteStudent } from "@/app/actions/students";
import { StudentForm } from "../StudentForm";
import { formatRM, formatDateShort, statusLabel } from "@/lib/format";
import { StudentAccountPanel } from "@/components/StudentAccountPanel";
import { invoiceBalance } from "@/lib/teacher-calculation";

export default async function StudentEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireStudentBillingAccess(id);
  const canEdit = await hasPermission(user, "student.edit");
  const canDelete = await hasPermission(user, "student.delete");
  const monthlyPermission = FEATURES.tuitionBilling && await hasPermission(user, "invoice.monthly.create");
  const manualPermission = await hasPermission(user, "invoice.create");

  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      invoices: {
        orderBy: { createdAt: "desc" },
        include: { items: true, allocations: true },
      },
    },
  });

  if (!student) notFound();
  const canMonthly = student.active && monthlyPermission;
  const canManual = student.active && manualPermission;

  const totalBilled = student.invoices.reduce(
    (s, inv) => s + inv.items.reduce((a, it) => a + it.amount, 0),
    0,
  );
  const totalPaid = student.invoices.reduce((s, inv) => s + invoiceBalance(inv).paid, 0);
  const canManageAccount = user.role !== "TEACHER" && await hasPermission(user, "account.manage");

  return (
    <>
      <PageHeader
        wide
        title={student.name}
        subtitle={`${student.active ? "Active student" : "Inactive student"} · Contact details, enrolled subjects and billing history`}
        actions={
          canDelete ? <form action={deleteStudent}>
            <input type="hidden" name="id" value={student.id} />
            <input type="hidden" name="active" value={String(!student.active)} />
            <button className="px-3 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 border border-red-200 transition">
              {student.active ? "Mark inactive" : "Reactivate student"}
            </button>
          </form> : undefined
        }
      />

      <div className="px-4 md:px-10 pb-12 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">

          {/* ── Left: Edit form ── */}
          {canEdit ? <StudentForm
            action={updateStudent}
            submitLabel="Save changes"
            initial={student}
          /> : <div className="space-y-2"><p>{student.parentName}</p><p>{student.parentPhone}</p><p>{student.parentEmail}</p></div>}

          {/* ── Right: Invoice history ── */}
          <div className="space-y-4">
            {FEATURES.tuitionBilling && <EnrollmentPanel studentId={id} canManage={user.role !== "TEACHER" && await hasPermission(user, "student.subject.manage")} canProgress={user.role !== "TEACHER" && await hasPermission(user, "student.progress")} />}
            {FEATURES.studentAccounts && user.role !== "TEACHER" && <StudentAccountPanel studentId={id} canManage={canManageAccount} />}
            {/* Summary strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-[var(--surface)] p-4">
                <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Total invoices</div>
                <div className="mt-1.5 text-2xl font-semibold">{student.invoices.length}</div>
              </div>
              <div className="rounded-xl border border-border bg-[var(--surface)] p-4">
                <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Total billed</div>
                <div className="mt-1.5 text-2xl font-semibold">{formatRM(totalBilled)}</div>
              </div>
              <div className="rounded-xl border border-border bg-[var(--surface)] p-4">
                <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Total paid</div>
                <div className="mt-1.5 text-2xl font-semibold text-[var(--success)]">{formatRM(totalPaid)}</div>
              </div>
            </div>

            {/* Invoice list */}
            <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
                  Invoice history
                </span>
                {(canMonthly || canManual) && <Link
                  href={canMonthly ? `/invoices/monthly?student=${id}` : `/invoices/new`}
                  className="text-xs text-[var(--brand-dark)] hover:underline"
                >
                  {canMonthly ? "+ Monthly invoice" : canManual ? "+ New invoice" : ""}
                </Link>}
              </div>

              {student.invoices.length === 0 ? (
                <div className="px-5 py-10 text-center text-sm text-[var(--muted)]">
                  No invoices yet for this student.{" "}
                  {(canMonthly || canManual) && <Link href={canMonthly ? `/invoices/monthly?student=${id}` : "/invoices/new"} className="text-[var(--brand-dark)] underline">
                    Create one
                  </Link>}
                  .
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {student.invoices.map((inv) => {
                    const total = inv.items.reduce((s, it) => s + it.amount, 0);
                    const isPaid = inv.status === "PAID";
                    return (
                      <li key={inv.id}>
                        <Link
                          href={`/invoices/${inv.id}`}
                          className="flex items-center gap-4 px-5 py-3.5 hover:bg-[var(--surface-soft)] transition"
                        >
                          {/* Status dot */}
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              isPaid ? "bg-[var(--success)]" : "bg-[var(--warning)]"
                            }`}
                          />

                          {/* Invoice number + type */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium">
                                #{inv.number}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                  isPaid
                                    ? "bg-[var(--info)]/10 text-[var(--info)]"
                                    : "bg-[var(--surface-soft)] text-[var(--muted)]"
                                }`}
                              >
                                {isPaid ? "Receipt" : "Invoice"}
                              </span>
                            </div>
                            <div className="text-xs text-[var(--muted-soft)] mt-0.5">
                              {formatDateShort(inv.issueDate)}
                              {inv.notes && (
                                <span className="ml-2 italic">{inv.notes}</span>
                              )}
                            </div>
                          </div>

                          {/* Amount + status */}
                          <div className="text-right shrink-0">
                            <div className="text-sm font-medium tabular-nums">
                              {formatRM(total)}
                            </div>
                            {inv.status !== "PAID" && invoiceBalance(inv).paid > 0 && <p className="text-xs text-muted mt-1">{formatRM(invoiceBalance(inv).due)} remaining</p>}
                            <div
                              className={`text-[10px] font-medium mt-0.5 ${
                                isPaid
                                  ? "text-[var(--success)]"
                                  : "text-[var(--warning)]"
                              }`}
                            >
                              {statusLabel(inv.status)}
                            </div>
                          </div>

                          {/* Chevron */}
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="text-[var(--muted-soft)] shrink-0"
                          >
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
