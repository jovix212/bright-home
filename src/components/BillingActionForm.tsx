"use client";
import { useActionState, type ReactNode } from "react";
import { idleState, type ActionState } from "@/lib/forms";
import { FormError } from "@/components/form/FormError";
import { SubmitButton } from "@/components/form/SubmitButton";

export function BillingActionForm({ action, children, label }: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>; children: ReactNode; label: string;
}) {
  const [state, formAction] = useActionState(action, idleState);
  return <form action={formAction} className="space-y-3">
    <FormError message={state.status === "error" ? state.message + (state.fieldErrors ? " " + Object.values(state.fieldErrors).join(" ") : "") : undefined} />
    {children}
    <SubmitButton pendingLabel="Saving…" className="px-4 py-2 rounded-lg bg-[var(--brand)] text-white disabled:opacity-50">{label}</SubmitButton>
  </form>;
}
