"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { idleState, type ActionState } from "@/lib/forms";

export type SavedState = ActionState & { saves: number };

/**
 * useActionState that counts successful saves. Forms use the count as their
 * `key`, so after a save they rebuild from the freshly saved values. Without it
 * React resets the form to the values it first loaded with, which shows a ticked
 * permission as unticked (or RM-per-student as a percentage) and a second save
 * would quietly undo the first.
 */
export function useSavedAction(action: (state: ActionState, form: FormData) => Promise<ActionState>) {
  return useActionState<SavedState, FormData>(async (prev, form) => {
    const next = await action(prev, form);
    return { ...next, saves: prev.saves + (next.status === "error" ? 0 : 1) };
  }, { ...idleState, saves: 0 });
}

/**
 * Submit handler that dispatches the action itself. React resets a form after a `<form action={fn}>`
 * action returns, even when it returns an error, which wiped what people had typed. Dispatching from
 * onSubmit keeps their input; the clicked button's name/value is kept too.
 *
 * Always pair it with the same action: `<form action={dispatch} onSubmit={submitKeepingInput(dispatch, pending)}>`.
 * Once the page is interactive, onSubmit wins (React sees the prevented default and runs nothing itself, but
 * useFormStatus still shows pending). Before then, `action` makes the browser POST to the server action, so a
 * fast click never falls back to a GET that would put the typed fields, passwords included, into the URL.
 */
export function submitKeepingInput(dispatch: (data: FormData) => void, busy = false) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(data));
  };
}
