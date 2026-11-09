"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { ContextAction, ContextMutationState } from "@/lib/context-forms";

/** A contextual opt-in; does not change legacy action or financial form behavior. */
export function ContextActionForm<T>({ action, children, onSuccess, onPendingChange,
  onDirtyChange, submit = "Save changes", submitDisabled = false, editorLayout = false, review }: {
  action: ContextAction<T>;
  children: (state: ContextMutationState<T>) => ReactNode;
  onSuccess: (result: T) => void;
  onPendingChange?: (pending: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  submit?: string;
  submitDisabled?: boolean;
  editorLayout?: boolean;
  review?: ReactNode;
}) {
  const initial: ContextMutationState<T> = { status: "idle" };
  const [state, dispatch, pending] = useActionState(action, initial);
  const handled = useRef<ContextMutationState<T> | null>(null);
  useEffect(() => { onPendingChange?.(pending); }, [pending, onPendingChange]);
  useEffect(() => {
    if (state.status !== "success" || handled.current === state) return;
    handled.current = state;
    onDirtyChange?.(false);
    onSuccess(state.result);
  }, [state, onSuccess, onDirtyChange]);

  // Dispatch explicitly so React's automatic successful-form reset cannot
  // clear an uncontrolled draft when the server returns validation errors.
  return <form action={dispatch} onSubmit={event => {
    event.preventDefault();
    if (pending || submitDisabled) return;
    const data = new FormData(event.currentTarget);
    onPendingChange?.(true);
    startTransition(() => dispatch(data));
  }} onChange={() => onDirtyChange?.(true)} className={editorLayout ? "flex min-h-0 flex-1 flex-col" : "space-y-4"}>
    <fieldset disabled={pending} className={editorLayout ? "min-h-0 min-w-0 flex-1 overflow-y-auto p-5 space-y-4" : "min-w-0 space-y-4"}>{children(state)}</fieldset>
    <div className={editorLayout ? "shrink-0 border-t border-border bg-surface p-5 space-y-3" : "space-y-3"}>
      {review}
      {state.status === "error" && <p role="alert" className="ops-error">{state.message}</p>}
      <button type="submit" disabled={pending || submitDisabled} className={editorLayout ? "ops-button-primary w-full" : "ops-button-primary"}>{pending ? "Saving…" : submit}</button>
    </div>
  </form>;
}
