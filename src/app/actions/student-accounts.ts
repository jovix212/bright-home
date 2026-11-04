"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { type ActionState, actionError } from "@/lib/forms";
import { recordPayment, applyCredit } from "@/lib/student-accounts";
import { setFlash } from "@/lib/flash";
import type { ContextMutationState } from "@/lib/context-forms";
import { prisma } from "@/lib/db";
export type StudentPaymentResult = { studentId: string; paymentId: string } | { studentId: string; applied: true };
const allocations = z.array(z.object({ invoiceId: z.string().min(1), amount: z.number().finite().nonnegative() })).max(500);
function refresh() { for (const path of ["/students", "/invoices", "/payments", "/teachers", "/reports"]) revalidatePath(path, "layout"); revalidatePath("/"); }
async function actor() { requireFeature("studentAccounts"); const user = await requirePermission("account.manage"); if (user.role === "TEACHER") throw new Error("Finance permission required."); return user; }
export async function receiveStudentPayment(_state: ActionState, form: FormData): Promise<ActionState> {
  const result = await receivePayment(form);
  if (result.status === "error") return result;
  await setFlash("Payment recorded; remaining credit carries forward"); return { status: "idle" };
}
async function receivePayment(form: FormData): Promise<ContextMutationState<StudentPaymentResult>> {
  const user = await actor();
  let payment: { id: string; studentId: string };
  try {
    const data = z.object({ requestKey: z.string().min(1), studentId: z.string().min(1), amount: z.coerce.number(), receivedAt: z.string(), method: z.string().trim().max(100), reference: z.string().trim().max(250), holder: z.enum(["CENTRE", "TEACHER"]), teacherId: z.string(), allocations }).parse({ ...Object.fromEntries(form), allocations: JSON.parse(String(form.get("allocations") || "[]")) });
    payment = await recordPayment({ ...data, teacherId: data.teacherId || null, actorId: user.id });
  } catch (error) { return actionError(error instanceof Error ? error.message : "Unable to record the payment."); }
  refresh(); return { status: "success", result: { studentId: payment.studentId, paymentId: payment.id } };
}
export async function allocateStudentCredit(_state: ActionState, form: FormData): Promise<ActionState> {
  const result = await allocateCredit(form);
  if (result.status === "error") return result;
  await setFlash("Existing credit applied; no new payment recorded"); return { status: "idle" };
}
async function allocateCredit(form: FormData, contextual = false): Promise<ContextMutationState<StudentPaymentResult>> {
  const user = await actor();
  let studentId: string;
  try {
    const data = z.object({ paymentId: z.string().min(1), requestKey: z.string().min(1).max(120), allocations }).parse({ ...Object.fromEntries(form), allocations: JSON.parse(String(form.get("allocations") || "[]")) });
    if (contextual) {
      const payment = await prisma.studentPayment.findUnique({ where: { id: data.paymentId }, select: { studentId: true } });
      if (!payment || payment.studentId !== String(form.get("studentId") ?? "")) throw new Error("Choose credit belonging to this student.");
    }
    if (!data.allocations.some(a => a.amount > 0)) throw new Error("Enter an amount to apply to an issued invoice.");
    studentId = await applyCredit(data.paymentId, data.allocations, user.id, data.requestKey);
  } catch (error) { return actionError(error instanceof Error ? error.message : "Unable to apply credit."); }
  refresh(); return { status: "success", result: { studentId, applied: true } };
}
export async function receiveStudentPaymentInPlace(_state: ContextMutationState<StudentPaymentResult>, form: FormData): Promise<ContextMutationState<StudentPaymentResult>> { return receivePayment(form); }
export async function allocateStudentCreditInPlace(_state: ContextMutationState<StudentPaymentResult>, form: FormData): Promise<ContextMutationState<StudentPaymentResult>> { return allocateCredit(form, true); }
