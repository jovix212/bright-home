-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "billingMonth" TEXT;

-- AlterTable
ALTER TABLE "InvoiceItem" ADD COLUMN     "enrollmentId" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'LEGACY',
ADD COLUMN     "rateId" TEXT;

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeePlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "subjectId" TEXT NOT NULL,

    CONSTRAINT "FeePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeePlanRate" (
    "id" TEXT NOT NULL,
    "feePlanId" TEXT NOT NULL,
    "effectiveMonth" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "FeePlanRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentEnrollment" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "feePlanId" TEXT NOT NULL,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT,

    CONSTRAINT "StudentEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserPermission" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "UserPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentBillingAccess" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,

    CONSTRAINT "StudentBillingAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Subject_code_key" ON "Subject"("code");

-- CreateIndex
CREATE UNIQUE INDEX "FeePlan_code_key" ON "FeePlan"("code");

-- CreateIndex
CREATE UNIQUE INDEX "FeePlanRate_feePlanId_effectiveMonth_key" ON "FeePlanRate"("feePlanId", "effectiveMonth");

-- CreateIndex
CREATE INDEX "StudentEnrollment_studentId_subjectId_idx" ON "StudentEnrollment"("studentId", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "UserPermission_userId_permissionId_key" ON "UserPermission"("userId", "permissionId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentBillingAccess_userId_studentId_key" ON "StudentBillingAccess"("userId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_studentId_billingMonth_key" ON "Invoice"("studentId", "billingMonth");

-- AddForeignKey
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "StudentEnrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_rateId_fkey" FOREIGN KEY ("rateId") REFERENCES "FeePlanRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeePlanRate" ADD CONSTRAINT "FeePlanRate_feePlanId_fkey" FOREIGN KEY ("feePlanId") REFERENCES "FeePlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentEnrollment" ADD CONSTRAINT "StudentEnrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentEnrollment" ADD CONSTRAINT "StudentEnrollment_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentEnrollment" ADD CONSTRAINT "StudentEnrollment_feePlanId_fkey" FOREIGN KEY ("feePlanId") REFERENCES "FeePlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserPermission" ADD CONSTRAINT "UserPermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentBillingAccess" ADD CONSTRAINT "StudentBillingAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentBillingAccess" ADD CONSTRAINT "StudentBillingAccess_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Install only the new billing permissions; existing staff grants are untouched.
INSERT INTO "Permission" ("id", "key", "label", "description", "category", "sortOrder", "adminOnly") VALUES
('tuition-monthly-create', 'invoice.monthly.create', 'Issue Monthly Invoices', 'Issue personalised subject invoices', 'invoicing', 4, false),
('tuition-misc-add', 'invoice.misc.add', 'Add Monthly Miscellaneous Charges', 'Add extras to monthly student invoices', 'invoicing', 5, false)
ON CONFLICT ("key") DO NOTHING;

ALTER TABLE "FeePlanRate" ADD CONSTRAINT "FeePlanRate_valid_month" CHECK ("effectiveMonth" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$');
ALTER TABLE "FeePlanRate" ADD CONSTRAINT "FeePlanRate_valid_amount" CHECK ("amount" >= 0 AND "amount" < 'Infinity'::double precision);
ALTER TABLE "StudentEnrollment" ADD CONSTRAINT "StudentEnrollment_valid_months" CHECK ("startMonth" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$' AND ("endMonth" IS NULL OR ("endMonth" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$' AND "endMonth" > "startMonth")));
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_valid_billingMonth" CHECK ("billingMonth" IS NULL OR "billingMonth" ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$');
