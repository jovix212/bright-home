import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/lib/db";
import { recordPayment, applyCredit, studentAccount } from "../src/lib/student-accounts";
import { heldByTeacher, teacherInclude, teacherMonth, serializable, assertTeacherEditable } from "../src/lib/teacher-service";
import { invoiceBalance, currentDate } from "../src/lib/teacher-calculation";
import { buildTuitionReport, parseReport } from "../src/lib/tuition-reports";
async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (process.env.BRIGHT_HOME_QA !== "1" || process.env.NEON_LOCAL !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.pathname !== "/bright_home_qa_20261015") throw new Error("Separate local QA database only.");
  const run = crypto.randomUUID(), studentId = `qa-ledger-${run}`;
  await prisma.student.create({ data: { id: studentId, name: `QA Ledger ${run.slice(0, 5)}`, parentName: "QA Parent", parentPhone: "0000000000" } });
  const invoices: { id: string }[] = [];
  for (const month of ["2026-09", "2026-10", "2026-11"]) {
    invoices.push(await serializable(async tx => {
      const org = await tx.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: { increment: 1 } } });
      return tx.invoice.create({ data: { studentId, billingMonth: month, number: org.invoiceCounter, issueDate: new Date(`${month}-01`), status: "SENT", items: { create: { description: "QA Ledger fee", unitPrice: 100, amount: 100, kind: "MISC" } } } });
    }));
  }
  const heldBefore = await heldByTeacher(prisma, "qa-profile-1");
  const base = { requestKey: `qa-pay-${run}`, studentId, amount: 150, receivedAt: currentDate(), method: "Cash", reference: "Fictional QA payment", holder: "TEACHER", teacherId: "qa-profile-1", allocations: [{ invoiceId: invoices[0].id, amount: 100 }, { invoiceId: invoices[1].id, amount: 50 }], actorId: "qa-owner" };
  const first = await recordPayment(base); await recordPayment(base);
  assert.equal(await prisma.studentPayment.count({ where: { requestKey: base.requestKey } }), 1);
  assert.equal(await heldByTeacher(prisma, "qa-profile-1"), heldBefore + 150);
  let account = await studentAccount(studentId); assert.equal(account.invoices.find(i => i.id === invoices[0].id)?.due, 0); assert.equal(account.invoices.find(i => i.id === invoices[1].id)?.due, 50);
  await assert.rejects(recordPayment({ ...base, amount: 151 }), /different details/);
  const second = await recordPayment({ ...base, requestKey: `qa-extra-${run}`, amount: 100, holder: "CENTRE", method: "TNG", allocations: [{ invoiceId: invoices[1].id, amount: 50 }] });
  account = await studentAccount(studentId); assert.equal(account.credit, 50); assert.equal(await heldByTeacher(prisma, "qa-profile-1"), heldBefore + 150);
  await applyCredit(second.id, [{ invoiceId: invoices[2].id, amount: 50 }], "qa-owner", `qa-credit-${run}`);
  await applyCredit(second.id, [{ invoiceId: invoices[2].id, amount: 50 }], "qa-owner", `qa-credit-${run}`);
  account = await studentAccount(studentId); assert.equal(account.credit, 0); assert.equal(account.outstanding, 50);
  const countBeforeFailure = await prisma.studentPayment.count({ where: { studentId } });
  await assert.rejects(recordPayment({ ...base, requestKey: `qa-over-${run}`, amount: 200, holder: "CENTRE", teacherId: null, allocations: [{ invoiceId: invoices[2].id, amount: 200 }] }), /exceeds/);
  assert.equal(await prisma.studentPayment.count({ where: { studentId } }), countBeforeFailure);
  await assert.rejects(recordPayment({ ...base, requestKey: `qa-denied-${run}`, allocations: [], actorId: "qa-teacher-1" }), /finance staff/);
  const others = await prisma.invoice.findFirstOrThrow({ where: { studentId: { not: studentId } } });
  await assert.rejects(applyCredit(first.id, [{ invoiceId: others.id, amount: 1 }], "qa-owner"), /unused credit|this student/);
  const concurrent = await Promise.allSettled([0, 1].map(i => recordPayment({ ...base, requestKey: `qa-race-${run}-${i}`, amount: 50, holder: "CENTRE", teacherId: null, allocations: [{ invoiceId: invoices[2].id, amount: 50 }] })));
  assert.equal(concurrent.filter(r => r.status === "fulfilled").length, 1);
  assert.equal((await studentAccount(studentId)).outstanding, 0);
  const legacy = await prisma.invoice.create({ data: { studentId, number: (await prisma.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: { increment: 1 } } })).invoiceCounter, status: "PAID", items: { create: { description: "Legacy QA settled", unitPrice: 40, amount: 40 } } }, include: { allocations: true, items: true } });
  assert.equal(invoiceBalance(legacy).due, 0); assert.equal((await studentAccount(studentId)).payments.length, 3);
  const teacher = await prisma.teacher.findUniqueOrThrow({ where: { id: "qa-profile-1" }, include: teacherInclude });
  const before = teacherMonth(teacher, "2026-09"); assert.equal(before.students, 34); assert.equal(before.enrolments, 102); assert.equal(before.gross, 4216);
  if (!before.approved) await prisma.teacherStatement.create({ data: { teacherId: teacher.id, month: "2026-09", gross: before.gross, snapshot: JSON.parse(JSON.stringify({ teacherId: before.teacherId, teacherName: before.teacherName, month: before.month, mode: before.mode, gross: before.gross, students: before.students, enrolments: before.enrolments, lines: before.lines, issues: before.issues })), approvedById: "qa-owner" } });
  await assert.rejects(serializable(tx => assertTeacherEditable(tx, teacher.id, "2026-09")), /approved statement/);
  const loaded = await prisma.teacher.findUniqueOrThrow({ where: { id: teacher.id }, include: teacherInclude });
  loaded.subjectRates.forEach(r => { r.value = 1; });
  assert.equal(teacherMonth(loaded, "2026-09").gross, 4216);
  const report = await buildTuitionReport({ kind: "enrolment", month: "2026-10", subjectId: "qa-BM", teacherId: "qa-profile-1" });
  assert.equal(report.metrics[0].value, 34); assert.equal(report.sections.find(s => s.title === "Monthly student roster")?.rows.length, 34);
  assert.throws(() => parseReport(new URLSearchParams("kind=finance&month=2026-10&subjectId=qa-BM")), /filters apply/);
  console.log(JSON.stringify({ result: "PASS", checks: ["oldest/partial allocations", "idempotent receipt", "excess credit", "apply credit without new cash", "direct-to-centre custody", "atomic rollback", "teacher write denial", "concurrent over-allocation prevention", "legacy paid compatibility", "approved snapshots", "historical change guard", "filtered report roster"], qaStudentId: studentId }));
}
main().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
