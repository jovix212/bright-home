-- Additive: double-entry ledger (accounts, journal entries and lines, accounting periods).
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subtype" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "memo" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "sourceId" TEXT,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "journalEntryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "credit" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AccountingPeriod" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingPeriod_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Account_code_key" ON "Account"("code");
CREATE INDEX "JournalEntry_date_idx" ON "JournalEntry"("date");
CREATE INDEX "JournalEntry_source_sourceId_idx" ON "JournalEntry"("source", "sourceId");
CREATE INDEX "JournalLine_journalEntryId_idx" ON "JournalLine"("journalEntryId");
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");
CREATE INDEX "AccountingPeriod_startDate_endDate_idx" ON "AccountingPeriod"("startDate", "endDate");
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- New permission (owner always has all; staff roles start without it).
INSERT INTO "Permission" (id,key,label,description,category,"sortOrder","adminOnly") VALUES
  ('tuition:accounts.view','accounts.view','View accounts','See the general ledger, trial balance, profit and loss and balance sheet','reports',3,false)
ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label, description=EXCLUDED.description, category=EXCLUDED.category, "sortOrder"=EXCLUDED."sortOrder";

-- Fixed chart of accounts (expense-category accounts 5001+ are created on first use).
INSERT INTO "Account" (id, code, name, type, "sortOrder") VALUES
  ('acct:1000','1000','Cash & bank','ASSET',10),
  ('acct:1050','1050','Cash held by teachers','ASSET',15),
  ('acct:1100','1100','Fees receivable','ASSET',20),
  ('acct:2100','2100','Student credit (paid in advance)','LIABILITY',30),
  ('acct:2200','2200','Teacher pay payable','LIABILITY',35),
  ('acct:3000','3000','Owner capital','EQUITY',40),
  ('acct:3100','3100','Owner drawings','EQUITY',50),
  ('acct:3900','3900','Opening balances','EQUITY',60),
  ('acct:4000','4000','Tuition fees','INCOME',70),
  ('acct:4100','4100','Other charges','INCOME',75),
  ('acct:5000','5000','Teacher pay','EXPENSE',80)
ON CONFLICT (code) DO NOTHING;
