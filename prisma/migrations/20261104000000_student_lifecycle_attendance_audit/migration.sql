-- AlterTable
ALTER TABLE "OrgSettings" ADD COLUMN     "idleLogoutMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "parentPortalEnabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "address" TEXT,
ADD COLUMN     "birthYear" INTEGER,
ADD COLUMN     "chineseName" TEXT,
ADD COLUMN     "dateOfBirth" TEXT,
ADD COLUMN     "gender" TEXT,
ADD COLUMN     "marketingStatus" TEXT NOT NULL DEFAULT 'NOT_ALLOWED',
ADD COLUMN     "parentTelegram" TEXT,
ADD COLUMN     "phoneKey" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "registeredOn" TEXT,
ADD COLUMN     "school" TEXT,
ADD COLUMN     "schoolLevel" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'NEW',
ADD COLUMN     "studentCode" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "StudentStatusEvent" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "effectiveDate" TEXT NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentStatusEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentRemark" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'TEAM',
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "authorRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentRemark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "studentId" TEXT,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "changes" JSONB NOT NULL DEFAULT '[]',
    "reason" TEXT,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassSession" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "taughtById" TEXT NOT NULL,
    "feePlanId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT 'REGULAR',
    "status" TEXT NOT NULL DEFAULT 'HELD',
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceRecord" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "enrollmentId" TEXT,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "markedById" TEXT,
    "markedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParentAccess" (
    "id" TEXT NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "useCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ParentAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentStatusEvent_studentId_effectiveDate_idx" ON "StudentStatusEvent"("studentId", "effectiveDate");

-- CreateIndex
CREATE INDEX "StudentStatusEvent_effectiveDate_idx" ON "StudentStatusEvent"("effectiveDate");

-- CreateIndex
CREATE INDEX "StudentRemark_studentId_createdAt_idx" ON "StudentRemark"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_studentId_createdAt_idx" ON "AuditLog"("studentId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "LoginEvent_createdAt_idx" ON "LoginEvent"("createdAt");

-- CreateIndex
CREATE INDEX "LoginEvent_userId_createdAt_idx" ON "LoginEvent"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ClassSession_date_idx" ON "ClassSession"("date");

-- CreateIndex
CREATE INDEX "ClassSession_taughtById_date_idx" ON "ClassSession"("taughtById", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ClassSession_teacherId_feePlanId_date_startTime_key" ON "ClassSession"("teacherId", "feePlanId", "date", "startTime");

-- CreateIndex
CREATE INDEX "AttendanceRecord_studentId_idx" ON "AttendanceRecord"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceRecord_sessionId_studentId_key" ON "AttendanceRecord"("sessionId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ParentAccess_tokenHash_key" ON "ParentAccess"("tokenHash");

-- CreateIndex
CREATE INDEX "ParentAccess_phoneKey_idx" ON "ParentAccess"("phoneKey");

-- CreateIndex
CREATE UNIQUE INDEX "Student_studentCode_key" ON "Student"("studentCode");

-- CreateIndex
CREATE INDEX "Student_phoneKey_idx" ON "Student"("phoneKey");

-- CreateIndex
CREATE INDEX "Student_status_idx" ON "Student"("status");

-- CreateIndex
CREATE INDEX "Student_birthYear_idx" ON "Student"("birthYear");

-- AddForeignKey
ALTER TABLE "StudentStatusEvent" ADD CONSTRAINT "StudentStatusEvent_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentRemark" ADD CONSTRAINT "StudentRemark_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_taughtById_fkey" FOREIGN KEY ("taughtById") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_feePlanId_fkey" FOREIGN KEY ("feePlanId") REFERENCES "FeePlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ClassSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "StudentEnrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Backfill: legacy students keep their billing eligibility; unknown history stays unknown.
UPDATE "Student" SET
  "status" = CASE WHEN "active" THEN 'ACTIVE' ELSE 'INACTIVE' END,
  "registeredOn" = to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD'),
  "phoneKey" = CASE
    WHEN regexp_replace("parentPhone", '\D', '', 'g') LIKE '60%' THEN '0' || substring(regexp_replace("parentPhone", '\D', '', 'g') FROM 3)
    ELSE regexp_replace("parentPhone", '\D', '', 'g') END;
UPDATE "Student" s SET "studentCode" = 'S' || lpad(n.rn::text, 4, '0')
FROM (SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS rn FROM "Student") n
WHERE n.id = s.id AND s."studentCode" IS NULL;

-- New permissions (owner always has all; staff roles start without them).
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES
  ('tuition:student.lifecycle','student.lifecycle','Change student status','Record joins, stops, resumptions, withdrawals and graduations with an effective date and reason','students',6,false),
  ('tuition:student.import','student.import','Import students','Preview and import student records from the Excel template','students',7,false),
  ('tuition:parent.access.manage','parent.access.manage','Create parent document links','Create or revoke private links that let a family view their invoices and receipts','students',8,false),
  ('tuition:attendance.manage','attendance.manage','Manage attendance','Create class sessions, mark attendance and record replacement teachers for any class','attendance',1,false),
  ('tuition:audit.view','audit.view','View change history & sign-ins','See who changed what, old and new values, and sign-in activity','admin',2,false),
  ('tuition:student.outstanding.view','student.outstanding.view','See unpaid months','See which months are unpaid for assigned students (teachers) or all students (staff)','invoicing',7,false)
ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
-- Staff who could already edit students may change their status.
INSERT INTO "RolePermission" (id,role,"permissionId")
SELECT rp.role || ':student.lifecycle', rp.role, 'tuition:student.lifecycle' FROM "RolePermission" rp JOIN "Permission" p ON p.id = rp."permissionId"
WHERE p.key = 'student.edit' ON CONFLICT DO NOTHING;
