/** Additive local walkthrough data. Run: node --import tsx scripts/local-demo-seed.ts --apply
 * Without --apply, only checks counts and data integrity. Never resets existing records.
 */
import { config } from "dotenv";
import crypto from "node:crypto";
import assert from "node:assert/strict";
import type { Prisma } from "../src/generated/prisma/client";
import { calculateTeacher, currentMonth, shiftMonth, roundMoney, invoiceBalance } from "../src/lib/teacher-calculation";
import { eligibleMonth } from "../src/lib/tuition-calculation";
import { OUTREACH_STATUSES } from "../src/lib/outreach";

const prefix = "local-demo-v1";
const id = (kind: string, index: string | number) => `${prefix}-${kind}-${index}`;
const date = (month: string, day: number) => new Date(`${month}-${String(day).padStart(2, "0")}T00:00:00+08:00`);
const firstNames = ["Aina", "Amir", "Chloe", "Daniel", "Hana", "Ethan", "Priya", "Arjun", "Sofia", "Ryan", "Nurul", "Adam", "Mei", "Haziq", "Sara", "Ravi", "Olivia", "Isaac"];
const familyNames = ["Rahman", "Tan", "Wong", "Kumar", "Lim", "Iskandar", "Lee", "Devi", "Chong", "Abdullah", "Yap"];

async function main() {
  config({ path: ".env.development.local", override: true, quiet: true });
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (process.env.NODE_ENV === "production" || process.env.NEON_LOCAL !== "1" ||
      !["localhost", "127.0.0.1"].includes(target.hostname) || target.port !== "55432" ||
      target.pathname !== "/bright_home_dev" || process.env.NEON_LOCAL_WS_PORT !== "5433") {
    throw new Error("Only the verified bright_home_dev Docker database on localhost:55432 is allowed.");
  }
  const { prisma } = await import("../src/lib/db");
  const { teacherInclude, heldByTeacher } = await import("../src/lib/teacher-service");
  try {
    const actual = await prisma.$queryRaw<{ database: string }[]>`SELECT current_database()::text AS database`;
    assert.equal(actual[0].database, "bright_home_dev");
    const month = currentMonth(), firstMonth = shiftMonth(month, -5);
    console.log(`Verified local target: ${target.hostname}:${target.port}${target.pathname}; months ${firstMonth}–${month}`);
    // Keep complete copies of pre-existing core records for a preservation check.
    const original = {
      students: await prisma.student.findMany({ where: { id: { not: { startsWith: prefix } } }, orderBy: { id: "asc" } }),
      teachers: await prisma.teacher.findMany({ where: { id: { not: { startsWith: prefix } } }, orderBy: { id: "asc" } }),
      invoices: await prisma.invoice.findMany({ where: { id: { not: { startsWith: prefix } } }, include: { items: true, allocations: true }, orderBy: { id: "asc" } }),
      payments: await prisma.studentPayment.findMany({ where: { id: { not: { startsWith: prefix } } }, orderBy: { id: "asc" } }),
    };
    const exists = await prisma.student.count({ where: { id: { startsWith: prefix } } });
    if (process.argv.includes("--apply") && !exists) {
      const owner = await prisma.user.findFirstOrThrow({ where: { role: "OWNER", active: true } });
      const studentCount = await prisma.student.count(), teacherCount = await prisma.teacher.count();
      assert(studentCount < 200 && teacherCount < 20, "Already at or above the requested size; no existing records will be removed.");
      const studentTotal = 200 - studentCount, teacherTotal = 20 - teacherCount;
      assert(teacherTotal > 0);
      const salt = crypto.randomBytes(16).toString("hex");
      const password = `${salt}:${crypto.scryptSync("local-demo-only", salt, 64).toString("hex")}`;
      await prisma.$transaction(async tx => {
        // Prevent two copies of this seed from running together.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261017)`;
        assert.equal(await tx.student.count(), studentCount, "Student count changed; retry after reviewing the target.");
        assert.equal(await tx.teacher.count(), teacherCount, "Teacher count changed; retry after reviewing the target.");
        const org = await tx.orgSettings.findUniqueOrThrow({ where: { id: 1 } });
        if (!org.name.trim()) await tx.orgSettings.update({ where: { id: 1 }, data: {
          name: "Sunrise Learning Centre", appName: "Tuition Demo", appInitials: "TD",
          tagline: "Local demonstration centre", email: "hello@sunrise.example",
          address: "12 Jalan Contoh, Taman Demo, Selangor", phone: "000-0000-0000",
        } });
        const permissions = [
          ["teacher.view", "View Teachers", "teachers"], ["teacher.manage", "Manage Teacher Pay", "teachers"],
          ["account.manage", "Manage Student Payments", "invoicing"], ["report.view", "View Tuition Reports", "reports"],
          ["invoice.monthly.create", "Issue Monthly Invoices", "invoicing"], ["invoice.misc.add", "Add Monthly Extras", "invoicing"],
          ["invoice.create", "Create Invoices", "invoicing"], ["invoice.status", "Update Invoice Status", "invoicing"],
          ["invoice.delete", "Delete Invoices", "invoicing"], ["student.create", "Add Students", "students"],
          ["student.edit", "Edit Students", "students"], ["student.delete", "Delete Students", "students"],
          ["expense.create", "Record Expenses", "expenses"], ["expense.edit", "Edit Expenses", "expenses"],
          ["expense.delete", "Delete Expenses", "expenses"], ["outreach.view", "View Outreach", "outreach"],
          ["outreach.create", "Add Outreach", "outreach"], ["outreach.edit", "Edit Outreach", "outreach"],
          ["outreach.delete", "Delete Outreach", "outreach"], ["data.export", "Export Data", "reports"],
          ["preset.manage", "Manage Presets", "settings"], ["user.manage", "Manage Users", "admin"],
        ];
        for (const [key, label, category] of permissions) await tx.permission.upsert({ where: { key }, update: {}, create: { key, label, category, adminOnly: key === "user.manage" } });
        await tx.user.createMany({ data: [
          { id: id("staff", 1), name: "Demo Office Staff", email: "staff@local-demo.example", role: "STAFF", password },
          ...Array.from({ length: teacherTotal }, (_, i) => ({ id: id("user", i), name: `${firstNames[i % firstNames.length]} ${familyNames[(i + 3) % familyNames.length]}`, email: `teacher${i + 1}@local-demo.example`, role: "TEACHER", password })),
        ] });
        // Do not change existing role grants; sample staff reflects the existing role policy.
        await tx.teacher.createMany({ data: Array.from({ length: teacherTotal }, (_, i) => ({
          id: id("teacher", i), name: `${firstNames[i % firstNames.length]} ${familyNames[(i + 3) % familyNames.length]}`,
          userId: id("user", i), startMonth: firstMonth, notes: "Fictional local walkthrough teacher.",
        })) });
        await tx.teacherPayArrangement.createMany({ data: Array.from({ length: teacherTotal }, (_, i) => ({
          teacherId: id("teacher", i), effectiveMonth: firstMonth, mode: i % 6 === 5 ? "SALARY" : "COMMISSION", salary: i % 6 === 5 ? 2200 + i * 50 : 0,
        })) });
        const subjects = await tx.subject.findMany({ where: { active: true }, orderBy: { name: "asc" } });
        if (!subjects.some(s => s.name === "Mathematics")) subjects.push(await tx.subject.create({ data: { id: id("subject", "math"), code: "LOCAL-DEMO-MATH", name: "Mathematics" } }));
        const plans: { id: string; subjectId: string; subject: string; level: string; amount: number; rateId: string }[] = [];
        for (let s = 0; s < subjects.length; s++) for (let level = 1; level <= 3; level++) {
          const key = `${s}-${level}`, planId = id("plan", key), rateId = id("rate", key), amount = 65 + s * 10 + level * 5;
          await tx.feePlan.create({ data: { id: planId, code: `LOCAL-DEMO-${s}-F${level}`, label: `${subjects[s].name} · Form ${level} (Demo)`, level: `Form ${level}`, subjectId: subjects[s].id,
            rates: { create: { id: rateId, effectiveMonth: firstMonth, amount } } } });
          plans.push({ id: planId, subjectId: subjects[s].id, subject: subjects[s].name, level: `Form ${level}`, amount, rateId });
        }
        await tx.teacherSubjectRate.createMany({ data: Array.from({ length: teacherTotal }, (_, i) => plans.map(p => ({ teacherId: id("teacher", i), feePlanId: p.id, effectiveMonth: firstMonth,
          mode: i % 3 === 0 ? "FIXED" : "PERCENT", value: i % 3 === 0 ? 30 : 45 + (i % 4) * 5 }))).flat() });
        const enrolments: Prisma.StudentEnrollmentCreateManyInput[] = [];
        const assignments: Prisma.TeachingAssignmentCreateManyInput[] = [];
        const billingAccess = new Map<string, { userId: string; studentId: string }>();
        await tx.student.createMany({ data: Array.from({ length: studentTotal }, (_, i) => ({
          id: id("student", i), name: `${firstNames[i % firstNames.length]} ${familyNames[Math.floor(i / firstNames.length) % familyNames.length]} ${String(i + 1).padStart(3, "0")}`,
          parentName: `Parent ${familyNames[Math.floor(i / firstNames.length) % familyNames.length]} ${String(i + 1).padStart(3, "0")}`,
          parentPhone: `000-${String(i + 1).padStart(8, "0")}`, parentEmail: `parent${i + 1}@local-demo.example`,
          notes: "Fictional local demo record; contact details are placeholders.", createdAt: date(shiftMonth(firstMonth, i % 4), 1),
        })) });
        for (let i = 0; i < studentTotal; i++) for (let j = 0; j < 3 + i % 3; j++) {
          const plan = plans.find(p => p.subjectId === subjects[(i + j) % subjects.length].id && p.level === `Form ${1 + i % 3}`)!;
          const enrollmentId = id("enrolment", `${i}-${j}`), teacherIndex = (i + j * 5) % teacherTotal;
          const startMonth = shiftMonth(firstMonth, i % 4), endMonth = j === 4 && i % 11 === 0 ? month : null;
          enrolments.push({ id: enrollmentId, studentId: id("student", i), subjectId: plan.subjectId, feePlanId: plan.id, startMonth, endMonth });
          assignments.push({ id: id("assignment", `${i}-${j}`), teacherId: id("teacher", teacherIndex), enrollmentId, startMonth, endMonth });
          const userId = id("user", teacherIndex), studentId = id("student", i);
          billingAccess.set(`${userId}:${studentId}`, { userId, studentId });
        }
        await tx.studentEnrollment.createMany({ data: enrolments });
        await tx.teachingAssignment.createMany({ data: assignments });
        await tx.studentBillingAccess.createMany({ data: [...billingAccess.values()] });
        const billingPermissions = await tx.permission.findMany({ where: { key: { in: ["invoice.monthly.create", "invoice.misc.add"] } } });
        await tx.userPermission.createMany({ data: Array.from({ length: teacherTotal }, (_, i) => billingPermissions.map(p => ({ userId: id("user", i), permissionId: p.id }))).flat() });
        let number = Math.max(org.invoiceCounter, (await tx.invoice.aggregate({ _max: { number: true } }))._max.number ?? 0);
        const invoices: Prisma.InvoiceCreateManyInput[] = [], items: Prisma.InvoiceItemCreateManyInput[] = [];
        const payments: Prisma.StudentPaymentCreateManyInput[] = [], allocations: Prisma.PaymentAllocationCreateManyInput[] = [];
        for (let m = 0; m < 6; m++) for (let i = 0; i < studentTotal; i++) {
          const serviceMonth = shiftMonth(firstMonth, m), studentId = id("student", i);
          const enrolled = enrolments.filter(e => e.studentId === studentId && eligibleMonth(e.startMonth, e.endMonth ?? null, serviceMonth));
          if (!enrolled.length) continue;
          const invoiceId = id("invoice", `${serviceMonth}-${i}`), paymentId = id("payment", `${serviceMonth}-${i}`);
          let total = 0;
          for (const [sortOrder, e] of enrolled.entries()) {
            const plan = plans.find(p => p.id === e.feePlanId)!;
            items.push({ id: id("item", `${serviceMonth}-${e.id}`), invoiceId, description: `${plan.subject} · ${plan.level}`, unitPrice: plan.amount, quantity: 1, amount: plan.amount,
              kind: "SUBJECT", enrollmentId: e.id, rateId: plan.rateId, sortOrder });
            total += plan.amount;
          }
          if (i % 8 === 0) { items.push({ invoiceId, description: "Learning materials", unitPrice: 15, amount: 15, kind: "MISC", sortOrder: 9 }); total += 15; }
          const draft = m === 5 && i % 10 === 9;
          const unpaid = (m >= 4 && i % 10 === 4) || (m === 5 && i % 10 === 3);
          const partial = m === 5 && [1, 2].includes(i % 10);
          const paidAmount = draft || unpaid ? 0 : partial ? roundMoney(total / 2) : total;
          const credit = m === 5 && i % 10 === 0 ? 50 : 0;
          const receivedAt = date(serviceMonth, 5 + i % 5), holder = i % 3 === 0 ? "TEACHER" : "CENTRE";
          const status = draft ? "DRAFT" : paidAmount === total ? "PAID" : "SENT";
          invoices.push({ id: invoiceId, number: ++number, studentId, billingMonth: serviceMonth, issueDate: date(serviceMonth, 1), dueDate: draft ? null : date(serviceMonth, m === 5 && i % 10 === 3 ? 24 : 10),
            status, paidAt: status === "PAID" ? receivedAt : null, paymentMethod: status === "PAID" ? holder === "TEACHER" ? "Cash" : "Bank Transfer" : null,
            createdById: owner.id, notes: "Fictional local demo billing.", createdAt: date(serviceMonth, 1) });
          if (paidAmount > 0) {
            payments.push({ id: paymentId, requestKey: paymentId, studentId, amount: paidAmount + credit, receivedAt,
              method: holder === "TEACHER" ? "Cash" : i % 2 === 0 ? "Bank Transfer" : "TNG", reference: `DEMO-${serviceMonth}-${i + 1}`,
              holder, teacherId: holder === "TEACHER" ? id("teacher", i % teacherTotal) : null, createdById: owner.id, createdAt: receivedAt });
            allocations.push({ paymentId, invoiceId, amount: paidAmount, createdById: owner.id, createdAt: receivedAt });
          }
        }
        // Manual drafts keep the separate manual-invoice workflow populated too.
        for (let i = 0; i < 6; i++) {
          const invoiceId = id("manual", i);
          invoices.push({ id: invoiceId, number: ++number, studentId: id("student", i), status: "DRAFT", issueDate: date(month, 12), createdById: owner.id, notes: "Demo manual invoice awaiting review." });
          items.push({ invoiceId, description: "Optional holiday workshop", unitPrice: 45, amount: 45, kind: "MISC" });
        }
        await tx.invoice.createMany({ data: invoices });
        await tx.invoiceItem.createMany({ data: items });
        await tx.studentPayment.createMany({ data: payments });
        await tx.paymentAllocation.createMany({ data: allocations });
        await tx.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: number } });
        // Approved snapshots use the application's actual earnings calculation.
        const teachers = await tx.teacher.findMany({ where: { id: { startsWith: prefix } }, include: teacherInclude, orderBy: { id: "asc" } });
        for (const [index, teacher] of teachers.entries()) {
          for (let m = 0; m < 6; m++) {
            const serviceMonth = shiftMonth(firstMonth, m);
            if (m === 5 && index % 3 === 2) continue; // current-month preview examples
            const calculation = calculateTeacher(teacher, serviceMonth);
            assert.equal(calculation.issues.length, 0);
            const payoutDate = date(serviceMonth, m === 5 ? 15 : 25);
            const statement = await tx.teacherStatement.create({ data: { teacherId: teacher.id, month: serviceMonth, gross: calculation.gross,
              snapshot: calculation as unknown as Prisma.InputJsonValue, approvedById: owner.id, approvedAt: payoutDate } });
            const adjustment = m === 5 && index % 3 === 0 ? 25 : 0;
            if (adjustment) await tx.teacherStatementAdjustment.create({ data: { statementId: statement.id, amount: adjustment, reason: "Demo workshop allowance", createdById: owner.id, createdAt: payoutDate } });
            if (m === 5 && index % 3 === 1) continue; // approved, awaiting payout examples
            const collected = payments.filter(p => p.teacherId === teacher.id && new Date(p.receivedAt).getTime() <= payoutDate.getTime()).reduce((sum, p) => sum + p.amount, 0);
            const priorMovements = await tx.teacherFundMovement.aggregate({ where: { teacherId: teacher.id }, _sum: { amount: true } });
            const available = roundMoney(collected - (priorMovements._sum.amount ?? 0));
            const offsetAmount = roundMoney(Math.min(available, (calculation.gross + adjustment) / 4));
            const movement = offsetAmount > 0 ? await tx.teacherFundMovement.create({ data: { teacherId: teacher.id, requestKey: id("offset", `${teacher.id}-${serviceMonth}`), kind: "OFFSET", amount: offsetAmount, date: payoutDate, reference: "Demo collection offset", createdById: owner.id } }) : null;
            await tx.teacherSettlement.create({ data: { statementId: statement.id, requestKey: id("settlement", `${teacher.id}-${serviceMonth}`), offsetMovementId: movement?.id,
              offsetAmount, paidAmount: roundMoney(calculation.gross + adjustment - offsetAmount), date: payoutDate, reference: "Demo teacher payout", createdById: owner.id } });
            // Handovers use only cash already received by this point in history.
            const moved = await tx.teacherFundMovement.aggregate({ where: { teacherId: teacher.id }, _sum: { amount: true } });
            const handover = roundMoney(Math.max(0, collected - (moved._sum.amount ?? 0)) / 2);
            if (handover > 0) await tx.teacherFundMovement.create({ data: { teacherId: teacher.id, requestKey: id("handover", `${teacher.id}-${serviceMonth}`), kind: "HANDOVER", amount: handover,
              date: payoutDate, reference: "Demo cash handed to centre", createdById: owner.id } });
          }
        }
        const expenseTemplates = [
          ["Premises", "Demo Property Management", "Monthly centre rental", 2500], ["Utilities", "Demo Electricity", "Electricity", 380],
          ["Utilities", "Demo Internet", "Internet connection", 149], ["Supplies", "Demo Learning Supplies", "Books and stationery", 460],
          ["Maintenance", "Demo Maintenance", "Centre upkeep", 180], ["Transport", "Demo Transport", "Learning trip transport", 320],
        ] as const;
        for (let m = 0; m < 6; m++) for (const [j, [category, vendor, description, amount]] of expenseTemplates.entries()) {
          await tx.expense.create({ data: { id: id("expense", `${m}-${j}`), date: date(shiftMonth(firstMonth, m), 2 + j), category, vendor, description, amount: amount + m * 10,
            paymentMethod: j % 2 ? "Bank Transfer" : "Cash", notes: "Fictional local demo expense; teacher payouts are recorded in Teachers.", createdById: owner.id } });
        }
        for (const [sortOrder, name] of [...new Set(expenseTemplates.map(e => e[0]))].entries()) if (!await tx.expenseCategory.findFirst({ where: { name } })) await tx.expenseCategory.create({ data: { name, sortOrder } });
        for (const [sortOrder, [description, defaultPrice]] of [["Registration Fee", 50], ["Learning materials", 15], ["Holiday workshop", 45], ["Transport", 80]].entries()) {
          if (!await tx.lineItemPreset.findFirst({ where: { description: String(description) } })) await tx.lineItemPreset.create({ data: { description: String(description), defaultPrice: Number(defaultPrice), sortOrder } });
        }
        const sectors = ["Childcare & Education", "Professional Services", "Retail & E-commerce", "Food & Beverage", "Health & Wellness"];
        const methods = ["WhatsApp", "Email", "Instagram", "Facebook", "Referral", "Website"];
        for (const [sortOrder, name] of sectors.entries()) if (!await tx.outreachSector.findFirst({ where: { name } })) await tx.outreachSector.create({ data: { name, sortOrder } });
        for (const [sortOrder, name] of methods.entries()) if (!await tx.outreachContactMethod.findFirst({ where: { name } })) await tx.outreachContactMethod.create({ data: { name, sortOrder } });
        for (let i = 0; i < 35; i++) {
          const status = OUTREACH_STATUSES[i % OUTREACH_STATUSES.length];
          const contacted = date(shiftMonth(month, -(i % 3)), 1 + i % 12);
          await tx.outreach.create({ data: { id: id("outreach", i), businessName: `Demo ${["Maple", "Northstar", "Sunrise", "Riverbank", "Orchid"][i % 5]} ${["Academy", "Studio", "Learning", "Services", "Centre"][Math.floor(i / 5) % 5]} ${i + 1}`,
            contactName: firstNames[i % firstNames.length], email: `contact${i + 1}@local-demo.example`, phone: `000-${String(i + 500).padStart(8, "0")}`,
            sector: sectors[i % sectors.length], source: methods[i % methods.length], status, date: contacted, contactedById: owner.id, createdById: owner.id,
            remarks: "Fictional prospect for local pipeline review.", createdAt: contacted,
            auditLogs: status === "NEW" ? undefined : { create: { oldStatus: "NEW", newStatus: status, changedById: owner.id, createdAt: contacted } } } });
        }
        console.log(`Added ${studentTotal} students, ${teacherTotal} teachers, ${enrolments.length} enrolments, ${invoices.length} invoices and ${payments.length} payments.`);
      }, { timeout: 120000, maxWait: 10000 });
    } else if (exists) console.log("Walkthrough dataset already exists; no records changed.");

    const preserved = {
      students: await prisma.student.findMany({ where: { id: { in: original.students.map(r => r.id) } }, orderBy: { id: "asc" } }),
      teachers: await prisma.teacher.findMany({ where: { id: { in: original.teachers.map(r => r.id) } }, orderBy: { id: "asc" } }),
      invoices: await prisma.invoice.findMany({ where: { id: { in: original.invoices.map(r => r.id) } }, include: { items: true, allocations: true }, orderBy: { id: "asc" } }),
      payments: await prisma.studentPayment.findMany({ where: { id: { in: original.payments.map(r => r.id) } }, orderBy: { id: "asc" } }),
    };
    assert.deepEqual(preserved, original, "Existing records must be preserved.");
    if (await prisma.student.count({ where: { id: { startsWith: prefix } } })) {
      assert.equal(await prisma.student.count(), 200);
      assert.equal(await prisma.teacher.count(), 20);
      const invoices = await prisma.invoice.findMany({ where: { id: { startsWith: prefix } }, include: { items: true, allocations: { include: { payment: true } } } });
      for (const invoice of invoices) {
        const balance = invoiceBalance(invoice);
        assert(balance.paid <= balance.total);
        assert(invoice.status !== "PAID" || balance.due === 0);
        assert(invoice.status !== "DRAFT" || invoice.allocations.length === 0);
        for (const allocation of invoice.allocations) assert.equal(allocation.payment.studentId, invoice.studentId);
      }
      const payments = await prisma.studentPayment.findMany({ where: { id: { startsWith: prefix } }, include: { allocations: true } });
      for (const payment of payments) assert(roundMoney(payment.allocations.reduce((s, a) => s + a.amount, 0)) <= payment.amount);
      for (const teacher of await prisma.teacher.findMany({ where: { id: { startsWith: prefix } }, include: teacherInclude })) {
        assert.equal(calculateTeacher(teacher, month).issues.length, 0);
        assert(await heldByTeacher(prisma, teacher.id) >= 0);
        // Custody must remain non-negative at every historical point, not just now.
        const cash = await prisma.studentPayment.findMany({ where: { teacherId: teacher.id, holder: "TEACHER" } });
        const movements = await prisma.teacherFundMovement.findMany({ where: { teacherId: teacher.id } });
        let balance = 0;
        for (const event of [...cash.map(p => ({ date: p.receivedAt, amount: p.amount })), ...movements.map(m => ({ date: m.date, amount: -m.amount }))].sort((a, b) => a.date.getTime() - b.date.getTime())) {
          balance = roundMoney(balance + event.amount); assert(balance >= 0, `Negative historical custody for ${teacher.name}`);
        }
        for (const statement of teacher.statements) if (statement.settlement) assert.equal(roundMoney(statement.gross + statement.adjustments.reduce((s, a) => s + a.amount, 0)), roundMoney(statement.settlement.paidAmount + statement.settlement.offsetAmount));
      }
    }
    const counts = {
      students: await prisma.student.count(), teachers: await prisma.teacher.count(), subjects: await prisma.subject.count(), feePlans: await prisma.feePlan.count(),
      enrolments: await prisma.studentEnrollment.count(), assignments: await prisma.teachingAssignment.count(), invoices: await prisma.invoice.count(),
      payments: await prisma.studentPayment.count(), allocations: await prisma.paymentAllocation.count(), statements: await prisma.teacherStatement.count(),
      adjustments: await prisma.teacherStatementAdjustment.count(), settlements: await prisma.teacherSettlement.count(), fundMovements: await prisma.teacherFundMovement.count(),
      expenses: await prisma.expense.count(), outreach: await prisma.outreach.count(), outreachHistory: await prisma.outreachAuditLog.count(),
      users: await prisma.user.count(), permissions: await prisma.permission.count(), presets: await prisma.lineItemPreset.count(),
    };
    const { rebuildLedger } = await import("../src/lib/accounting");
    console.log(`Ledger: ${(await rebuildLedger(prisma)).entries} journal entries`);
    console.log(JSON.stringify({ result: "PASS", counts, preservation: "Existing students, teachers, invoices/items/allocations and payments unchanged." }, null, 2));
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
