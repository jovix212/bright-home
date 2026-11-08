-- Additive: Telegram announcement channel settings and post history.
ALTER TABLE "OrgSettings" ADD COLUMN "telegramChannel" TEXT NOT NULL DEFAULT '';
ALTER TABLE "OrgSettings" ADD COLUMN "telegramInviteLink" TEXT NOT NULL DEFAULT '';
ALTER TABLE "OrgSettings" ADD COLUMN "telegramAutoMonthly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "OrgSettings" ADD COLUMN "telegramMonthlyMessage" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "billingMonth" TEXT,
    "text" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "messageId" INTEGER,
    "sentById" TEXT,
    "sentByName" TEXT NOT NULL DEFAULT 'System',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Announcement_billingMonth_key" ON "Announcement"("billingMonth");
CREATE INDEX "Announcement_createdAt_idx" ON "Announcement"("createdAt");

-- New permission (owner always has all; staff roles start without it).
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES
  ('tuition:announcement.send','announcement.send','Post announcements','Post to the centre''s Telegram channel and announce monthly invoices','announcements',1,false)
ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";
