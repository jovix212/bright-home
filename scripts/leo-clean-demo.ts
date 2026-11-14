/**
 * Clean, realistic demo data for Leo's tuition centre — LOCAL QA DATABASE ONLY.
 *
 *   node scripts/module-qa-server.mjs scripts/leo-clean-demo.ts
 *
 * DESTRUCTIVE: removes every student, teacher, subject, invoice, payment,
 * class, statement, expense and log in bright_home_qa_20261015, then rebuilds a
 * fictional centre with four months of history (Aug–Nov 2026). Keeps the owner
 * sign-in (owner@qa.test) and the permission settings.
 *
 * Demo sign-ins (local only, all use the QA password): owner@qa.test (Super
 * Admin), office@qa.test (office staff), teacher@qa.test (Mr Wong, a teacher).
 * All names are fictional. Phones use the unallocated 011-1100 xxxx block and
 * emails use the .example domain, so nothing can reach a real person.
 */
import crypto from "node:crypto";
import assert from "node:assert/strict";
import type { Prisma } from "../src/generated/prisma/client";
import { calculateTeacher, currentMonth, currentDate, shiftMonth, roundMoney, invoiceBalance } from "../src/lib/teacher-calculation";
import { eligibleMonth } from "../src/lib/tuition-calculation";
import { normaliseStaffPermissions, STAFF_PRESETS } from "../src/lib/permission-registry";

const QA_DB = "bright_home_qa_20261015";
const QA_PASSWORD = "local-qa-only";
const at = (day: string, time = "10:00") => new Date(`${day}T${time}:00+08:00`);
const dayOf = (month: string, d: number) => `${month}-${String(d).padStart(2, "0")}`;
const hash = (password: string) => { const salt = crypto.randomBytes(16).toString("hex"); return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`; };

// ── Catalogue ───────────────────────────────────────────────────────────────
const SUBJECTS = [
  { code: "BM", name: "Bahasa Melayu", base: 60 },
  { code: "BI", name: "English", base: 60 },
  { code: "MATH", name: "Mathematics", base: 70 },
  { code: "SCI", name: "Science", base: 70 },
  { code: "BC", name: "Chinese", base: 60 },
  { code: "ART", name: "Art & Colouring", base: 0 }, // new class: fee not set yet
] as const;
const LEVELS = ["Standard 4", "Standard 5", "Standard 6", "Form 1", "Form 2", "Form 3"] as const;
const BIRTH_YEAR: Record<string, number> = { "Standard 4": 2016, "Standard 5": 2015, "Standard 6": 2014, "Form 1": 2013, "Form 2": 2012, "Form 3": 2011 };
const isForm = (level: string) => level.startsWith("Form");
const TEACHERS = [
  { key: "siti", name: "Puan Siti Aminah", subjects: ["BM"], levels: LEVELS, pay: { mode: "COMMISSION", percent: 45 } },
  { key: "lee", name: "Ms Lee Mei Ling", subjects: ["BI"], levels: ["Form 1", "Form 2", "Form 3"], pay: { mode: "COMMISSION", percent: 45 } },
  { key: "wong", name: "Mr Wong Kah Wai", subjects: ["MATH"], levels: LEVELS, pay: { mode: "COMMISSION", percent: 50 } },
  { key: "faizal", name: "Encik Faizal Hakim", subjects: ["SCI"], levels: ["Form 1", "Form 2", "Form 3"], pay: { mode: "COMMISSION", percent: 45 } },
  { key: "tan", name: "Cikgu Tan Hui Min", subjects: ["BC"], levels: LEVELS, pay: { mode: "COMMISSION", percent: 40 } },
  { key: "priya", name: "Ms Priya Nair", subjects: ["BI", "SCI", "ART"], levels: ["Standard 4", "Standard 5", "Standard 6"], pay: { mode: "SALARY", salary: 1000 } },
] as const;
const teacherFor = (subject: string, level: string) => TEACHERS.find(t => (t.subjects as readonly string[]).includes(subject) && (t.levels as readonly string[]).includes(level))!;

// Families: parent, then children as [name, level, subjects, startMonthOffset, status?]. Offsets: 0 = Aug.
type Child = [string, typeof LEVELS[number], string[], number, string?];
const FAMILIES: [string, Child[]][] = [
  ["Rahman bin Ismail", [["Aisyah Rahman", "Form 1", ["BM", "MATH", "SCI"], 0], ["Adam Rahman", "Standard 5", ["MATH", "BI"], 0]]],
  ["Tan Chee Keong", [["Tan Jia Hui", "Form 2", ["MATH", "BI", "BC"], 0], ["Tan Jia Wei", "Standard 6", ["MATH", "BC"], 0]]],
  ["Kavitha Subramaniam", [["Arjun Kumar", "Form 3", ["MATH", "SCI", "BI"], 0]]],
  ["Lim Siew Ling", [["Lim Zi Xuan", "Standard 4", ["BC", "MATH"], 0], ["Lim Zi Hao", "Form 1", ["MATH", "SCI"], 0], ["Lim Zi Yi", "Standard 6", ["BC", "BI"], 1]]],
  ["Nurul Huda binti Osman", [["Hana Sofea", "Standard 5", ["BM", "BI", "MATH"], 0]]],
  ["Wong Mei Fong", [["Ethan Wong", "Form 2", ["MATH", "SCI"], 0]]],
  ["Faridah binti Yusof", [["Haziq Firdaus", "Form 3", ["BM", "MATH", "SCI"], 0], ["Irdina Firdaus", "Form 1", ["BM", "BI"], 0]]],
  ["Chong Wai Kit", [["Chloe Chong", "Standard 6", ["BI", "MATH", "BC"], 0]]],
  ["Priya Ramasamy", [["Divya Ramasamy", "Form 2", ["BI", "MATH"], 0], ["Kiran Ramasamy", "Standard 4", ["BI", "MATH"], 2]]],
  ["Ahmad Zulkifli", [["Danish Zulkifli", "Form 1", ["MATH", "SCI"], 0]]],
  ["Yap Soo Ying", [["Yap Kai Le", "Standard 5", ["BC", "MATH"], 0]]],
  ["Siti Mariam binti Hassan", [["Nur Alya", "Form 3", ["BM", "BI", "SCI"], 0], ["Muhammad Aqil", "Standard 6", ["BM", "MATH"], 1]]],
  ["Ng Boon Hock", [["Ng Yee Ting", "Form 1", ["MATH", "BI", "BC"], 0]]],
  ["Lakshmi Devi", [["Rohan Pillai", "Standard 5", ["BI", "SCI"], 0]]],
  ["Ismail bin Daud", [["Afiq Ismail", "Form 2", ["BM", "MATH"], 0], ["Alya Ismail", "Standard 4", ["BM", "BI"], 0]]],
  ["Goh Li Na", [["Goh Wen Xin", "Form 3", ["MATH", "SCI", "BC"], 0]]],
  ["Rosnah binti Ali", [["Qistina Aleesya", "Standard 6", ["BM", "MATH", "SCI"], 0]]],
  ["Teoh Kah Seng", [["Teoh Jun Ming", "Form 1", ["MATH", "BI"], 1]]],
  ["Anand Krishnan", [["Meera Anand", "Form 2", ["BI", "SCI", "MATH"], 0]]],
  ["Zainab binti Musa", [["Aiman Hakimi", "Standard 5", ["BM", "MATH"], 0], ["Ainul Mardhiah", "Form 1", ["BM", "SCI"], 0]]],
  ["Lee Kok Wah", [["Lee Xin Yi", "Standard 4", ["BC", "BI"], 0]]],
  ["Mohd Faiz bin Kamal", [["Irfan Faiz", "Form 3", ["MATH", "SCI"], 0]]],
  ["Ong Pei Shan", [["Ong Zhi Wei", "Standard 6", ["MATH", "BC"], 2]]],
  ["Sarala Nathan", [["Nisha Nathan", "Form 1", ["BI", "MATH"], 0]]],
  ["Hafizah binti Rahim", [["Sofia Hafizah", "Standard 5", ["BI", "MATH"], 0]]],
  ["Chan Yoke Mei", [["Chan Hao Ran", "Form 2", ["MATH", "BC"], 0]]],
  ["Rizal bin Hamzah", [["Ariff Rizal", "Form 3", ["BM", "MATH"], 0, "TEMPORARY_STOP"]]],
  ["Khoo Ai Ling", [["Khoo Wei Jie", "Form 2", ["MATH", "SCI"], 0, "WITHDRAWN"]]],
  ["Normah binti Salleh", [["Puteri Balqis", "Standard 4", ["BM", "MATH", "ART"], 3, "NEW"], ["Putra Haikal", "Form 1", ["MATH", "SCI"], 3, "NEW"]]],
  ["Vincent Loh", [["Loh Kai Xin", "Standard 5", ["BC", "MATH"], 3, "NEW"]]],
  ["Shanti Muniandy", [["Kavin Muniandy", "Form 3", ["SCI", "MATH"], 2]]],
  ["Azman bin Yahya", [["Amirul Azman", "Form 1", [], 2, "NEVER_ATTENDED"]]],
  ["Jessica Tay", [["Tay Yu Xuan", "Standard 6", [], 3, "NEW"]]],
];
const SCHOOLS: Record<string, string> = { Standard: "SK Taman Jaya", Form: "SMK Seksyen 7" };

async function main() {
  const { prisma } = await import("../src/lib/db");
  const { teacherInclude } = await import("../src/lib/teacher-service");
  const target = new URL(process.env.DATABASE_URL ?? "");
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(target.hostname) || target.pathname !== `/${QA_DB}`) throw new Error("Refusing: only the local QA database may be reset.");
  const actual = await prisma.$queryRaw<{ database: string }[]>`SELECT current_database()::text AS database`;
  assert.equal(actual[0].database, QA_DB);

  const month = currentMonth(), today = currentDate();
  const months = [shiftMonth(month, -3), shiftMonth(month, -2), shiftMonth(month, -1), month]; // Aug, Sep, Oct, Nov
  console.log(`Resetting ${QA_DB} with months ${months.join(", ")} (today ${today})`);

  try {
    await prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261104)`;
      // ── Wipe operational data (children before parents) ───────────────────
      await tx.journalEntry.deleteMany();
      await tx.attendanceRecord.deleteMany(); await tx.classSession.deleteMany();
      await tx.teacherSettlement.deleteMany(); await tx.teacherFundMovement.deleteMany();
      await tx.teacherStatementAdjustment.deleteMany(); await tx.teacherStatement.deleteMany();
      await tx.paymentAllocation.deleteMany(); await tx.studentPayment.deleteMany();
      await tx.invoiceItem.deleteMany(); await tx.invoice.deleteMany();
      await tx.teachingAssignment.deleteMany(); await tx.studentBillingAccess.deleteMany(); await tx.studentEnrollment.deleteMany();
      await tx.teacherSubjectRate.deleteMany(); await tx.teacherPayArrangement.deleteMany(); await tx.teacherSubject.deleteMany();
      await tx.remarkRead.deleteMany(); await tx.studentRemark.deleteMany(); await tx.studentStatusEvent.deleteMany(); await tx.parentAccess.deleteMany();
      await tx.auditLog.deleteMany(); await tx.loginEvent.deleteMany();
      await tx.teacher.deleteMany(); await tx.student.deleteMany();
      await tx.feePlanRate.deleteMany(); await tx.feePlan.deleteMany(); await tx.subject.deleteMany();
      await tx.expense.deleteMany(); await tx.expenseCategory.deleteMany(); await tx.lineItemPreset.deleteMany();
      await tx.outreachAuditLog.deleteMany(); await tx.outreach.deleteMany();
      const extraUsers = await tx.user.findMany({ where: { email: { not: "owner@qa.test" } }, select: { id: true } });
      await tx.userPermission.deleteMany({ where: { userId: { in: extraUsers.map(u => u.id) } } });
      await tx.user.deleteMany({ where: { id: { in: extraUsers.map(u => u.id) } } });

      // ── Centre and people ───────────────────────────────────────────────────
      const owner = await tx.user.update({ where: { email: "owner@qa.test" }, data: { name: "Centre Admin", active: true } });
      await tx.orgSettings.update({ where: { id: 1 }, data: {
        name: "Pusat Tuisyen Integriti Jaya", appName: "Integriti Jaya", appInitials: "IJ", tagline: "Tuition for Standard 4 to Form 3",
        phone: "011-1100 0000", email: "office@integriti-jaya.example", address: "12 Jalan Demo 3, Taman Contoh, 47300 Petaling Jaya, Selangor",
        bankName: "Demo Bank Berhad", bankAccountName: "Pusat Tuisyen Integriti Jaya", bankAccountNumber: "0000 0000 0000", logoUrl: "", parentPortalEnabled: false,
      } });
      const staff = await tx.user.create({ data: { email: "office@qa.test", name: "Nur Liyana", role: "STAFF", password: hash(QA_PASSWORD) } });
      // Staff permissions are shared by every staff account: start them on the Front desk preset
      // so the office login can take payments and see who owes.
      const frontDesk = await tx.permission.findMany({ where: { key: { in: normaliseStaffPermissions([...STAFF_PRESETS[0].keys]) } }, select: { id: true } });
      await tx.rolePermission.deleteMany({ where: { role: "STAFF" } });
      await tx.rolePermission.createMany({ data: frontDesk.map(p => ({ role: "STAFF", permissionId: p.id })) });
      const teacherUser = await tx.user.create({ data: { email: "teacher@qa.test", name: "Mr Wong Kah Wai", role: "TEACHER", password: hash(QA_PASSWORD) } });

      const subjectId: Record<string, string> = {};
      for (const s of SUBJECTS) subjectId[s.code] = (await tx.subject.create({ data: { code: s.code, name: s.name } })).id;
      // Fee plans: one per subject and level. Art & Colouring is a new class whose
      // fee hasn't been set, so billing shows a real "Needs fixing" case.
      const plan: Record<string, { id: string; label: string; rates: { id: string; month: string; amount: number }[] }> = {};
      for (const s of SUBJECTS) for (const level of LEVELS) {
        const key = `${s.code}|${level}`, label = `${s.name} · ${level}`;
        const amount = s.base + (isForm(level) ? 20 : 0);
        if (s.code === "ART" && isForm(level)) continue;
        const noFee = s.code === "ART";
        const created = await tx.feePlan.create({ data: { code: `${s.code}-${level.replace(/\s+/g, "").toUpperCase()}`, label, level, subjectId: subjectId[s.code] } });
        const rates = [];
        if (!noFee) rates.push(await tx.feePlanRate.create({ data: { feePlanId: created.id, effectiveMonth: months[0], amount } }));
        // One real price change: Form 3 Mathematics goes up from November.
        if (s.code === "MATH" && level === "Form 3") rates.push(await tx.feePlanRate.create({ data: { feePlanId: created.id, effectiveMonth: month, amount: amount + 10 } }));
        plan[key] = { id: created.id, label, rates: rates.map(r => ({ id: r.id, month: r.effectiveMonth, amount: r.amount })) };
      }
      const rateFor = (key: string, m: string) => plan[key].rates.filter(r => r.month <= m).sort((a, b) => b.month.localeCompare(a.month))[0];

      const teacherId: Record<string, string> = {};
      for (const [teacherIndex, t] of TEACHERS.entries()) {
        const created = await tx.teacher.create({ data: { name: t.name, teacherCode: `T${String(teacherIndex + 1).padStart(3, "0")}`, startMonth: months[0], userId: t.key === "wong" ? teacherUser.id : null, notes: "Fictional demo teacher." } });
        teacherId[t.key] = created.id;
        await tx.teacherPayArrangement.create({ data: { teacherId: created.id, effectiveMonth: months[0], mode: t.pay.mode, salary: t.pay.mode === "SALARY" ? t.pay.salary : 0 } });
        for (const code of t.subjects) await tx.teacherSubject.create({ data: { teacherId: created.id, subjectId: subjectId[code] } });
        if (t.pay.mode === "COMMISSION") for (const code of t.subjects) for (const level of t.levels) {
          await tx.teacherSubjectRate.create({ data: { teacherId: created.id, feePlanId: plan[`${code}|${level}`].id, effectiveMonth: months[0], mode: "PERCENT", value: t.pay.percent } });
        }
      }

      // ── Students, subjects and teaching ─────────────────────────────────────
      type Kid = { id: string; name: string; level: string; family: number; start: string; end: string | null; status: string; enrolments: { id: string; code: string; key: string }[] };
      const kids: Kid[] = [];
      let code = 0;
      for (const [f, [parentName, children]] of FAMILIES.entries()) {
        const phone = `011-1100 ${String(1001 + f).padStart(4, "0")}`;
        for (const [name, level, subjects, offset, statusOverride] of children) {
          const status = statusOverride ?? "ACTIVE";
          const start = months[Math.min(offset, 3)];
          const end = status === "WITHDRAWN" ? months[2] : status === "TEMPORARY_STOP" ? month : null; // first month not billed
          const created = await tx.student.create({ data: {
            studentCode: `S${String(++code).padStart(4, "0")}`, name, birthYear: BIRTH_YEAR[level], gender: null,
            school: SCHOOLS[isForm(level) ? "Form" : "Standard"], schoolLevel: level,
            parentName, parentPhone: phone, phoneKey: phone.replace(/\D/g, ""), parentEmail: `parent${f + 1}@family.example`,
            registeredOn: dayOf(start, offset === 3 ? 2 : 1), status, active: status === "ACTIVE" || status === "NEW",
            marketingStatus: f % 4 === 0 ? "ALLOWED" : "NOT_ALLOWED", createdAt: at(dayOf(start, offset === 3 ? 2 : 1)),
          } });
          const enrolments = [];
          for (const subject of subjects) {
            const key = `${subject}|${level}`;
            const enrolment = await tx.studentEnrollment.create({ data: { studentId: created.id, subjectId: subjectId[subject], feePlanId: plan[key].id, startMonth: start, endMonth: end } });
            await tx.teachingAssignment.create({ data: { teacherId: teacherId[teacherFor(subject, level).key], enrollmentId: enrolment.id, startMonth: start, endMonth: end } });
            enrolments.push({ id: enrolment.id, code: subject, key });
          }
          if (status !== "ACTIVE") await tx.studentStatusEvent.create({ data: { studentId: created.id, fromStatus: status === "NEW" ? null : "ACTIVE", toStatus: status,
            effectiveDate: status === "WITHDRAWN" ? dayOf(months[2], 1) : status === "TEMPORARY_STOP" ? dayOf(month, 1) : dayOf(start, 1),
            reason: { TEMPORARY_STOP: "Family travelling overseas for November", WITHDRAWN: "Moved to another town", NEVER_ATTENDED: "Registered but did not start", NEW: "New registration" }[status] ?? null,
            createdById: owner.id, createdByName: owner.name } });
          kids.push({ id: created.id, name, level, family: f, start, end, status, enrolments });
        }
      }
      // Teacher login sees Mr Wong's students' billing.
      const wongStudents = kids.filter(k => k.enrolments.some(e => teacherFor(e.code, k.level).key === "wong"));
      await tx.studentBillingAccess.createMany({ data: wongStudents.map(k => ({ userId: teacherUser.id, studentId: k.id })) });

      // ── Invoices and payments ───────────────────────────────────────────────
      let number = 0;
      const lateFamilies = new Set([6, 15]);     // owe Sep and Oct: "2 months or more"
      const partialFamily = 10;                  // part-paid October
      const creditFamily = 3;                    // paid RM 50 extra in October
      const teacherCash = new Set([1, 9, 12]);   // paid Mr Wong in cash
      const notYetInvoiced = new Set([18, 19, 20, 21, 22, 23]); // November still to issue
      const invoices: Prisma.InvoiceCreateManyInput[] = [], items: Prisma.InvoiceItemCreateManyInput[] = [];
      const payments: Prisma.StudentPaymentCreateManyInput[] = [], allocations: Prisma.PaymentAllocationCreateManyInput[] = [];
      const methods = ["Bank transfer", "DuitNow", "Online banking", "Cash", "TNG"];
      for (const [m, serviceMonth] of months.entries()) for (const [k, kid] of kids.entries()) {
        const due = kid.enrolments.filter(() => eligibleMonth(kid.start, kid.end, serviceMonth));
        if (!due.length) continue;
        if (m === 3 && notYetInvoiced.has(kid.family)) continue;
        if (m === 3 && kid.status === "NEW") continue; // new joiners wait for review
        const invoiceId = crypto.randomUUID();
        let total = 0;
        for (const [sortOrder, e] of due.entries()) {
          const rate = rateFor(e.key, serviceMonth);
          if (!rate) continue;
          items.push({ invoiceId, description: `${plan[e.key].label} — ${serviceMonth}`, unitPrice: rate.amount, quantity: 1, amount: rate.amount, kind: "SUBJECT", enrollmentId: e.id, rateId: rate.id, sortOrder });
          total += rate.amount;
        }
        if (m === 0 && kid.start === months[0]) { items.push({ invoiceId, description: "Registration fee", unitPrice: 50, quantity: 1, amount: 50, kind: "MISC", sortOrder: 9 }); total += 50; }
        total = roundMoney(total);
        const late = lateFamilies.has(kid.family) && m >= 1;
        const paidAmount = m === 3 ? (kid.family % 3 === 0 ? total : 0)
          : late ? 0 : m === 2 && kid.family === partialFamily ? roundMoney(total / 2) : total;
        const extra = m === 2 && kid.family === creditFamily && k % 2 === 0 ? 50 : 0;
        const receivedDay = m === 3 ? dayOf(serviceMonth, 3 + (k % 2)) : dayOf(serviceMonth, 5 + (k % 9));
        const cashToTeacher = teacherCash.has(kid.family) && m >= 2;
        const paidTime = `${String(9 + (k % 7)).padStart(2, "0")}:${["05", "20", "35", "50"][k % 4]}`;
        const method = cashToTeacher ? "Cash" : methods[k % methods.length];
        const status = paidAmount >= total ? "PAID" : "SENT";
        invoices.push({ id: invoiceId, number: ++number, studentId: kid.id, billingMonth: serviceMonth, issueDate: at(dayOf(serviceMonth, 1)), dueDate: at(dayOf(serviceMonth, 10)),
          status, paidAt: status === "PAID" ? at(receivedDay) : null, paymentMethod: status === "PAID" ? method : null, createdById: owner.id, createdAt: at(dayOf(serviceMonth, 1)) });
        if (paidAmount > 0) {
          const paymentId = crypto.randomUUID();
          payments.push({ id: paymentId, requestKey: paymentId, studentId: kid.id, amount: roundMoney(paidAmount + extra), receivedAt: at(receivedDay, paidTime), method,
            reference: cashToTeacher ? "Cash to Mr Wong" : `${method.toUpperCase().replace(/\s+/g, "")}-${serviceMonth.replace("-", "")}-${k + 1}`,
            holder: cashToTeacher ? "TEACHER" : "CENTRE", teacherId: cashToTeacher ? teacherId.wong : null, createdById: staff.id, createdAt: at(receivedDay, paidTime) });
          allocations.push({ paymentId, invoiceId, amount: paidAmount, createdById: staff.id, createdAt: at(receivedDay) });
        }
      }
      await tx.invoice.createMany({ data: invoices });
      await tx.invoiceItem.createMany({ data: items });
      // Receipt numbers in the order the money came in, as the app numbers them.
      [...payments].sort((a, b) => +new Date(a.receivedAt) - +new Date(b.receivedAt)).forEach((p, i) => { p.receiptNumber = i + 1; });
      await tx.studentPayment.createMany({ data: payments });
      await tx.paymentAllocation.createMany({ data: allocations });
      await tx.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: number } });
      // Today's activity feed: payments received today.
      for (const p of payments.filter(p => new Date(p.receivedAt) >= at(today, "00:00"))) {
        await tx.auditLog.create({ data: { entity: "Payment", entityId: p.id!, studentId: p.studentId, action: "CREATE", actorId: staff.id, actorName: staff.name,
          summary: `Recorded ${p.method} payment of RM ${Number(p.amount).toFixed(2)}`, createdAt: new Date(p.receivedAt) } });
      }

      // Mr Wong hands October's cash to the centre at month end; November's he still holds.
      const octoberCash = roundMoney(payments.filter(p => p.holder === "TEACHER" && new Date(p.receivedAt) < at(dayOf(month, 1), "00:00")).reduce((s, p) => s + Number(p.amount), 0));
      if (octoberCash > 0) await tx.teacherFundMovement.create({ data: { teacherId: teacherId.wong, requestKey: crypto.randomUUID(), kind: "HANDOVER", amount: octoberCash,
        date: at(dayOf(months[2], 31), "18:00"), reference: "October cash handed to office", createdById: staff.id } });

      // ── Teacher statements and payouts ──────────────────────────────────────
      const teachers = await tx.teacher.findMany({ include: teacherInclude });
      for (const teacher of teachers) for (const [m, serviceMonth] of months.slice(0, 3).entries()) {
        const october = m === 2;
        if (october && !["wong", "siti"].includes(TEACHERS.find(t => t.name === teacher.name)!.key)) continue; // rest still to approve
        const calc = calculateTeacher(teacher, serviceMonth);
        assert.equal(calc.issues.length, 0, `${teacher.name} ${serviceMonth}: ${calc.issues.join(" ")}`);
        const approvedAt = at(dayOf(shiftMonth(serviceMonth, 1), 3));
        const statement = await tx.teacherStatement.create({ data: { teacherId: teacher.id, month: serviceMonth, gross: calc.gross, snapshot: calc as unknown as Prisma.InputJsonValue, approvedById: owner.id, approvedAt } });
        if (october && teacher.name === "Mr Wong Kah Wai") continue; // approved, payout still to record
        await tx.teacherSettlement.create({ data: { statementId: statement.id, requestKey: crypto.randomUUID(), offsetAmount: 0, paidAmount: calc.gross,
          date: at(dayOf(shiftMonth(serviceMonth, 1), 5)), reference: `Bank transfer ${serviceMonth} pay`, createdById: owner.id } });
      }

      // ── Classes and attendance ──────────────────────────────────────────────
      const monday = new Date(at(today)); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      const weekDay = (offset: number) => { const d = new Date(monday); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
      const sessionPlans: [string, string, string, number, string, string?][] = [
        ["wong", "MATH", "Form 1", 0, "16:00"], ["siti", "BM", "Standard 5", 0, "17:30"], ["lee", "BI", "Form 2", 1, "16:00", "priya"],
        ["faizal", "SCI", "Form 1", 1, "17:30"], ["tan", "BC", "Standard 4", 2, "15:00"],
        ["wong", "MATH", "Form 1", -7, "16:00"], ["siti", "BM", "Standard 5", -7, "17:30"], ["lee", "BI", "Form 2", -6, "16:00"],
      ];
      for (const [i, [tKey, subject, level, offset, time, cover]] of sessionPlans.entries()) {
        const date = weekDay(offset);
        if (date > today) continue;
        const roster = kids.filter(k => k.enrolments.some(e => e.key === `${subject}|${level}`) && eligibleMonth(k.start, k.end, date.slice(0, 7)));
        if (!roster.length) continue;
        const session = await tx.classSession.create({ data: { teacherId: teacherId[tKey], taughtById: teacherId[cover ?? tKey], feePlanId: plan[`${subject}|${level}`].id, date, startTime: time,
          kind: cover ? "REPLACEMENT" : "REGULAR", status: "HELD", createdById: staff.id, note: cover ? "Ms Lee on medical leave" : null } });
        await tx.attendanceRecord.createMany({ data: roster.map((k, r) => ({ sessionId: session.id, studentId: k.id, enrollmentId: k.enrolments.find(e => e.key === `${subject}|${level}`)!.id,
          status: (r + i) % 9 === 4 ? "ABSENT" : (r + i) % 11 === 6 ? "LATE" : "PRESENT", markedById: staff.id })) });
      }

      // ── Remarks, expenses, extras ───────────────────────────────────────────
      const aisyah = kids.find(k => k.name === "Aisyah Rahman")!, arjun = kids.find(k => k.name === "Arjun Kumar")!;
      await tx.studentRemark.createMany({ data: [
        { studentId: aisyah.id, body: "Strong in algebra; needs more practice on fractions word problems.", audience: "TEAM", authorId: teacherUser.id, authorName: "Mr Wong Kah Wai", authorRole: "TEACHER", createdAt: at(dayOf(month, 2), "18:10") },
        { studentId: arjun.id, body: "Parent asked for a progress update before the PT3 trial exam.", audience: "STAFF", authorId: staff.id, authorName: staff.name, authorRole: "STAFF", createdAt: at(dayOf(month, 3), "11:00") },
        // Office → teacher: shows as a new remark on Mr Wong's Today page.
        { studentId: aisyah.id, body: "Parent says Aisyah will miss class next Tuesday for a school trip.", audience: "TEAM", authorId: staff.id, authorName: staff.name, authorRole: "STAFF", createdAt: at(dayOf(month, 4), "16:20") },
      ] });
      const categories = ["Rent", "Utilities", "Supplies", "Maintenance", "Marketing"];
      for (const [sortOrder, name] of categories.entries()) await tx.expenseCategory.create({ data: { name, sortOrder } });
      for (const [m, serviceMonth] of months.entries()) {
        const rows: [string, string, string, number, number][] = [
          ["Rent", "Taman Contoh Properties", "Monthly centre rental", 1200, 1], ["Utilities", "Demo Electricity", "Electricity bill", 410 + m * 15, 6],
          ["Utilities", "Demo Fibre", "Internet", 149, 6], ["Supplies", "Demo Stationers", "Workbooks and stationery", 260 + m * 30, 8],
        ];
        if (m === 1) rows.push(["Marketing", "Demo Print Shop", "Flyers for school holiday class", 180, 12]);
        if (m === 2) rows.push(["Maintenance", "Demo Aircon Services", "Air-conditioner servicing", 240, 15]);
        for (const [category, vendor, description, amount, day] of rows) {
          const date = dayOf(serviceMonth, day);
          if (date > today) continue;
          await tx.expense.create({ data: { date: at(date), category, vendor, description, amount, paymentMethod: category === "Rent" ? "Bank transfer" : "Cash", createdById: owner.id } });
        }
      }
      for (const [sortOrder, [description, defaultPrice]] of ([["Registration fee", 50], ["Workbook", 25], ["Exam practice papers", 15], ["Holiday class", 120]] as const).entries()) {
        await tx.lineItemPreset.create({ data: { description, defaultPrice, sortOrder } });
      }
    }, { timeout: 180000, maxWait: 10000 });

    // The demo data was written directly, so post it to the ledger in one go.
    const { rebuildLedger } = await import("../src/lib/accounting");
    console.log(`Ledger: ${(await rebuildLedger(prisma)).entries} journal entries`);

    // ── Checks ────────────────────────────────────────────────────────────────
    for (const invoice of await prisma.invoice.findMany({ include: { items: true, allocations: { include: { payment: true } } } })) {
      const b = invoiceBalance(invoice);
      assert(b.paid <= b.total, `Over-allocated invoice #${invoice.number}`);
      assert(invoice.status !== "PAID" || b.due === 0, `Invoice #${invoice.number} marked paid with money due`);
      for (const a of invoice.allocations) assert.equal(a.payment.studentId, invoice.studentId);
    }
    const counts = { students: await prisma.student.count(), teachers: await prisma.teacher.count(), invoices: await prisma.invoice.count(), payments: await prisma.studentPayment.count(),
      statements: await prisma.teacherStatement.count(), classes: await prisma.classSession.count(), expenses: await prisma.expense.count(), users: await prisma.user.count() };
    console.log(JSON.stringify({ result: "PASS", counts }, null, 2));
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
