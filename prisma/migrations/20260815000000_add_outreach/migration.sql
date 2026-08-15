-- Add the Sales Outreach CRM module to the existing Bright Home schema.

CREATE TABLE "Outreach" (
    "id" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "sector" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'TEXTED',
    "remarks" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "contactedById" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Outreach_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutreachAuditLog" (
    "id" TEXT NOT NULL,
    "outreachId" TEXT NOT NULL,
    "oldStatus" TEXT NOT NULL,
    "newStatus" TEXT NOT NULL,
    "changedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutreachSector" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachSector_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OutreachContactMethod" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutreachContactMethod_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Outreach_date_idx" ON "Outreach"("date");
CREATE INDEX "Outreach_status_idx" ON "Outreach"("status");
CREATE INDEX "OutreachAuditLog_outreachId_idx" ON "OutreachAuditLog"("outreachId");

ALTER TABLE "OutreachAuditLog"
ADD CONSTRAINT "OutreachAuditLog_outreachId_fkey"
FOREIGN KEY ("outreachId") REFERENCES "Outreach"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
