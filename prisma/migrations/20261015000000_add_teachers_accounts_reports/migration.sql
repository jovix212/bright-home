-- CreateTable
CREATE TABLE "Teacher" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Teacher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherPayArrangement" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "effectiveMonth" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "salary" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "TeacherPayArrangement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherSubjectRate" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "feePlanId" TEXT NOT NULL,
    "effectiveMonth" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "TeacherSubjectRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeachingAssignment" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "startMonth" TEXT NOT NULL,
    "endMonth" TEXT,

    CONSTRAINT "TeachingAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherStatement" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "gross" DOUBLE PRECISION NOT NULL,
    "snapshot" JSONB NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherStatement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherStatementAdjustment" (
    "id" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherStatementAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPayment" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "holder" TEXT NOT NULL,
    "teacherId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherFundMovement" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "reference" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherFundMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherSettlement" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "statementId" TEXT NOT NULL,
    "offsetMovementId" TEXT,
    "offsetAmount" DOUBLE PRECISION NOT NULL,
    "paidAmount" DOUBLE PRECISION NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "reference" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TeacherSettlement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Teacher_userId_key" ON "Teacher"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherPayArrangement_teacherId_effectiveMonth_key" ON "TeacherPayArrangement"("teacherId", "effectiveMonth");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherSubjectRate_teacherId_feePlanId_effectiveMonth_key" ON "TeacherSubjectRate"("teacherId", "feePlanId", "effectiveMonth");

-- CreateIndex
CREATE INDEX "TeachingAssignment_enrollmentId_startMonth_idx" ON "TeachingAssignment"("enrollmentId", "startMonth");

-- CreateIndex
CREATE INDEX "TeachingAssignment_teacherId_startMonth_idx" ON "TeachingAssignment"("teacherId", "startMonth");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherStatement_teacherId_month_key" ON "TeacherStatement"("teacherId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPayment_requestKey_key" ON "StudentPayment"("requestKey");

-- CreateIndex
CREATE INDEX "StudentPayment_studentId_receivedAt_idx" ON "StudentPayment"("studentId", "receivedAt");

-- CreateIndex
CREATE INDEX "StudentPayment_teacherId_idx" ON "StudentPayment"("teacherId");

-- CreateIndex
CREATE INDEX "PaymentAllocation_invoiceId_idx" ON "PaymentAllocation"("invoiceId");

-- CreateIndex
CREATE INDEX "PaymentAllocation_paymentId_idx" ON "PaymentAllocation"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherFundMovement_requestKey_key" ON "TeacherFundMovement"("requestKey");

-- CreateIndex
CREATE INDEX "TeacherFundMovement_teacherId_date_idx" ON "TeacherFundMovement"("teacherId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherSettlement_requestKey_key" ON "TeacherSettlement"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherSettlement_statementId_key" ON "TeacherSettlement"("statementId");

-- CreateIndex
CREATE UNIQUE INDEX "TeacherSettlement_offsetMovementId_key" ON "TeacherSettlement"("offsetMovementId");

-- AddForeignKey
ALTER TABLE "Teacher" ADD CONSTRAINT "Teacher_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherPayArrangement" ADD CONSTRAINT "TeacherPayArrangement_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSubjectRate" ADD CONSTRAINT "TeacherSubjectRate_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSubjectRate" ADD CONSTRAINT "TeacherSubjectRate_feePlanId_fkey" FOREIGN KEY ("feePlanId") REFERENCES "FeePlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingAssignment" ADD CONSTRAINT "TeachingAssignment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeachingAssignment" ADD CONSTRAINT "TeachingAssignment_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "StudentEnrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherStatement" ADD CONSTRAINT "TeacherStatement_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherStatementAdjustment" ADD CONSTRAINT "TeacherStatementAdjustment_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "TeacherStatement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPayment" ADD CONSTRAINT "StudentPayment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPayment" ADD CONSTRAINT "StudentPayment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "StudentPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherFundMovement" ADD CONSTRAINT "TeacherFundMovement_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSettlement" ADD CONSTRAINT "TeacherSettlement_statementId_fkey" FOREIGN KEY ("statementId") REFERENCES "TeacherStatement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSettlement" ADD CONSTRAINT "TeacherSettlement_offsetMovementId_fkey" FOREIGN KEY ("offsetMovementId") REFERENCES "TeacherFundMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain bounds are also enforced at the storage boundary.
ALTER TABLE "TeacherPayArrangement" ADD CONSTRAINT "TeacherPayArrangement_mode_amount" CHECK ("mode" IN ('SALARY', 'COMMISSION') AND "salary" >= 0 AND "salary" <= 100000000);
ALTER TABLE "TeacherSubjectRate" ADD CONSTRAINT "TeacherSubjectRate_mode_value" CHECK ("mode" IN ('PERCENT', 'FIXED') AND "value" >= 0 AND "value" <= 100000000 AND ("mode" <> 'PERCENT' OR "value" <= 100));
ALTER TABLE "StudentPayment" ADD CONSTRAINT "StudentPayment_amount_holder" CHECK ("amount" > 0 AND "amount" <= 100000000 AND "holder" IN ('CENTRE', 'TEACHER') AND ("holder" <> 'TEACHER' OR "teacherId" IS NOT NULL));
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_positive" CHECK ("amount" > 0 AND "amount" <= 100000000);
ALTER TABLE "TeacherFundMovement" ADD CONSTRAINT "TeacherFundMovement_amount_kind" CHECK ("amount" > 0 AND "amount" <= 100000000 AND "kind" IN ('HANDOVER', 'OFFSET'));
ALTER TABLE "TeacherSettlement" ADD CONSTRAINT "TeacherSettlement_nonnegative" CHECK ("paidAmount" >= 0 AND "offsetAmount" >= 0);
ALTER TABLE "Teacher" ADD CONSTRAINT "Teacher_valid_period" CHECK ("endMonth" IS NULL OR "endMonth" > "startMonth");
ALTER TABLE "TeachingAssignment" ADD CONSTRAINT "TeachingAssignment_valid_period" CHECK ("endMonth" IS NULL OR "endMonth" > "startMonth");

-- Add only new permissions; do not reset users, role grants, or existing data.
INSERT INTO "Permission" ("id", "key", "label", "description", "category", "sortOrder", "adminOnly") VALUES
('tuition-teacher-view', 'teacher.view', 'View Teachers', 'View centre teacher workload, earnings and reconciliation', 'teachers', 1, false),
('tuition-teacher-manage', 'teacher.manage', 'Manage Teacher Pay', 'Manage teaching assignments, pay rules, statements, handovers and payouts', 'teachers', 2, false),
('tuition-account-manage', 'account.manage', 'Manage Student Payments', 'Verify payments, partial allocations and carried credit', 'invoicing', 6, false),
('tuition-report-view', 'report.view', 'View Tuition Reports', 'View centre operational and management reports', 'reports', 2, false)
ON CONFLICT ("key") DO NOTHING;
