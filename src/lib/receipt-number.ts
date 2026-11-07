/** The number printed on a payment receipt. Payments recorded before receipt numbers existed print a short code instead. Safe for client components. */
export function receiptNo(payment: { receiptNumber: number | null; id: string }) {
  return payment.receiptNumber ? `R-${String(payment.receiptNumber).padStart(5, "0")}` : `P-${payment.id.slice(-6).toUpperCase()}`;
}
