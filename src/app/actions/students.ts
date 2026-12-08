"use server";

import { normalizeSchoolLevel } from "@/lib/school-level";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, requireUser, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { FEATURES } from "@/config/features";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";
import type { ContextMutationState } from "@/lib/context-forms";
import { writeAudit } from "@/lib/audit";
import { markRemarksRead } from "@/lib/remarks";
import { forgetMenuCounts } from "@/lib/menu-counts";
import { currentDate, currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth } from "@/lib/tuition-calculation";
import { assertTeacherEditable } from "@/lib/teacher-service";
import { nextStudentCodeNumber, formatStudentCode } from "@/lib/student-code";
import {
  STUDENT_FIELD_LABELS, diffFields, findDuplicateStudents, isCurrentStatus, isMarketingStatus, isStudentStatus,
  phoneKey, resolveBirthYear, statusLabel, studentMoveProblem, transitionLabel, validIsoDate, GENDERS,
} from "@/lib/student-lifecycle";
import { ATTENDED_STATUSES } from "@/lib/attendance";

const optional = z.string().optional().default("").transform((v) => v.trim() || null);
const studentSchema = z.object({
  name: z.string().trim().min(1, "Student name is required.").max(160),
  chineseName: optional,
  birthYear: z.string().trim().optional().default(""),
  dateOfBirth: z.string().trim().optional().default(""),
  gender: z.string().trim().optional().default("").refine(v => !v || (GENDERS as readonly string[]).includes(v), "Choose a listed option."),
  school: optional,
  schoolLevel: optional.transform(normalizeSchoolLevel),
  address: optional,
  parentName: z.string().trim().min(1, "Parent name is required.").max(160),
  parentPhone: z.string().trim().min(1, "Parent mobile is required.").refine(v => phoneKey(v).length >= 9 && phoneKey(v).length <= 15, "Enter a mobile number with 9–15 digits."),
  parentEmail: z.string().optional().default("").transform((v) => v.trim() || null).refine(v => !v || z.email().safeParse(v).success, "Enter a valid email or leave it blank."),
  parentTelegram: optional,
  registeredOn: z.string().trim().optional().default(""),
  marketingStatus: z.string().optional().default("NOT_ALLOWED").refine(isMarketingStatus, "Choose a marketing permission."),
  notes: optional,
});

type StudentInput = z.infer<typeof studentSchema>;

function parseStudent(formData: FormData, requireBirthYear: boolean):
  { error: ContextMutationState<never> } | { data: ReturnType<typeof studentData> } {
  const parsed = studentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: toFieldErrors(parsed.error) as ContextMutationState<never> };
  const d = parsed.data;
  const year = resolveBirthYear(d, Number(currentDate().slice(0, 4)));
  if (year.error) return { error: { status: "error", message: "Please fix the highlighted fields.", fieldErrors: { [year.error.field]: year.error.message } } };
  if (requireBirthYear && year.birthYear === null) return { error: { status: "error", message: "Please fix the highlighted fields.", fieldErrors: { birthYear: "Birth year is required. Enter the year if the exact date is not known." } } };
  if (d.registeredOn && !validIsoDate(d.registeredOn)) return { error: { status: "error", message: "Please fix the highlighted fields.", fieldErrors: { registeredOn: "Use a real date." } } };
  return { data: studentData(d, year) };
}

function studentData(d: StudentInput, year: { birthYear: number | null; dateOfBirth: string | null }) {
  return {
    name: d.name, chineseName: d.chineseName, birthYear: year.birthYear, dateOfBirth: year.dateOfBirth,
    gender: d.gender || null, school: d.school, schoolLevel: d.schoolLevel, address: d.address,
    parentName: d.parentName, parentPhone: d.parentPhone, phoneKey: phoneKey(d.parentPhone),
    parentEmail: d.parentEmail, parentTelegram: d.parentTelegram, registeredOn: d.registeredOn || currentDate(),
    marketingStatus: d.marketingStatus, notes: d.notes,
  };
}

async function duplicateCheck(data: { name: string; chineseName: string | null; birthYear: number | null; phoneKey: string }, excludeId?: string) {
  const firstWord = data.name.trim().split(/\s+/)[0] ?? "";
  const candidates = await prisma.student.findMany({
    where: { OR: [
      { phoneKey: data.phoneKey },
      { name: { contains: firstWord, mode: "insensitive" } },
      ...(data.chineseName ? [{ chineseName: data.chineseName }] : []),
    ] },
    select: { id: true, name: true, chineseName: true, birthYear: true, phoneKey: true, studentCode: true },
    take: 400,
  });
  const matches = findDuplicateStudents(data, candidates, excludeId);
  return matches.map(m => ({ ...m, code: candidates.find(c => c.id === m.id)?.studentCode ?? "" }));
}

export async function createStudent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await saveNewStudent(formData);
  if (result.status !== "success") return result.status === "idle" ? actionError("Nothing saved.") : result;
  await setFlash("Student added");
  redirect(FEATURES.tuitionBilling ? `/students/${result.result.studentId}` : "/students");
}

async function saveNewStudent(formData: FormData): Promise<ContextMutationState<{ studentId: string }>> {
  requireFeature("students");
  const actor = await requirePermission("student.create");
  const parsed = parseStudent(formData, true);
  if ("error" in parsed) return parsed.error;
  const d = parsed.data;
  const initial = String(formData.get("status") ?? "NEW");
  if (!["NEW", "ACTIVE", "NEVER_ATTENDED"].includes(initial)) return { status: "error", message: "Choose New, Active or Registered, never attended." };

  if (formData.get("confirmDifferent") !== "yes") {
    const duplicates = await duplicateCheck(d);
    if (duplicates.length) {
      const list = duplicates.slice(0, 3).map(m => `${m.name}${m.code ? ` (${m.code})` : ""} — ${m.reasons.join(", ").toLowerCase()}`).join("; ");
      return { status: "error", message: `This may already be registered: ${list}. Open the existing record instead, or tick “This is a different student” to save.`, fieldErrors: { confirmDifferent: "Confirm only after checking the matches above." } };
    }
  }

  let studentId = "";
  for (let attempt = 0; attempt < 3 && !studentId; attempt++) {
    try {
      studentId = await prisma.$transaction(async tx => {
        const student = await tx.student.create({ data: { ...d, studentCode: formatStudentCode(await nextStudentCodeNumber(tx)), status: initial, active: isCurrentStatus(initial) } });
        await tx.studentStatusEvent.create({ data: { studentId: student.id, fromStatus: null, toStatus: initial, effectiveDate: d.registeredOn, reason: "Registered", createdById: actor.id, createdByName: actor.name } });
        await writeAudit(tx, { entity: "Student", entityId: student.id, studentId: student.id, action: "CREATE", summary: `Registered ${student.name} (${student.studentCode})`, actor });
        return student.id;
      });
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002" || attempt === 2) return { status: "error", message: "The student could not be saved. Check the roster before trying again." };
    }
  }
  revalidatePath("/students");
  return { status: "success", result: { studentId } };
}

export async function createStudentForSetup(
  _prev: ContextMutationState<{ studentId: string }>,
  formData: FormData,
): Promise<ContextMutationState<{ studentId: string }>> {
  return saveNewStudent(formData);
}

export async function updateStudent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const result = await saveStudentProfile(formData);
  if (result.status === "error") return result;
  await setFlash("Student updated");
  redirect("/students");
}

async function saveStudentProfile(formData: FormData): Promise<ContextMutationState<{ studentId: string }>> {
  requireFeature("students");
  const actor = await requirePermission("student.edit");
  const id = String(formData.get("id") ?? "");
  if (!id) return { status: "error", message: "Missing student id." };
  const before = await prisma.student.findUnique({ where: { id } });
  if (!before) return { status: "error", message: "Student not found." };
  // Older records may have no birth year; do not force it on unrelated edits.
  const parsed = parseStudent(formData, before.birthYear !== null);
  if ("error" in parsed) return parsed.error;
  const d = { ...parsed.data, registeredOn: parsed.data.registeredOn || before.registeredOn };
  const changes = diffFields(before as unknown as Record<string, unknown>, d, STUDENT_FIELD_LABELS);
  if (!changes.length) return { status: "success", result: { studentId: id } };
  const reason = String(formData.get("changeReason") ?? "").trim().slice(0, 500) || null;
  await prisma.$transaction(async tx => {
    await tx.student.update({ where: { id }, data: d });
    await writeAudit(tx, { entity: "Student", entityId: id, studentId: id, action: "UPDATE", summary: `Updated ${changes.map(c => c.label.toLowerCase()).join(", ")}`, changes, reason, actor });
  });
  revalidatePath("/students");
  revalidatePath(`/students/${id}`);
  return { status: "success", result: { studentId: id } };
}

export async function updateStudentInPlace(
  _prev: ContextMutationState<{ studentId: string }>,
  formData: FormData,
): Promise<ContextMutationState<{ studentId: string }>> {
  return saveStudentProfile(formData);
}

/**
 * Lifecycle change with an effective date and reason. Leaving statuses can
 * end current subjects and teaching assignments from a chosen month, which is
 * what removes the student from later rosters, billing and headcounts.
 */
export async function changeStudentStatus(
  _prev: ContextMutationState<{ studentId: string }>,
  formData: FormData,
): Promise<ContextMutationState<{ studentId: string }>> {
  requireFeature("students");
  const actor = await requirePermission("student.lifecycle");
  const id = String(formData.get("id") ?? "");
  const to = String(formData.get("toStatus") ?? "");
  const effectiveDate = String(formData.get("effectiveDate") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  const endSubjects = formData.get("endSubjects") === "yes";
  const stopMonth = String(formData.get("stopMonth") ?? "");
  const fieldErrors: Record<string, string> = {};
  if (!isStudentStatus(to)) fieldErrors.toStatus = "Choose a status.";
  if (!validIsoDate(effectiveDate)) fieldErrors.effectiveDate = "Choose the date this takes effect.";
  if (!isCurrentStatus(to) && !reason) fieldErrors.reason = "Add a short reason so the next person understands the change.";
  if (endSubjects && !validMonth(stopMonth)) fieldErrors.stopMonth = "Choose the first month that should not be billed.";
  if (Object.keys(fieldErrors).length) return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
  try {
    await prisma.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Student" WHERE "id" = ${id} FOR UPDATE`;
      if (!locked.length) throw new Error("Student not found.");
      const student = await tx.student.findUniqueOrThrow({ where: { id } });
      const attended = await tx.attendanceRecord.count({ where: { studentId: id, status: { in: [...ATTENDED_STATUSES] }, session: { status: "HELD" } } }) > 0;
      const problem = studentMoveProblem(student.status, to, attended);
      if (problem) throw new Error(problem);
      let ended = 0;
      if (endSubjects && !isCurrentStatus(to)) {
        const enrollments = await tx.studentEnrollment.findMany({ where: { studentId: id, startMonth: { lt: stopMonth }, OR: [{ endMonth: null }, { endMonth: { gt: stopMonth } }] }, include: { teachingAssignments: true } });
        for (const e of enrollments) {
          for (const a of e.teachingAssignments.filter(a => a.startMonth < stopMonth && (!a.endMonth || a.endMonth > stopMonth))) {
            await assertTeacherEditable(tx, a.teacherId, stopMonth);
            await tx.teachingAssignment.update({ where: { id: a.id }, data: { endMonth: stopMonth } });
          }
          await tx.studentEnrollment.update({ where: { id: e.id }, data: { endMonth: stopMonth } });
          ended++;
        }
      }
      await tx.student.update({ where: { id }, data: { status: to, active: isCurrentStatus(to) } });
      await tx.studentStatusEvent.create({ data: { studentId: id, fromStatus: student.status, toStatus: to, effectiveDate, reason: reason || null, createdById: actor.id, createdByName: actor.name } });
      await writeAudit(tx, { entity: "Student", entityId: id, studentId: id, action: "STATUS",
        summary: `${transitionLabel(student.status, to)} from ${effectiveDate}${ended ? ` · ended ${ended} subject${ended === 1 ? "" : "s"} from ${stopMonth}` : ""}`,
        changes: [{ field: "status", label: "Status", from: statusLabel(student.status), to: statusLabel(to) }], reason: reason || null, actor });
    });
  } catch (error) {
    return { status: "error", message: error instanceof Error && !(error as { code?: string }).code ? error.message : "The status could not be saved. Reload and try again." };
  }
  for (const path of ["/students", `/students/${id}`, "/invoices/monthly", "/reports"]) revalidatePath(path);
  revalidatePath("/teachers", "layout");
  return { status: "success", result: { studentId: id } };
}

/** Legacy one-click toggle kept for older links; records a lifecycle event too. */
export async function deleteStudent(formData: FormData) {
  requireFeature("students");
  const actor = await requirePermission("student.delete");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Student id required.");
  const active = formData.get("active") === "true";
  const to = active ? "ACTIVE" : "INACTIVE";
  await prisma.$transaction(async tx => {
    const student = await tx.student.findUniqueOrThrow({ where: { id } });
    if (student.status === to) return;
    await tx.student.update({ where: { id }, data: { active, status: to } });
    await tx.studentStatusEvent.create({ data: { studentId: id, fromStatus: student.status, toStatus: to, effectiveDate: currentDate(), createdById: actor.id, createdByName: actor.name } });
    await writeAudit(tx, { entity: "Student", entityId: id, studentId: id, action: "STATUS", summary: transitionLabel(student.status, to), changes: [{ field: "status", label: "Status", from: statusLabel(student.status), to: statusLabel(to) }], actor });
  });
  await setFlash(active ? "Student reactivated" : "Student marked inactive", "info");
  revalidatePath("/students");
  revalidatePath(`/students/${id}`);
  revalidatePath("/invoices/monthly");
  redirect(`/students/${id}`);
}

/** Most extra numbers one student may have; keeps the list readable and lookups cheap. */
const MAX_CONTACTS = 5;

/**
 * Extra contact numbers (second parent, guardian). The family stays grouped by
 * the main parent mobile; an extra number lets that person be found at the
 * Counter and open the parents page for this child.
 */
export async function addStudentContact(formData: FormData) {
  requireFeature("students");
  const actor = await requirePermission("student.edit");
  const studentId = String(formData.get("studentId") ?? "");
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40);
  const name = String(formData.get("name") ?? "").trim().slice(0, 160);
  const relation = String(formData.get("relation") ?? "").trim().slice(0, 60);
  const key = phoneKey(phone);
  const back = `/students/${encodeURIComponent(studentId)}?tab=family#sections`;
  const student = studentId ? await prisma.student.findUnique({ where: { id: studentId }, include: { contacts: true } }) : null;
  if (!student) throw new Error("Student not found.");
  const problem = key.length < 9 || key.length > 15 ? "Enter a mobile number with 9–15 digits."
    : key === student.phoneKey ? "That is already this student’s main parent mobile."
    : student.contacts.some(c => c.phoneKey === key) ? "That number is already on this student’s record."
    : student.contacts.length >= MAX_CONTACTS ? `A student can have up to ${MAX_CONTACTS} extra numbers. Remove one first.` : null;
  if (problem) { await setFlash(problem, "error"); redirect(back); }
  try {
    await prisma.$transaction(async tx => {
      await tx.studentContact.create({ data: { studentId, phone, phoneKey: key, name, relation } });
      await writeAudit(tx, { entity: "Student", entityId: studentId, studentId, action: "UPDATE", summary: "Added a contact number",
        changes: [{ field: "contact", label: "Other mobile", from: null, to: [phone, name, relation].filter(Boolean).join(" · ") }], actor });
    });
  } catch (error) {
    if ((error as { code?: string }).code !== "P2002") throw error;
    await setFlash("That number is already on this student’s record.", "error"); redirect(back);
  }
  await setFlash("Contact number added");
  revalidatePath(`/students/${studentId}`);
  redirect(back);
}

export async function removeStudentContact(formData: FormData) {
  requireFeature("students");
  const actor = await requirePermission("student.edit");
  const id = String(formData.get("contactId") ?? "");
  const contact = id ? await prisma.studentContact.findUnique({ where: { id } }) : null;
  if (!contact) redirect("/students");
  await prisma.$transaction(async tx => {
    const { count } = await tx.studentContact.deleteMany({ where: { id: contact.id } });
    if (count) await writeAudit(tx, { entity: "Student", entityId: contact.studentId, studentId: contact.studentId, action: "UPDATE", summary: "Removed a contact number",
      changes: [{ field: "contact", label: "Other mobile", from: [contact.phone, contact.name, contact.relation].filter(Boolean).join(" · "), to: null }], actor });
  });
  await setFlash("Contact number removed", "info");
  revalidatePath(`/students/${contact.studentId}`);
  redirect(`/students/${encodeURIComponent(contact.studentId)}?tab=family#sections`);
}

/** Remarks are visible to staff and, for TEAM remarks, the student's current teachers. */
export async function addStudentRemark(
  _prev: ContextMutationState<{ studentId: string }>,
  formData: FormData,
): Promise<ContextMutationState<{ studentId: string }>> {
  requireFeature("students");
  const user = await requireUser();
  const studentId = String(formData.get("studentId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  const audience = user.role === "TEACHER" ? "TEAM" : formData.get("audience") === "STAFF" ? "STAFF" : "TEAM";
  if (!body) return { status: "error", message: "Write a remark first.", fieldErrors: { body: "Write a remark first." } };
  if (body.length > 2000) return { status: "error", message: "Keep remarks under 2,000 characters.", fieldErrors: { body: "Too long." } };
  if (user.role === "TEACHER") {
    const teacher = await prisma.teacher.findUnique({ where: { userId: user.id } });
    const month = currentMonth();
    const teaches = teacher && await prisma.teachingAssignment.findFirst({ where: { teacherId: teacher.id, enrollment: { studentId }, startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: shiftMonth(month, -3) } }] } });
    const billing = await prisma.studentBillingAccess.findFirst({ where: { userId: user.id, studentId } });
    if (!teaches && !billing) return { status: "error", message: "You can only add remarks for your own students." };
  } else if (!(await hasPermission(user, "student.edit")) && !(await hasPermission(user, "teacher.view"))) {
    return { status: "error", message: "Your role cannot add remarks." };
  }
  await prisma.studentRemark.create({ data: { studentId, body, audience, authorId: user.id, authorName: user.name, authorRole: user.role } });
  revalidatePath(`/students/${studentId}`);
  return { status: "success", result: { studentId } };
}

/** Called by the Remarks tab once it has been shown. Only stores the viewer's own read time. */
export async function markStudentRemarksRead(studentId: string, seenAt: string) {
  const user = await requireUser();
  const at = new Date(seenAt);
  if (!studentId || Number.isNaN(at.getTime())) return;
  if (!(await prisma.student.findUnique({ where: { id: studentId }, select: { id: true } }))) return;
  await markRemarksRead(user.id, studentId, at);
  forgetMenuCounts(user.id);
}
