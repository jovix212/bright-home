import { saveTeacherSubjects } from "./teacher-subjects";
import type { Prisma } from "@/generated/prisma/client";
import { assertFinanceAccess, assertTeacherEditable } from "./teacher-service";
import { eligibleMonth } from "./tuition-calculation";
import { formatTeacherCode, nextTeacherCodeNumber, teacherIdEmail } from "./teacher-code";

// Assignment recovery only adds capabilities. Read the current tags inside
// the transaction so a stale editor cannot remove another staff member's work.
export async function addTeacherTeachingSubjects(tx: Prisma.TransactionClient, actorId: string, input: { teacherId: string; month: string; subjectIds: string[] }) {
  await assertFinanceAccess(tx, actorId, "teacher.manage");
  const teacher = await tx.teacher.findUniqueOrThrow({ where: { id: input.teacherId }, include: { subjectTags: true } });
  if (!eligibleMonth(teacher.startMonth, teacher.endMonth, input.month)) throw new Error("Choose a teacher who is teaching during the selected month.");
  const subjectIds = [...new Set([...teacher.subjectTags.map(tag => tag.subjectId), ...input.subjectIds])];
  await saveTeacherSubjects(tx, teacher.id, subjectIds);
  return { teacherId: teacher.id, subjectIds };
}

/** The mobile number as typed plus its digits-only key; with the Teacher ID it opens the attendance-only page. Undefined leaves it untouched. */
function teacherPhone(phone: string | undefined) {
  if (phone === undefined) return {};
  const digits = phone.replace(/\D/g, "");
  const key = digits.startsWith("60") ? `0${digits.slice(2)}` : digits;
  return { phone: phone.trim() || null, phoneKey: key || null };
}

type TeacherInput = {
  id: string; name: string; startMonth: string; endMonth: string; notes: string; phone?: string;
  subjectIds?: string[]; existingAccountId?: string; mode?: "COMMISSION" | "SALARY"; salary?: number;
  login?: { email?: string; password: string };
};

// A teacher is created once. The optional sign-in account is created in the
// same transaction; account IDs are never editable on an existing teacher.
export async function saveTeacherIdentity(tx: Prisma.TransactionClient, actorId: string, input: TeacherInput) {
  await assertFinanceAccess(tx, actorId, "teacher.manage");
  if (input.id) {
    if (input.existingAccountId || input.login) throw new Error("Manage sign-in access from this teacher's Sign-in & billing section.");
    const old = await tx.teacher.findUniqueOrThrow({ where: { id: input.id } });
    if (old.startMonth !== input.startMonth || old.endMonth !== (input.endMonth || null)) {
      await assertTeacherEditable(tx, old.id, [old.startMonth, input.startMonth, old.endMonth || "9999-12", input.endMonth || "9999-12"].sort()[0]);
    }
    await tx.teacher.update({ where: { id: old.id }, data: { name: input.name, startMonth: input.startMonth, endMonth: input.endMonth || null, notes: input.notes || null, ...teacherPhone(input.phone) } });
    if (input.subjectIds) await saveTeacherSubjects(tx, old.id, input.subjectIds);
    if (old.userId) await tx.user.update({ where: { id: old.userId }, data: { name: input.name } });
    return old.id;
  }
  if (!input.mode) throw new Error("Choose salary or commission.");
  let userId: string | null = null, name = input.name;
  const teacherCode = formatTeacherCode(await nextTeacherCodeNumber(tx));
  if (input.existingAccountId) {
    await assertFinanceAccess(tx, actorId, "user.manage");
    if (input.login) throw new Error("This teacher already has a sign-in account.");
    const account = await tx.user.findUnique({ where: { id: input.existingAccountId }, include: { teacherProfile: { select: { id: true } } } });
    if (!account || account.role !== "TEACHER") throw new Error("Teacher account not found.");
    if (account.teacherProfile) throw new Error("This teacher is already set up. Open their existing record.");
    userId = account.id; name = account.name;
  } else if (input.login) {
    await assertFinanceAccess(tx, actorId, "user.manage");
    // The email is optional: without one the teacher signs in with the Teacher ID alone.
    const email = input.login.email || teacherIdEmail(teacherCode);
    if (await tx.user.findUnique({ where: { email } })) throw new Error("That email already has an account. Use its existing teacher record or finish its teacher setup.");
    const account = await tx.user.create({ data: { name, email, password: input.login.password, role: "TEACHER" } });
    userId = account.id;
  }
  const teacher = await tx.teacher.create({ data: { name, userId, teacherCode, startMonth: input.startMonth, endMonth: input.endMonth || null, notes: input.notes || null, ...teacherPhone(input.phone),
    payArrangements: { create: { effectiveMonth: input.startMonth, mode: input.mode, salary: input.mode === "SALARY" ? input.salary ?? 0 : 0 } } } });
  if (input.subjectIds) await saveTeacherSubjects(tx, teacher.id, input.subjectIds);
  return teacher.id;
}

export async function saveTeacherSignIn(tx: Prisma.TransactionClient, actorId: string, input: { teacherId: string; email: string; active: boolean; password?: string }) {
  await assertFinanceAccess(tx, actorId, "user.manage");
  const teacher = await tx.teacher.findUniqueOrThrow({ where: { id: input.teacherId }, include: { user: true } });
  // A blank email means "Teacher ID only".
  const email = input.email || (teacher.teacherCode ? teacherIdEmail(teacher.teacherCode) : "");
  if (!email) throw new Error("Enter a sign-in email for this teacher.");
  const existingEmail = await tx.user.findUnique({ where: { email } });
  if (existingEmail && existingEmail.id !== teacher.userId) throw new Error("That email already belongs to another account.");
  if (teacher.user) {
    if (teacher.user.role !== "TEACHER") throw new Error("This account has a conflicting role. Review it before granting teacher access.");
    await tx.user.update({ where: { id: teacher.user.id }, data: { name: teacher.name, email, active: input.active, ...(input.password ? { password: input.password } : {}) } });
  } else {
    if (!input.password) throw new Error("Set an initial password to enable sign-in.");
    const account = await tx.user.create({ data: { name: teacher.name, email, password: input.password, role: "TEACHER", active: input.active } });
    await tx.teacher.update({ where: { id: teacher.id }, data: { userId: account.id } });
  }
  return email;
}
