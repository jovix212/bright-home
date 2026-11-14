/**
 * Go-live data load from the filled template (docs/migration/Integriti_Jaya_data_template.xlsx).
 *
 *   Check only:  node --import tsx scripts/migration-load.ts <filled.xlsx>
 *   Load:        node --import tsx scripts/migration-load.ts <filled.xlsx> --apply
 *   Options:     --accept-standard-fees  load students with a special fee at the standard fee
 *
 * The target is DATABASE_URL / DATABASE_URL_UNPOOLED from the environment (set them for the
 * database being loaded; the script never reads production secrets itself). It loads only into a
 * database with no students, teachers or invoices yet, in one transaction: all of it or none.
 * Balances on the start date post to the books as opening balances (accounting-rules.ts), and the
 * reconciliation runs at the end. Passwords are never in the file: sign-ins get a random password
 * and the owner sets each one in Settings → Access.
 */
import { config } from "dotenv";
import crypto from "node:crypto";
import * as XLSX from "xlsx";

if (!process.env.DATABASE_URL) config({ path: ".env.development.local", quiet: true });

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith("--"));
const apply = args.includes("--apply");
const acceptStandardFees = args.includes("--accept-standard-fees");

async function main() {
  if (!file) throw new Error("Usage: node --import tsx scripts/migration-load.ts <filled.xlsx> [--apply] [--accept-standard-fees]");
  const { readWorkbook } = await import("../src/lib/migration-workbook");
  const book = XLSX.readFile(file, { cellDates: true });
  // Read every sheet from cell A1, so column positions match the template even when column A is empty.
  const grid = (ws: XLSX.WorkSheet) => {
    const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    range.s = { r: 0, c: 0 };
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, range }) as (string | number | Date | null)[][];
  };
  const sheets = Object.fromEntries(book.SheetNames.map(n => [n, grid(book.Sheets[n])]));
  const { plan, errors, warnings, businessType, logoNote } = readWorkbook(sheets, { acceptStandardFees });

  const where = (p: { sheet: string; row: number | null }) => `${p.sheet}${p.row ? ` row ${p.row}` : ""}`;
  console.log(`\n${file}\nStart month ${plan.start || "?"} · ${plan.fees.length} fees · ${plan.teachers.length} teachers · ${plan.commission.length} commission rates · ${plan.students.length} students · ${plan.enrolments.length} subjects taken · ${plan.unpaid.length} unpaid · ${plan.prepaid.length} paid in advance · ${plan.teacherMoney.length} teacher money · ${plan.staff.length} staff · ${plan.extras.length} extra charges · ${plan.categories.length} expense categories`);
  for (const w of warnings) console.log(`  WARN  ${where(w)}: ${w.message}`);
  for (const e of errors) console.log(`  ERROR ${where(e)}: ${e.message}`);
  if (errors.length) { console.log(`\n${errors.length} problem(s) to fix in the workbook. Nothing was loaded.`); process.exitCode = 1; return; }
  if (!apply) { console.log("\nThe workbook is ready to load. Run again with --apply to load it."); return; }

  const { prisma } = await import("../src/lib/db");
  const { hashPassword } = await import("../src/lib/password-hash");
  const { STAFF_PRESETS, normaliseStaffPermissions } = await import("../src/lib/permission-registry");
  const { TEACHER_BILLING_KEYS } = await import("../src/lib/tuition-calculation");
  const { nextStudentCodeNumber, formatStudentCode } = await import("../src/lib/student-code");
  const { isCurrentStatus, phoneKey } = await import("../src/lib/student-lifecycle");
  const { postInvoice, postPayment, postStatement, postHandover, postOpeningBalances } = await import("../src/lib/accounting");
  const { OPENING_KIND, OPENING_METHOD, monthStart } = await import("../src/lib/accounting-rules");
  const { reconcileLedger } = await import("../src/lib/accounting-check");
  const { writeAudit } = await import("../src/lib/audit-log");
  const { monthLabel } = await import("../src/lib/telegram");
  const { INVOICE_START } = await import("../src/lib/lifecycles");

  try {
    const [students, teachers, invoices] = await Promise.all([prisma.student.count(), prisma.teacher.count(), prisma.invoice.count()]);
    if (students || teachers || invoices) throw new Error(`Refusing: this database already has ${students} students, ${teachers} teachers and ${invoices} invoices. Load into a fresh database.`);
    const owner = await prisma.user.findFirst({ where: { role: "OWNER", active: true }, orderBy: { createdAt: "asc" } });
    if (!owner) throw new Error("Refusing: the database has no owner account. Run the seed first.");
    const actor = { id: owner.id, name: owner.name };
    const opening = new Date(monthStart(plan.start).getTime() - 1); // last moment before the start month
    const randomPassword = async () => hashPassword(crypto.randomBytes(24).toString("base64url"));
    const needsPassword: string[] = [];
    const started = Date.now();

    await prisma.$transaction(async tx => {
      // Centre settings
      const c = plan.centre;
      await tx.orgSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
      await tx.orgSettings.update({ where: { id: 1 }, data: {
        name: c.name, tagline: c.tagline, phone: c.phone, email: c.email, address: c.address,
        bankName: c.bankName, bankAccountName: c.accountName, bankAccountNumber: c.accountNumber,
        appName: c.appName, appInitials: c.badge, ...(c.colour ? { primaryColor: c.colour } : {}),
        ...(c.idle !== null ? { idleLogoutMinutes: c.idle } : {}), ...(c.attention !== null ? { attentionDays: c.attention } : {}),
        ...(c.parents !== null ? { parentPortalEnabled: c.parents } : {}),
        telegramChannel: c.channel, telegramInviteLink: c.invite, telegramAutoMonthly: Boolean(c.auto && c.channel), telegramMonthlyMessage: c.wording,
      } });

      // What staff may do
      if (c.staffPreset) {
        const preset = STAFF_PRESETS.find(p => p.label === c.staffPreset)!;
        const keys = normaliseStaffPermissions([...preset.keys]);
        const perms = await tx.permission.findMany({ where: { key: { in: keys } } });
        await tx.rolePermission.deleteMany({ where: { role: "STAFF" } });
        if (perms.length) await tx.rolePermission.createMany({ data: perms.map(p => ({ role: "STAFF", permissionId: p.id })) });
      }

      // Expense categories and extra charges replace the defaults
      if (plan.categories.length) {
        await tx.expenseCategory.updateMany({ data: { active: false } });
        for (const [i, name] of plan.categories.entries()) {
          const found = await tx.expenseCategory.findFirst({ where: { name } });
          if (found) await tx.expenseCategory.update({ where: { id: found.id }, data: { active: true, sortOrder: i } });
          else await tx.expenseCategory.create({ data: { name, sortOrder: i } });
        }
      }
      if (plan.extras.length) {
        await tx.lineItemPreset.updateMany({ data: { active: false } });
        for (const [i, x] of plan.extras.entries()) await tx.lineItemPreset.create({ data: { description: x.description, defaultPrice: x.price, priceLabel: x.label, sortOrder: i } });
      }

      // Subjects, fee per level, fee rates
      const subjectIds = new Map<string, string>(), planIds = new Map<string, string>();
      const usedCodes = new Set((await tx.subject.findMany({ select: { code: true } })).map(s => s.code));
      for (const f of plan.fees) {
        if (!subjectIds.has(f.subject)) {
          let code = f.code || f.subject.split(/\s+/).map(w => w[0]).join("").toUpperCase().replace(/[^A-Z0-9]/g, "") || "SUBJ";
          for (let n = 2; usedCodes.has(code); n++) code = `${(f.code || code).replace(/\d+$/, "")}${n}`;
          usedCodes.add(code);
          const existing = await tx.subject.findFirst({ where: { name: { equals: f.subject, mode: "insensitive" } } });
          subjectIds.set(f.subject, existing?.id ?? (await tx.subject.create({ data: { name: f.subject, code } })).id);
        }
        const key = `${f.subject}|${f.level}`;
        if (!planIds.has(key)) planIds.set(key, (await tx.feePlan.create({ data: { subjectId: subjectIds.get(f.subject)!, level: f.level, code: `fee-${crypto.randomUUID()}`, label: `${f.subject} · ${f.level}` } })).id);
        await tx.feePlanRate.create({ data: { feePlanId: planIds.get(key)!, effectiveMonth: f.month, amount: f.amount } });
      }

      // Staff sign-ins
      for (const s of plan.staff) {
        await tx.user.create({ data: { name: s.name, email: s.email, role: s.role, password: await randomPassword() } });
        needsPassword.push(`${s.name} <${s.email}> (${s.role === "OWNER" ? "Owner" : "Staff"})`);
      }

      // Teachers, their sign-ins, pay and subjects
      const teacherIds = new Map<string, string>(), teacherUsers = new Map<string, string>();
      const billingPerms = await tx.permission.findMany({ where: { key: { in: [...TEACHER_BILLING_KEYS] } } });
      for (const [teacherIndex, t] of plan.teachers.entries()) {
        const user = t.email ? await tx.user.create({ data: { name: t.name, email: t.email, role: "TEACHER", password: await randomPassword() } }) : null;
        if (user) { teacherUsers.set(t.name, user.id); needsPassword.push(`${t.name} <${t.email}> (Teacher)`); }
        const teacher = await tx.teacher.create({ data: { name: t.name, teacherCode: `T${String(teacherIndex + 1).padStart(3, "0")}`, userId: user?.id ?? null, startMonth: t.startMonth, notes: t.notes || null, phone: t.mobile || null, phoneKey: t.mobile ? phoneKey(t.mobile) || null : null,
          payArrangements: { create: { effectiveMonth: t.startMonth, mode: t.mode, salary: t.salary } } } });
        teacherIds.set(t.name, teacher.id);
        const tags = new Set([...t.tags, ...plan.enrolments.filter(e => e.teacher === t.name).map(e => e.subject), ...plan.commission.filter(r => r.teacher === t.name).map(r => r.subject)]);
        if (tags.size) await tx.teacherSubject.createMany({ data: [...tags].map(s => ({ teacherId: teacher.id, subjectId: subjectIds.get(s)! })) });
        if (user) {
          const keys = [...(t.canBill ? ["invoice.monthly.create", "invoice.misc.add"] : []), ...(t.canSeeUnpaid ? ["student.outstanding.view"] : [])];
          const perms = billingPerms.filter(p => keys.includes(p.key));
          if (perms.length) await tx.userPermission.createMany({ data: perms.map(p => ({ userId: user.id, permissionId: p.id })) });
        }
      }
      for (const r of plan.commission) {
        const t = plan.teachers.find(x => x.name === r.teacher)!;
        await tx.teacherSubjectRate.create({ data: { teacherId: teacherIds.get(r.teacher)!, feePlanId: planIds.get(`${r.subject}|${r.level}`)!, effectiveMonth: t.startMonth, mode: r.mode, value: r.value } });
      }

      // Students (the app importer's rules and student IDs)
      const studentIds = new Map<string, string>();
      let next = await nextStudentCodeNumber(tx);
      for (const s of plan.students) {
        const registered = s.registeredOn ?? `${plan.start}-01`;
        const student = await tx.student.create({ data: {
          studentCode: formatStudentCode(next++), name: s.name, chineseName: s.chineseName, birthYear: s.birthYear, dateOfBirth: s.dateOfBirth, gender: s.gender, school: s.school,
          schoolLevel: s.schoolLevel, address: s.address, parentName: s.parentName, parentPhone: s.parentPhone, phoneKey: s.phoneKey, parentEmail: s.parentEmail,
          parentTelegram: s.parentTelegram, registeredOn: registered, status: s.status, marketingStatus: s.marketingStatus, notes: s.notes, active: isCurrentStatus(s.status),
        } });
        await tx.studentStatusEvent.create({ data: { studentId: student.id, toStatus: s.status, effectiveDate: registered, reason: "Loaded at go-live", createdById: actor.id, createdByName: actor.name } });
        studentIds.set(s.key, student.id);
      }

      // Subjects taken and who teaches them; teachers' billing access follows their students
      for (const e of plan.enrolments) {
        const t = plan.teachers.find(x => x.name === e.teacher)!;
        const enrolment = await tx.studentEnrollment.create({ data: { studentId: studentIds.get(e.studentKey)!, subjectId: subjectIds.get(e.subject)!, feePlanId: planIds.get(`${e.subject}|${e.level}`)!, startMonth: e.month } });
        await tx.teachingAssignment.create({ data: { teacherId: teacherIds.get(e.teacher)!, enrollmentId: enrolment.id, startMonth: e.month > t.startMonth ? e.month : t.startMonth } });
      }
      for (const t of plan.teachers) {
        const userId = teacherUsers.get(t.name);
        if (!userId || !(t.canBill || t.canSeeUnpaid)) continue;
        const ids = [...new Set(plan.enrolments.filter(e => e.teacher === t.name).map(e => studentIds.get(e.studentKey)!))];
        if (ids.length) await tx.studentBillingAccess.createMany({ data: ids.map(studentId => ({ userId, studentId })) });
      }

      // Money on the start date: fees still owed, paid in advance, teacher money, bank and cash
      let counter = (await tx.orgSettings.findUniqueOrThrow({ where: { id: 1 } })).invoiceCounter;
      for (const u of plan.unpaid) {
        counter += 1;
        const invoice = await tx.invoice.create({ data: { number: counter, studentId: studentIds.get(u.studentKey)!, billingMonth: u.month, issueDate: opening, status: INVOICE_START.opening,
          notes: ["Brought forward from the old records", u.note].filter(Boolean).join(" · "), createdById: actor.id,
          items: { create: [{ description: `Fees for ${monthLabel(u.month)} (brought forward)`, unitPrice: u.amount, quantity: 1, amount: u.amount, kind: OPENING_KIND, sortOrder: 0 }] } } });
        await postInvoice(tx, invoice.id);
      }
      const wanted = plan.centre.nextInvoice ? plan.centre.nextInvoice - 1 : counter;
      if (wanted < counter) throw new Error(`Next invoice number ${plan.centre.nextInvoice} is already used by the ${plan.unpaid.length} brought-forward invoices. Choose ${counter + 1} or higher.`);
      await tx.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: wanted } });

      for (const p of plan.prepaid) {
        const payment = await tx.studentPayment.create({ data: { requestKey: `golive:${crypto.randomUUID()}`, studentId: studentIds.get(p.studentKey)!, amount: p.amount, receivedAt: opening,
          method: OPENING_METHOD, reference: p.note || "Paid in advance before go-live", holder: "CENTRE", createdById: actor.id } });
        await postPayment(tx, payment.id);
      }
      for (const m of plan.teacherMoney) {
        const teacherId = teacherIds.get(m.teacher)!;
        if (m.held > 0) {
          const movement = await tx.teacherFundMovement.create({ data: { requestKey: `golive:${crypto.randomUUID()}`, teacherId, kind: OPENING_KIND, amount: m.held, date: opening, reference: m.note || "Held at go-live", createdById: actor.id } });
          await postHandover(tx, movement.id);
        }
        if (m.owed > 0 && m.month) {
          const statement = await tx.teacherStatement.create({ data: { teacherId, month: m.month, gross: m.owed, approvedById: actor.id,
            snapshot: { opening: true, teacherId, teacherName: m.teacher, month: m.month, mode: "OPENING", gross: m.owed, students: 0, enrolments: 0, lines: [], issues: [], note: m.note } } });
          await postStatement(tx, statement.id);
        }
      }
      await postOpeningBalances(tx, { date: opening, cash: plan.centre.bank + plan.centre.cashInHand, capital: plan.centre.capital });

      await writeAudit(tx, { entity: "Migration", entityId: plan.start, action: "GO_LIVE_LOAD", actor,
        summary: `Go-live load for ${plan.start}: ${plan.students.length} students, ${plan.teachers.length} teachers, ${plan.enrolments.length} subjects taken, ${plan.unpaid.length} brought-forward invoices` });
    }, { timeout: 600_000, maxWait: 30_000 });

    const checks = await reconcileLedger(prisma);
    console.log(`\nLoaded in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
    for (const ch of checks) console.log(`  ${ch.ok ? "PASS" : "FAIL"}  ${ch.name}: ledger ${ch.ledger.toFixed(2)} · records ${ch.records.toFixed(2)}`);
    console.log(`\nSign-ins created without a usable password (owner sets each in Settings → Access):\n${needsPassword.map(n => `  - ${n}`).join("\n") || "  (none)"}`);
    console.log(`\nStill to do by hand: upload the logo (${logoNote || "not sent"}); business type for the accountant: ${businessType || "not given"}; set TELEGRAM_BOT_TOKEN on the server if Telegram is used.`);
    if (checks.some(ch => !ch.ok)) process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
}
main().catch(error => { console.error(`\n${error instanceof Error ? error.message : error}`); process.exitCode = 1; });
