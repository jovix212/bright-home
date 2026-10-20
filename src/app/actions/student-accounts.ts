"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { type ActionState, actionError } from "@/lib/forms";
import { recordPayment, applyCredit } from "@/lib/student-accounts";
import { setFlash } from "@/lib/flash";
const allocations = z.array(z.object({ invoiceId: z.string().min(1), amount: z.number().finite().nonnegative() })).max(500);
function refresh() { for (const path of ["/students", "/invoices", "/payments", "/teachers", "/reports"]) revalidatePath(path, "layout"); revalidatePath("/"); }
async function actor() { requireFeature("studentAccounts"); const user = await requirePermission("account.manage"); if (user.role === "TEACHER") throw new Error("Finance permission required."); return user; }
export async function receiveStudentPayment(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await actor();
  try {
    const data = z.object({ requestKey: z.string().min(1), studentId: z.string().min(1), amount: z.coerce.number(), receivedAt: z.string(), method: z.string().trim().max(100), reference: z.string().trim().max(250), holder: z.enum(["CENTRE", "TEACHER"]), teacherId: z.string(), allocations }).parse({ ...Object.fromEntries(form), allocations: JSON.parse(String(form.get("allocations") || "[]")) });
    await recordPayment({ ...data, teacherId: data.teacherId || null, actorId: user.id });
  } catch (error) { return actionError(error instanceof Error ? error.message : "Unable to record the payment."); }
  refresh(); await setFlash("Payment recorded; remaining credit carries forward"); return { status: "idle" };
}
export async function allocateStudentCredit(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await actor();
  try {
    const data = z.object({ paymentId: z.string().min(1), requestKey: z.string().min(1).max(120), allocations }).parse({ ...Object.fromEntries(form), allocations: JSON.parse(String(form.get("allocations") || "[]")) });
    if (!data.allocations.some(a => a.amount > 0)) throw new Error("Enter an amount to apply to an issued invoice.");
    await applyCredit(data.paymentId, data.allocations, user.id, data.requestKey);
  } catch (error) { return actionError(error instanceof Error ? error.message : "Unable to apply credit."); }
  refresh(); await setFlash("Existing credit applied; no new payment recorded"); return { status: "idle" };
}
