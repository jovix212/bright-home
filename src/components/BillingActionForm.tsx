"use client";
import type { ReactNode } from "react";
import { useSavedAction } from "@/components/form/useSavedAction";
import type { ActionState } from "@/lib/forms";
import { FormError } from "@/components/form/FormError";
import { SubmitButton } from "@/components/form/SubmitButton";

export function BillingActionForm({ action, children, label }: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>; children: ReactNode; label: string;
}) {
  const [state, formAction] = useSavedAction(action);
  return <form key={state.saves} action={formAction} className="space-y-3">
    <FormError message={state.status === "error" ? state.message + (state.fieldErrors ? " " + Object.values(state.fieldErrors).join(" ") : "") : undefined} />
    {children}
    <div className="flex flex-wrap items-center gap-3"><SubmitButton pendingLabel="Saving…" className="ops-button-primary">{label}</SubmitButton>
      {state.saves > 0 && state.status !== "error" && <span role="status" className="text-sm text-[var(--success)]">✓ Saved</span>}</div>
  </form>;
}
