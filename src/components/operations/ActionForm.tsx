"use client";
import { submitKeepingInput, useSavedAction } from "@/components/form/useSavedAction";
import type { ActionState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
export function ActionForm({ action, children, submit = "Save", className = "space-y-4", disabled = false, submitDisabled = false }: { action: (state: ActionState, form: FormData) => Promise<ActionState>; children: React.ReactNode; submit?: string; className?: string; disabled?: boolean; submitDisabled?: boolean }) {
  const [state, dispatch, pending] = useSavedAction(action);
  return <form key={state.saves} action={dispatch} onSubmit={submitKeepingInput(dispatch, pending)} className={className}>
    {children}
    {state.status === "error" && <p role="alert" className="ops-error">{state.message}</p>}
    {!disabled && <SubmitButton disabled={submitDisabled} pending={pending}>{submit}</SubmitButton>}
  </form>;
}
