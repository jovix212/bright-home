/**
 * Ledger maintenance. Checks that the double-entry ledger agrees with the
 * records; with LEDGER_REBUILD=1 it first rebuilds every entry from the records
 * (initial backfill, or repair after direct database work). Business records
 * are never changed. Local QA database:
 *   LEDGER_REBUILD=1 node scripts/module-qa-server.mjs scripts/ledger.ts
 */
import { config } from "dotenv";

config({ path: ".env.development.local", quiet: true });

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { rebuildLedger } = await import("../src/lib/accounting");
  const { reconcileLedger } = await import("../src/lib/accounting-check");
  try {
    if (process.env.LEDGER_REBUILD === "1") {
      const started = Date.now();
      const { entries } = await rebuildLedger(prisma, line => console.log(`  posted ${line}`));
      console.log(`Rebuilt ${entries} journal entries in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    }
    const checks = await reconcileLedger(prisma);
    for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}: ledger ${c.ledger.toFixed(2)} · records ${c.records.toFixed(2)}`);
    if (checks.some(c => !c.ok)) process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
