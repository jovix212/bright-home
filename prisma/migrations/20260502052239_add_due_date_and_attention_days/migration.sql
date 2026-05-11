-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "dueDate" DATETIME;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_OrgSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'Bright Home',
    "tagline" TEXT NOT NULL DEFAULT 'Daycare Center',
    "phone" TEXT NOT NULL DEFAULT '012-6034051',
    "email" TEXT NOT NULL DEFAULT 'brightlittlesoul3000@gmail.com',
    "address" TEXT NOT NULL DEFAULT '4 Jalan Puteri 12/16, Bandar Puteri Puchong',
    "bankName" TEXT NOT NULL DEFAULT 'MAYBANK',
    "bankAccountName" TEXT NOT NULL DEFAULT 'BRIGHT LITTLE SOUL HUB',
    "bankAccountNumber" TEXT NOT NULL DEFAULT '564249485531',
    "primaryColor" TEXT NOT NULL DEFAULT '#2EBFA5',
    "defaultTemplate" TEXT NOT NULL DEFAULT 'brighthome-classic',
    "invoiceCounter" INTEGER NOT NULL DEFAULT 459,
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "attentionDays" INTEGER NOT NULL DEFAULT 7,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_OrgSettings" ("address", "bankAccountName", "bankAccountNumber", "bankName", "defaultTemplate", "email", "id", "invoiceCounter", "logoUrl", "name", "phone", "primaryColor", "tagline", "updatedAt") SELECT "address", "bankAccountName", "bankAccountNumber", "bankName", "defaultTemplate", "email", "id", "invoiceCounter", "logoUrl", "name", "phone", "primaryColor", "tagline", "updatedAt" FROM "OrgSettings";
DROP TABLE "OrgSettings";
ALTER TABLE "new_OrgSettings" RENAME TO "OrgSettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
