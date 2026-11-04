// The single currency formatter for the whole app — screens and printed
// documents alike. Do not add a local variant in a page: two competing
// formatters is exactly how this drifted into "RM650" here and "RM 650.00"
// there. Whole ringgit print without decimals; anything else gets two.
import { validMonth } from "./tuition-calculation";

export function formatRM(amount: number): string {
  return `RM ${amount.toLocaleString("en-MY", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDateShort(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("en-MY", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatBillingMonth(billingMonth: string | null | undefined, issueDate: Date | string): string {
  const date = billingMonth && validMonth(billingMonth)
    ? new Date(`${billingMonth}-01T12:00:00+08:00`)
    : new Date(issueDate);
  return date.toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", month: "long", year: "numeric" });
}

export function statusLabel(status: string): string {
  // "Sent" read as if the system had messaged the parent; it only means issued and not fully paid.
  return { DRAFT: "Draft", SENT: "Unpaid", PAID: "Paid" }[status] ?? status;
}

export function statusColor(status: string): string {
  return (
    {
      DRAFT: "bg-zinc-100 text-zinc-700 ring-zinc-200",
      SENT: "bg-amber-50 text-amber-700 ring-amber-200",
      PAID: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    }[status] ?? "bg-zinc-100 text-zinc-700 ring-zinc-200"
  );
}

/** "2026-09" → "Sep 2026" for compact chips and lists; other text passes through. */
export function formatMonthShort(month: string): string {
  if (!validMonth(month)) return month;
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "short", year: "numeric", timeZone: "UTC" });
}
