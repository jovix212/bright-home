-- Additive (14 Nov 2026): parent self-registration, extra contact numbers,
-- several Telegram destinations, and a teacher ID for sign-in.
-- No existing column or row is changed except filling the new Teacher.teacherCode.

ALTER TABLE "OrgSettings" ADD COLUMN "registrationEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Announcement" ADD COLUMN "channelName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Announcement" ADD COLUMN "chat" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Announcement" ADD COLUMN "topicId" INTEGER;

CREATE TABLE "TelegramChannel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "chat" TEXT NOT NULL,
    "topicId" INTEGER,
    "inviteLink" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramChannel_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentContact" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "relation" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentContact_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StudentContact_studentId_phoneKey_key" ON "StudentContact"("studentId", "phoneKey");
CREATE INDEX "StudentContact_phoneKey_idx" ON "StudentContact"("phoneKey");
ALTER TABLE "StudentContact" ADD CONSTRAINT "StudentContact_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RegistrationRequest" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "chineseName" TEXT,
    "birthYear" INTEGER,
    "dateOfBirth" TEXT,
    "gender" TEXT,
    "school" TEXT,
    "schoolLevel" TEXT,
    "address" TEXT,
    "parentName" TEXT NOT NULL,
    "parentPhone" TEXT NOT NULL,
    "phoneKey" TEXT NOT NULL,
    "parentEmail" TEXT,
    "secondName" TEXT,
    "secondRelation" TEXT,
    "secondPhone" TEXT,
    "subjects" TEXT,
    "notes" TEXT,
    "marketingConsent" BOOLEAN NOT NULL DEFAULT false,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "decidedByName" TEXT NOT NULL DEFAULT '',
    "declineReason" TEXT,
    "studentId" TEXT,

    CONSTRAINT "RegistrationRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "RegistrationRequest_status_createdAt_idx" ON "RegistrationRequest"("status", "createdAt");
CREATE INDEX "RegistrationRequest_ip_createdAt_idx" ON "RegistrationRequest"("ip", "createdAt");

ALTER TABLE "Teacher" ADD COLUMN "teacherCode" TEXT;
UPDATE "Teacher" t SET "teacherCode" = 'T' || LPAD(x.n::text, 3, '0')
  FROM (SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS n FROM "Teacher") x
  WHERE x."id" = t."id";
CREATE UNIQUE INDEX "Teacher_teacherCode_key" ON "Teacher"("teacherCode");
