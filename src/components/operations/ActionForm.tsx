"use client";
import { useSavedAction } from "@/components/form/useSavedAction";
import type { ActionState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
export function ActionForm({ action, children, submit = "Save", className = "space-y-4", disabled = false, submitDisabled = false }: { action: (state: ActionState, form: FormData) => Promise<ActionState>; children: React.ReactNode; submit?: string; className?: string; disabled?: boolean; submitDisabled?: boolean }) {
  const [state, dispatch] = useSavedAction(action);
  return <form key={state.saves} action={dispatch} className={className}>
    {children}
    {state.status === "error" && <p role="alert" className="ops-error">{state.message}</p>}
    {!disabled && <SubmitButton disabled={submitDisabled}>{submit}</SubmitButton>}
  </form>;
}
