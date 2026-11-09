"use client";

import { startTransition, useState, type ReactNode } from "react";
import { useSavedAction } from "@/components/form/useSavedAction";
import { FormError } from "@/components/form/FormError";
import type { ActionState } from "@/lib/forms";
import { logoProblem } from "@/lib/logo";

/**
 * Saves without React's automatic form reset, so a refused logo or value keeps everything else typed in.
 * After a save the form is rebuilt from the saved values (key = save count).
 */
export function OrgSettingsForm({ action, children }: { action: (state: ActionState, form: FormData) => Promise<ActionState>; children: ReactNode }) {
  const [state, formAction, pending] = useSavedAction(action);
  const [fileError, setFileError] = useState<string | null>(null);
  const message = fileError ?? (state.status === "error" ? state.message : undefined);
  return <form key={state.saves} action={formAction} className="space-y-5"
    onChange={e => { const input = e.target; if (input instanceof HTMLInputElement && input.name === "logo") { const file = input.files?.[0]; setFileError(file ? logoProblem(file) : null); } }}
    onSubmit={e => { e.preventDefault(); if (fileError) return; const form = new FormData(e.currentTarget); startTransition(() => formAction(form)); }}>
    <FormError message={message} />
    {children}
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={pending} className="px-5 py-2.5 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition disabled:opacity-60">{pending ? "Saving…" : "Save all settings"}</button>
      {message && <span className="text-sm text-[var(--danger)]">{message}</span>}
    </div>
  </form>;
}
