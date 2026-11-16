"use server";
import { z } from "zod";
import { passwordProblem, PASSWORD_HINT } from "@/lib/password-policy";
import { revalidatePath } from "next/cache";
import { hashPassword, hasPermission, requirePermission, requireUser } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { type ActionState, actionError } from "@/lib/forms";
import { validMonth, eligibleMonth, monthsOverlap } from "@/lib/tuition-calculation";
import { calculateTeacher, currentDate, currentMonth, money, settlementAmounts } from "@/lib/teacher-calculation";
import { teacherInclude, teacherMonth, serializable, assertTeacherEditable, heldByTeacher, retainedAvailableOn, assertFinanceAccess, endTeacherTeachingAssignment } from "@/lib/teacher-service";
import { isValidDateInput } from "@/lib/date-range";
import { setFlash } from "@/lib/flash";
import { redirect } from "next/navigation";
import { addTeacherTeachingSubjects, saveTeacherIdentity, saveTeacherSignIn } from "@/lib/teacher-identity";
import { signInName } from "@/lib/teacher-code";
import type { ContextMutationState } from "@/lib/context-forms";
import { saveTeacherCommission } from "@/lib/teacher-commission";
import { saveDatedTeacherPayArrangement } from "@/lib/teacher-pay-arrangement";
import { writeAudit, auditAfterCommit, auditMoney } from "@/lib/audit-log";
import { prisma } from "@/lib/db";
import { postStatement, postAdjustment, postSettlement, postHandover } from "@/lib/accounting";

async function teacherName(id: string) { return (await prisma.teacher?.findUnique?.({ where: { id }, select: { name: true } }))?.name ?? "teacher"; }

const month = z.string().refine(validMonth, "Choose a valid month.");
const amount = z.coerce.number().finite().min(0).max(100_000_000).refine(n => { try { money(n); return true; } catch { return false; } }, "Use at most two decimal places.");
const id = z.string().min(1);
const assignmentEndInput = z.object({ id, endMonth: month });
const payArrangementInput = z.object({ teacherId: id, effectiveMonth: month, mode: z.enum(["COMMISSION", "SALARY"], { error: "Choose salary or subject commission." }), salary: amount });
const commissionInput = z.object({ teacherId: id, effectiveMonth: month, rates: z.array(z.object({ feePlanId: id, mode: z.enum(["PERCENT", "FIXED"]), value: amount })).min(1, "Edit at least one commission rule.").max(500) });
function parseCommission(form: FormData) {
  const data = commissionInput.parse({ ...Object.fromEntries(form), rates: JSON.parse(String(form.get("rates") || "[]")) });
  if (new Set(data.rates.map(r => r.feePlanId)).size !== data.rates.length) throw new Error("A subject/form appears more than once.");
  return data;
}
async function manager(key = "teacher.manage") { requireFeature("teachers"); const user = await requirePermission(key); if (user.role === "TEACHER") throw new Error("Finance management permission required."); return user; }
function failure(error: unknown): ActionState {
  if (error instanceof z.ZodError) return actionError(error.issues[0]?.message ?? "Check the form.");
  return actionError((error as { code?: string }).code === "P2002" ? "That entry already exists. Reload to see the saved record." : error instanceof Error ? error.message : "Unable to save. Try again.");
}
function refresh() { revalidatePath("/teachers", "layout"); revalidatePath("/reports"); revalidatePath("/students", "layout"); }

export async function addTeacherSubjectsInPlace(_state: ContextMutationState<{ teacherId: string; subjectIds: string[] }>, form: FormData): Promise<ContextMutationState<{ teacherId: string; subjectIds: string[] }>> {
  const user = await requireUser();
  try {
    requireFeature("teachers");
    if (user.role === "TEACHER" || !(await hasPermission(user, "teacher.manage"))) throw new Error("Teacher profile permission is required to update teaching subjects.");
    const input = z.object({ teacherId: id, month, subjectIds: z.array(id).min(1, "Choose at least one teaching subject.").max(100) }).parse({ ...Object.fromEntries(form), subjectIds: form.getAll("subjectId").map(String) });
    const result = await serializable(tx => addTeacherTeachingSubjects(tx, user.id, input));
    refresh();
    return { status: "success", result };
  } catch (error) {
    const state = failure(error);
    return { status: "error", message: state.status === "error" ? state.message : "Unable to update teaching subjects." };
  }
}

// Teachers sign in with their Teacher ID, so the email is optional.
const optionalEmail = z.string().trim().toLowerCase().max(200).refine(v => !v || z.email().safeParse(v).success, "Enter a valid email or leave it blank.");

export async function saveTeacher(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager();
  let teacherId: string, viewMonth: string;
  try {
    if (form.has("userId")) throw new Error("This form has changed. Reload the teacher page before saving.");
    const data = z.object({ id: z.string(), name: z.string().trim().min(1).max(120), existingAccountId: z.string().optional(), reportMonth: month.optional(), startMonth: month,
      endMonth: z.string().refine(v => !v || validMonth(v)), notes: z.string().trim().max(1000), phone: z.string().trim().max(40).refine(v => !v || /^\+?[\d\s()-]{9,}$/.test(v) && v.replace(/\D/g, "").length >= 9 && v.replace(/\D/g, "").length <= 13, "Enter a valid mobile number or leave it blank.").optional(), subjectIds: z.array(id).max(100).optional(), mode: z.enum(["COMMISSION", "SALARY"]).optional(), salary: amount.optional() }).parse({ ...Object.fromEntries(form), ...(form.has("subjectsPresent") ? { subjectIds: form.getAll("subjectId").map(String) } : {}) });
    if (data.endMonth && data.endMonth <= data.startMonth) throw new Error("End month must follow the first month. End month is not included.");
    viewMonth = data.id ? data.reportMonth ?? currentMonth() : data.startMonth;
    let login: { email?: string; password: string } | undefined;
    if (form.get("enableLogin") === "yes") {
      await requirePermission("user.manage");
      const credentials = z.object({ email: optionalEmail, password: z.string().refine(v => !passwordProblem(v), PASSWORD_HINT).max(200) }).parse({ email: String(form.get("email") ?? ""), password: String(form.get("password") ?? "") });
      login = { email: credentials.email || undefined, password: await hashPassword(credentials.password) };
    }
    // The mobile number opens the attendance-only page, so a change to it is named in the change history.
    const before = data.id && data.phone !== undefined ? await prisma.teacher.findUnique({ where: { id: data.id }, select: { phone: true } }) : null;
    teacherId = await serializable(tx => saveTeacherIdentity(tx, user.id, { ...data, login }));
    const was = (before?.phone ?? "").replace(/\D/g, ""), now = (data.phone ?? "").replace(/\D/g, "");
    const mobile = data.phone === undefined || was === now ? "" : !was ? "; mobile number added" : !now ? "; mobile number removed" : "; mobile number changed";
    await auditAfterCommit(prisma, { entity: "Teacher", entityId: teacherId, action: data.id ? "UPDATE" : "CREATE", actor: user,
      summary: `${data.id ? "Updated" : "Added"} teacher ${data.name} (teaching ${data.startMonth}${data.endMonth ? ` to ${data.endMonth}` : " onwards"})${login ? " with sign-in" : ""}${mobile}`,
      ...(mobile && data.id ? { changes: [{ field: "phone", label: "Mobile number", from: before?.phone || null, to: data.phone?.trim() || null }] } : {}) });
  } catch (error) { return failure(error); }
  refresh(); revalidatePath("/admin/users"); revalidatePath("/", "layout"); await setFlash("Teacher saved");
  redirect(`/teachers/${teacherId}?month=${viewMonth}&tab=details`);
}

export async function saveTeacherLogin(_state: ActionState, form: FormData): Promise<ActionState> {
  requireFeature("teachers"); const user = await requirePermission("user.manage");
  try {
    const data = z.object({ teacherId: id, email: optionalEmail.default(""), active: z.enum(["true", "false"]).transform(v => v === "true"),
      password: z.string().max(200).refine(v => !v || !passwordProblem(v), PASSWORD_HINT) }).parse(Object.fromEntries(form));
    const password = data.password ? await hashPassword(data.password) : undefined;
    const email = await serializable(tx => saveTeacherSignIn(tx, user.id, { ...data, password }));
    await auditAfterCommit(prisma, { entity: "Teacher", entityId: data.teacherId, action: "ACCESS", actor: user, summary: `Updated sign-in for ${await teacherName(data.teacherId)}: ${signInName(email)}, ${data.active ? "active" : "blocked"}${password ? ", password reset" : ""}` });
  } catch (error) { return failure(error); }
  refresh(); revalidatePath("/admin/users"); revalidatePath("/", "layout"); await setFlash("Sign-in access saved"); return { status: "idle" };
}
export async function savePayArrangement(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.rules.manage");
  try {
    const data = payArrangementInput.parse(Object.fromEntries(form));
    await serializable(tx => saveDatedTeacherPayArrangement(tx, user.id, data));
    await auditPay(user, data).catch(error => console.error("Change history could not be recorded", error));
  } catch (error) { return failure(error); }
  refresh(); await setFlash("Dated pay arrangement saved"); return { status: "idle" };
}
export async function savePayArrangementInPlace(_state: ContextMutationState<{ teacherId: string; effectiveMonth: string }>, form: FormData): Promise<ContextMutationState<{ teacherId: string; effectiveMonth: string }>> {
  const user = await requireUser();
  try {
    requireFeature("teachers");
    if (user.role === "TEACHER" || !(await hasPermission(user, "teacher.rules.manage"))) throw new Error("Teacher pay-rule permission is required to update pay arrangements.");
    const data = payArrangementInput.parse(Object.fromEntries(form));
    const result = await serializable(tx => saveDatedTeacherPayArrangement(tx, user.id, data));
    await auditPay(user, data).catch(error => console.error("Change history could not be recorded", error));
    refresh();
    return { status: "success", result };
  } catch (error) {
    const state = failure(error);
    return { status: "error", message: state.status === "error" ? state.message : "Unable to save pay arrangement." };
  }
}
export async function saveTeacherRates(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.rules.manage");
  try {
    const data = parseCommission(form);
    await serializable(tx => saveTeacherCommission(tx, user.id, data));
    await auditRates(user, data).catch(error => console.error("Change history could not be recorded", error));
  } catch (error) { return failure(error); }
  refresh(); await setFlash("Subject commission rules saved"); return { status: "idle" };
}
export async function saveTeacherRatesInPlace(_state: ContextMutationState<{ teacherId: string; effectiveMonth: string }>, form: FormData): Promise<ContextMutationState<{ teacherId: string; effectiveMonth: string }>> {
  const user = await requireUser();
  try {
    requireFeature("teachers");
    if (user.role === "TEACHER" || !(await hasPermission(user, "teacher.rules.manage"))) throw new Error("Teacher pay-rule permission is required to update commission rules.");
    const data = parseCommission(form);
    const result = await serializable(tx => saveTeacherCommission(tx, user.id, data));
    await auditRates(user, data).catch(error => console.error("Change history could not be recorded", error));
    refresh();
    return { status: "success", result };
  } catch (error) {
    const state = failure(error);
    return { status: "error", message: state.status === "error" ? state.message : "Unable to save commission rules." };
  }
}
export async function assignTeacher(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.assign");
  try {
    const data = z.object({ teacherId: id, month, enrollmentIds: z.array(id).min(1).max(5000) }).parse({ ...Object.fromEntries(form), enrollmentIds: [...new Set(form.getAll("enrollmentId").map(String))] });
    await serializable(async tx => {
      await assertFinanceAccess(tx, user.id, "teacher.assign");
      const teacher = await tx.teacher.findUniqueOrThrow({ where: { id: data.teacherId }, include: { subjectTags: true } });
      if (!eligibleMonth(teacher.startMonth, teacher.endMonth, data.month)) throw new Error("The teacher is outside their employment period for this month.");
      await assertTeacherEditable(tx, teacher.id, data.month);
      const enrollments = await tx.studentEnrollment.findMany({ where: { id: { in: data.enrollmentIds } }, include: { teachingAssignments: true } });
      if (enrollments.length !== data.enrollmentIds.length) throw new Error("An enrolment no longer exists. Reload the list.");
      for (const e of enrollments) {
        if (!teacher.subjectTags.some(tag => tag.subjectId === e.subjectId)) throw new Error("This teacher is not tagged for one of the selected subjects. Update Teaching subjects in their details first.");
        if (!eligibleMonth(e.startMonth, e.endMonth, data.month)) throw new Error("An enrolment is outside the selected month. Reload the list.");
        const current = e.teachingAssignments.filter(a => eligibleMonth(a.startMonth, a.endMonth, data.month));
        if (current.length === 1 && current[0].teacherId === teacher.id) continue;
        if (current.length > 1) throw new Error("Overlapping assignments need review before transferring this student.");
        if (current[0]) {
          await assertTeacherEditable(tx, current[0].teacherId, data.month);
          if (current[0].startMonth === data.month) {
            const endMonth = [current[0].endMonth, e.endMonth, teacher.endMonth].filter((v): v is string => Boolean(v)).sort()[0] ?? null;
            await tx.teachingAssignment.update({ where: { id: current[0].id }, data: { teacherId: teacher.id, endMonth } });
            continue;
          }
          await tx.teachingAssignment.update({ where: { id: current[0].id }, data: { endMonth: data.month } });
        }
        const endMonth = [e.endMonth, teacher.endMonth].filter((v): v is string => Boolean(v)).sort()[0] ?? null;
        if (e.teachingAssignments.some(a => a.id !== current[0]?.id && monthsOverlap(data.month, endMonth, a.startMonth, a.endMonth))) throw new Error("A future assignment overlaps. End the proposed assignment before that change.");
        await tx.teachingAssignment.create({ data: { teacherId: teacher.id, enrollmentId: e.id, startMonth: data.month, endMonth } });
      }
      for (const e of enrollments) await writeAudit(tx, { entity: "TeachingAssignment", entityId: e.id, studentId: e.studentId, action: "ASSIGN", actor: user, summary: `Assigned to ${teacher.name} from ${data.month}` });
    });
  } catch (error) { return failure(error); }
  refresh(); await setFlash("Teaching assignments saved"); return { status: "idle" };
}
export async function endTeachingAssignment(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.assign");
  try {
    const data = assignmentEndInput.parse(Object.fromEntries(form));
    await serializable(tx => endTeacherTeachingAssignment(tx, user.id, data));
    await auditAssignmentEnd(user, data).catch(error => console.error("Change history could not be recorded", error));
  } catch (error) { return failure(error); }
  refresh(); return { status: "idle" };
}
export async function endTeachingAssignmentInPlace(_state: ContextMutationState<{ assignmentId: string; endMonth: string }>, form: FormData): Promise<ContextMutationState<{ assignmentId: string; endMonth: string }>> {
  const user = await requireUser();
  try {
    requireFeature("teachers");
    if (user.role === "TEACHER" || !(await hasPermission(user, "teacher.assign"))) throw new Error("Teaching assignment permission is required to change an end month.");
    const data = assignmentEndInput.parse(Object.fromEntries(form));
    const result = await serializable(tx => endTeacherTeachingAssignment(tx, user.id, data));
    await auditAssignmentEnd(user, data).catch(error => console.error("Change history could not be recorded", error));
    refresh();
    return { status: "success", result };
  } catch (error) {
    const state = failure(error);
    return { status: "error", message: state.status === "error" ? state.message : "Unable to save the end month." };
  }
}
/** One approval, used by both the single statement and the "approve selected" list. */
async function approveOne(user: { id: string; name: string; role: string }, teacherId: string, statementMonth: string, fingerprint: string) {
  await serializable(async tx => {
    await assertFinanceAccess(tx, user.id, "teacher.statement.manage");
    const teacher = await tx.teacher.findUniqueOrThrow({ where: { id: teacherId }, include: teacherInclude });
    const preview = teacherMonth(teacher, statementMonth);
    if (preview.approved) return;
    if (preview.mode === "INACTIVE") throw new Error("This teacher is inactive for the selected month.");
    if (preview.issues.length) throw new Error(preview.issues.join(" "));
    if (preview.fingerprint !== fingerprint) throw new Error("Teaching assignments, enrolments or pay rules changed. Review the refreshed statement before approving.");
    const snapshot = calculateTeacher(teacher, statementMonth);
    const statement = await tx.teacherStatement.create({ data: { teacherId: teacher.id, month: statementMonth, gross: snapshot.gross, snapshot, approvedById: user.id } });
    await postStatement(tx, statement.id);
    await writeAudit(tx, { entity: "TeacherStatement", entityId: statement.id, action: "APPROVE", actor: user, summary: `Approved ${teacher.name}'s ${statementMonth} statement: ${auditMoney(snapshot.gross)}` });
  });
}
export async function approveTeacherStatement(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.statement.manage");
  try {
    const data = z.object({ teacherId: id, month, fingerprint: id }).parse(Object.fromEntries(form));
    if (form.get("confirm") !== "yes" || data.month > currentMonth()) throw new Error("Review the statement and choose the current month or an earlier month.");
    await approveOne(user, data.teacherId, data.month, data.fingerprint);
  } catch (error) { return failure(error); }
  refresh(); await setFlash("Statement approved; monthly earnings are now preserved"); return { status: "idle" };
}
/** Approve several reviewed statements; each is checked and saved on its own. */
export async function approveTeacherStatements(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.statement.manage");
  const approved: string[] = [], failed: string[] = [];
  try {
    const statementMonth = month.parse(form.get("month"));
    if (form.get("confirm") !== "yes" || statementMonth > currentMonth()) throw new Error("Confirm you have checked the ticked statements, for the current month or an earlier month.");
    const picks = form.getAll("pick").map(String).map(v => { const [teacherId, fingerprint] = v.split(":"); return { teacherId: id.parse(teacherId), fingerprint: id.parse(fingerprint) }; });
    if (!picks.length) throw new Error("Tick at least one teacher to approve.");
    if (picks.length > 100) throw new Error("Approve at most 100 statements at a time.");
    for (const pick of picks) {
      try { await approveOne(user, pick.teacherId, statementMonth, pick.fingerprint); approved.push(pick.teacherId); }
      catch (error) { failed.push(error instanceof Error ? error.message : "Could not approve."); }
    }
  } catch (error) { return failure(error); }
  refresh();
  if (failed.length) return { status: "error", message: `${approved.length} approved. ${failed.length} not approved: ${[...new Set(failed)].join(" ")}` };
  await setFlash(`${approved.length} ${approved.length === 1 ? "statement" : "statements"} approved; their earnings are now preserved`);
  return { status: "idle" };
}
export async function adjustTeacherStatement(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.statement.manage");
  try {
    const data = z.object({ statementId: id, requestKey: z.string().min(1).max(120), amount: z.coerce.number().finite().refine(n => { try { money(n, true); return n !== 0; } catch { return false; } }), reason: z.string().trim().min(5).max(1000) }).parse(Object.fromEntries(form));
    await serializable(async tx => {
      await assertFinanceAccess(tx, user.id, "teacher.statement.manage");
      const statement = await tx.teacherStatement.findUniqueOrThrow({ where: { id: data.statementId }, include: { adjustments: true, settlement: true } });
      const previous = await tx.teacherStatementAdjustment.findUnique({ where: { id: `adjustment:${data.requestKey}` } });
      if (previous) { if (previous.statementId !== data.statementId || previous.amount !== data.amount || previous.reason !== data.reason) throw new Error("This adjustment submission has already been saved with different details."); return; }
      if (statement.settlement) throw new Error("This statement is settled. Record the correction against a later approved statement with a reference to this month.");
      if (statement.gross + statement.adjustments.reduce((s, a) => s + a.amount, 0) + data.amount < 0) throw new Error("An adjustment cannot make earnings negative.");
      const adjustment = await tx.teacherStatementAdjustment.create({ data: { id: `adjustment:${data.requestKey}`, statementId: data.statementId, amount: data.amount, reason: data.reason, createdById: user.id } });
      await postAdjustment(tx, adjustment.id);
      await writeAudit(tx, { entity: "TeacherStatement", entityId: data.statementId, action: "ADJUST", actor: user, reason: data.reason, summary: `Adjusted ${statement.month} statement by ${auditMoney(data.amount)}` });
    });
  } catch (error) { return failure(error); }
  refresh(); return { status: "idle" };
}
export async function recordTeacherHandover(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.collection.manage");
  try {
    const data = z.object({ teacherId: id, requestKey: id, amount: amount.refine(n => n > 0), date: z.string().refine(isValidDateInput), reference: z.string().trim().min(1).max(250) }).parse(Object.fromEntries(form));
    await serializable(async tx => {
      await assertFinanceAccess(tx, user.id, "teacher.collection.manage");
      if (await tx.teacherFundMovement.findUnique({ where: { requestKey: data.requestKey } })) return;
      if (data.date > currentDate()) throw new Error("A handover cannot be future dated.");
      if (data.amount > await heldByTeacher(tx, data.teacherId)) throw new Error("Handover exceeds verified funds still held by this teacher.");
      if (data.amount > await retainedAvailableOn(tx, data.teacherId, data.date)) throw new Error("These funds were not available on the selected date, or are already accounted for by a later handover or offset. Check the date and amount.");
      const movement = await tx.teacherFundMovement.create({ data: { ...data, date: new Date(`${data.date}T00:00:00+08:00`), kind: "HANDOVER", createdById: user.id } });
      await postHandover(tx, movement.id);
      await writeAudit(tx, { entity: "Teacher", entityId: data.teacherId, action: "HANDOVER", actor: user, reason: data.reference, summary: `Recorded ${auditMoney(data.amount)} handed to the centre on ${data.date}` });
    });
  } catch (error) { return failure(error); }
  refresh(); await setFlash("Handover recorded; student balances are unchanged"); return { status: "idle" };
}
export async function settleTeacherStatement(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await manager("teacher.statement.manage");
  try {
    const data = z.object({ statementId: id, requestKey: id, offset: amount, date: z.string().refine(isValidDateInput), reference: z.string().trim().min(1).max(250) }).parse(Object.fromEntries(form));
    if (form.get("confirm") !== "yes") throw new Error("Confirm that the payout has been completed.");
    await serializable(async tx => {
      await assertFinanceAccess(tx, user.id, "teacher.statement.manage");
      const statement = await tx.teacherStatement.findUniqueOrThrow({ where: { id: data.statementId }, include: { adjustments: true, settlement: true } });
      if (statement.settlement) { if (statement.settlement.requestKey === data.requestKey) return; throw new Error("This statement is already settled."); }
      if (data.date > currentDate()) throw new Error("A settlement cannot be future dated.");
      const gross = money(statement.gross + statement.adjustments.reduce((s, a) => s + a.amount, 0));
      const amounts = settlementAmounts(gross, await heldByTeacher(tx, statement.teacherId), data.offset);
      if (amounts.offsetAmount > await retainedAvailableOn(tx, statement.teacherId, data.date)) throw new Error("The collection offset would use funds unavailable on the selected payout date. Check the date and amount.");
      const movement = amounts.offsetAmount > 0 ? await tx.teacherFundMovement.create({ data: { requestKey: `${data.requestKey}:offset`, teacherId: statement.teacherId, kind: "OFFSET", amount: amounts.offsetAmount, date: new Date(`${data.date}T00:00:00+08:00`), reference: data.reference, createdById: user.id } }) : null;
      const settlement = await tx.teacherSettlement.create({ data: { requestKey: data.requestKey, statementId: statement.id, offsetMovementId: movement?.id, offsetAmount: amounts.offsetAmount, paidAmount: amounts.paidAmount, date: new Date(`${data.date}T00:00:00+08:00`), reference: data.reference, createdById: user.id } });
      await postSettlement(tx, settlement.id);
      await writeAudit(tx, { entity: "TeacherStatement", entityId: statement.id, action: "SETTLE", actor: user, reason: data.reference, summary: `Paid ${statement.month} statement on ${data.date}: ${auditMoney(amounts.paidAmount)} paid${amounts.offsetAmount ? `, ${auditMoney(amounts.offsetAmount)} offset from collections` : ""}` });
    });
  } catch (error) { return failure(error); }
  refresh(); await setFlash("Payout and collection offset recorded"); return { status: "idle" };
}

async function auditPay(user: { id: string; name: string }, data: { teacherId: string; effectiveMonth: string; mode: string; salary?: number }) {
  await auditAfterCommit(prisma, { entity: "Teacher", entityId: data.teacherId, action: "PAY_RULE", actor: user, summary: `Set ${await teacherName(data.teacherId)}'s pay from ${data.effectiveMonth}: ${data.mode === "SALARY" ? `salary ${auditMoney(data.salary ?? 0)}` : "subject commission"}` });
}
async function auditRates(user: { id: string; name: string }, data: { teacherId: string; effectiveMonth: string; rates?: unknown[] }) {
  await auditAfterCommit(prisma, { entity: "Teacher", entityId: data.teacherId, action: "PAY_RULE", actor: user, summary: `Updated ${await teacherName(data.teacherId)}'s subject commission rules from ${data.effectiveMonth}${Array.isArray(data.rates) ? ` (${data.rates.length} rules)` : ""}` });
}
async function auditAssignmentEnd(user: { id: string; name: string }, data: { id: string; endMonth: string }) {
  const a = await prisma.teachingAssignment?.findUnique?.({ where: { id: data.id }, include: { teacher: { select: { name: true } }, enrollment: { select: { studentId: true } } } });
  await auditAfterCommit(prisma, { entity: "TeachingAssignment", entityId: data.id, studentId: a?.enrollment.studentId, action: "END", actor: user, summary: `Ended teaching with ${a?.teacher.name ?? "teacher"} from ${data.endMonth}` });
}
