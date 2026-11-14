-- Additive (15 Nov 2026): a teacher's mobile number, used with the Teacher ID for the
-- attendance-only sign-in. No existing column or row is changed.
ALTER TABLE "Teacher" ADD COLUMN "phone" TEXT;
ALTER TABLE "Teacher" ADD COLUMN "phoneKey" TEXT;
CREATE INDEX "Teacher_phoneKey_idx" ON "Teacher"("phoneKey");
