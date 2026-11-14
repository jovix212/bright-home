"use client";

import { submitKeepingInput } from "@/components/form/useSavedAction";
import { useActionState } from "react";
import { login } from "@/app/actions/auth";
import { idleState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, idleState);

  return (
    <form
      action={formAction} onSubmit={submitKeepingInput(formAction, pending)}
      className="bg-[var(--surface)] rounded-xl shadow-sm ring-1 ring-[var(--border)] p-6 space-y-4"
    >
      {state.status === "error" && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 ring-1 ring-red-200 rounded-md px-3 py-2">
          {state.message}
        </div>
      )}
      <div>
        <label htmlFor="login-id" className="block text-xs font-medium text-[var(--muted)] mb-1">Email or Teacher ID</label>
        <input
          id="login-id"
          name="email"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoComplete="username"
          className="w-full px-3 py-2 rounded-md bg-[var(--surface)] text-[var(--foreground)] ring-1 ring-[var(--border-strong)] focus:ring-2 focus:ring-brand focus:outline-none text-sm"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1">Password</label>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="w-full px-3 py-2 rounded-md bg-[var(--surface)] text-[var(--foreground)] ring-1 ring-[var(--border-strong)] focus:ring-2 focus:ring-brand focus:outline-none text-sm"
        />
      </div>
      <SubmitButton
        pending={pending}
        pendingLabel="Signing in…"
        className="w-full py-2 rounded-md bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition disabled:opacity-60 disabled:cursor-not-allowed"
      >
        Sign in
      </SubmitButton>
    </form>
  );
}
