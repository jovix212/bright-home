/**
 * Live ledger check on the local QA database: runs real payment, credit,
 * invoicing and cancellation code (no rebuild) and reconciles after each step.
 * Changes QA data. Run: node scripts/module-qa-server.mjs scripts/ledger-live-qa.ts
 */
import { config } from "dotenv";
import crypto from "node:crypto";

config({ path: ".env.development.local", quiet: true });

async function main() {
  const { prisma } = await import("../src/lib/db");
  if (!process.env.DATABASE_URL?.includes("bright_home_qa_")) throw new Error("QA database only.");
  const accounts = await import("../src/lib/student-accounts");
  const billing = await import("../src/lib/tuition-billing");
  const { reconcileLedger } = await import("../src/lib/accounting-check");
  const { invoiceBalance } = await import("../src/lib/teacher-calculation");
  const actorId = "qa-owner";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
  let failed = false;
  const check = async (step: string) => {
    const bad = (await reconcileLedger(prisma)).filter(c => !c.ok);
    console.log(`${bad.length ? "FAIL" : "PASS"}  ${step}${bad.map(c => `\n      ${c.name}: ledger ${c.ledger} · records ${c.records}`).join("")}`);
    if (bad.length) failed = true;
  };
  try {
    await check("Start (ledger as rebuilt)");

    // 1. A family pays at the Counter.
    const open = (await prisma.invoice.findMany({ where: { status: "SENT" }, include: { items: true, allocations: true, student: true }, orderBy: { number: "asc" } }))
      .find(i => invoiceBalance(i).due > 0 && i.student.phoneKey)!;
    const pay = Math.min(100, invoiceBalance(open).due);
    const family = await accounts.recordFamilyPayment({ requestKey: crypto.randomUUID(), familyKey: open.student.phoneKey!, amount: pay, receivedAt: today, method: "Cash", reference: "ledger QA", holder: "CENTRE", teacherId: null, actorId });
    await check(`Counter payment RM ${pay} for invoice #${open.number}'s family`);

    // 2. A teacher takes money in class for a student with subjects next month; it becomes credit.
    const next = "2026-12";
    const student = (await prisma.student.findMany({ where: { active: true, enrollments: { some: {} } }, include: { enrollments: { include: { teachingAssignments: true } } } }))
      .find(s => s.enrollments.some(e => e.teachingAssignments.length) && !s.enrollments.every(e => e.endMonth && e.endMonth <= next))!;
    const teacherId = student.enrollments.flatMap(e => e.teachingAssignments)[0].teacherId;
    await accounts.recordPayment({ requestKey: crypto.randomUUID(), studentId: student.id, amount: 50, receivedAt: today, method: "Cash", reference: "ledger QA in class", holder: "TEACHER", teacherId, allocations: [], actorId });
    await check(`Teacher-held payment RM 50 kept as credit for ${student.name}`);

    // 3. Next month's invoice is issued; the credit is applied in the same transaction.
    const preview = await billing.resolveMonthly(student.id, next);
    if (preview.existingId) console.log(`SKIP  ${next} invoice already exists for ${student.name}`);
    else {
      await billing.issueMonthly({ studentId: student.id, month: next, fingerprint: preview.fingerprint, extras: [], issueDate: new Date(`${today}T00:00:00+08:00`), dueDate: null, notes: null, userId: actorId });
      await check(`Issued ${next} invoice for ${student.name} (RM ${preview.total}), credit applied`);
    }

    // 4. The Counter payment was a mistake: cancel it.
    await accounts.cancelPayment({ paymentId: family[0].id, reason: "Ledger QA: entered by mistake", actorId });
    await check("Cancelled the Counter payment; its invoices reopened");
  } finally { await prisma.$disconnect(); }
  if (failed) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
