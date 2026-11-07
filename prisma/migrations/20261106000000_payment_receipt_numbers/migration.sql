-- Additive: printed receipt numbers for payments. Existing payments keep NULL and print a short fallback code.
ALTER TABLE "StudentPayment" ADD COLUMN "receiptNumber" INTEGER;
CREATE INDEX "StudentPayment_receiptNumber_idx" ON "StudentPayment"("receiptNumber");
