"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { recordFamilyPayment } from "@/lib/student-accounts";
import type { ContextMutationState } from "@/lib/context-forms";

export type CounterPaymentResult = { total: number; receivedAt: string; method: string; payments: { id: string; studentId: string; amount: number; receiptNumber: number | null; credit: number }[] };

/** Take one family payment at the counter; see recordFamilyPayment for the split rule. */
export async function takeFamilyPayment(_state: ContextMutationState<CounterPaymentResult>, form: FormData): Promise<ContextMutationState<CounterPaymentResult>> {
  requireFeature("studentAccounts");
  const user = await requirePermission("account.manage");
  if (user.role === "TEACHER") return { status: "error", message: "Taking payments needs finance access." };
  try {
    const data = z.object({
      requestKey: z.string().min(1).max(100), familyKey: z.string().min(1).max(100), amount: z.coerce.number().finite(),
      receivedAt: z.string(), method: z.string().trim().min(1).max(100), reference: z.string().trim().max(250).default(""),
      holder: z.enum(["CENTRE", "TEACHER"]), teacherId: z.string().default(""), creditStudentId: z.string().max(100).default(""),
    }).parse(Object.fromEntries(form));
    const payments = await recordFamilyPayment({ ...data, teacherId: data.teacherId || null, creditStudentId: data.creditStudentId || null, actorId: user.id });
    for (const path of ["/counter", "/students", "/invoices", "/payments", "/teachers", "/reports"]) revalidatePath(path, "layout");
    return { status: "success", result: { total: payments.reduce((s, p) => s + p.amount, 0), receivedAt: data.receivedAt, method: data.method, payments } };
  } catch (error) {
    return { status: "error", message: error instanceof z.ZodError ? "Check the amount, date and method." : error instanceof Error ? error.message : "The payment could not be saved." };
  }
}
