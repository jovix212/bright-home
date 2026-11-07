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
  // "1 Nov 2026", in the centre's time zone: the same style as the rest of the app.
  return d.toLocaleDateString("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).replace("Sept", "Sep");
}

export function formatDateShort(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  // Malaysian time, so a date saved as midnight in Kuala Lumpur never shows as the day before on a UTC server.
  return d.toLocaleDateString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).replace("Sept", "Sep");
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
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "short", year: "numeric", timeZone: "UTC" }).replace("Sept", "Sep");
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Audit text stores dates as 2026-11-06 / 2026-11; show them the way staff write dates ("6 Nov 2026", "Nov 2026"). */
export function readableDates(text: string): string {
  return text
    .replace(/\b(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, (_, y, m, d) => `${Number(d)} ${SHORT_MONTHS[Number(m) - 1]} ${y}`)
    .replace(/\b(\d{4})-(0[1-9]|1[0-2])\b/g, (_, y, m) => `${SHORT_MONTHS[Number(m) - 1]} ${y}`);
}

/** Splits an audit sentence into a short headline and the detail after it ("Cancelled payment receipt R-00111" / "Cash RM 160 received 6 Nov 2026 …"). */
export function summaryParts(summary: string): { head: string; rest: string } {
  const text = readableDates(summary).replace(/RM ([\d,]+)\.00\b/g, "RM $1");
  const cut = text.search(/: |; /);
  if (cut <= 0) return { head: text, rest: "" };
  return { head: text.slice(0, cut), rest: text.slice(cut + 2).replace(/; /g, " · ") };
}
