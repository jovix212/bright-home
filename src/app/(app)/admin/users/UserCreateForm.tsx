"use client";

import { useActionState } from "react";
import { createUser } from "@/app/actions/users";
import { idleState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";
import { FEATURES } from "@/config/features";
import Link from "next/link";

const inputCls =
  "w-full px-3 py-1.5 text-sm rounded-lg ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]";

export function UserCreateForm() {
  const [state, formAction] = useActionState(createUser, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};

  return (
    <form action={formAction} className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
      <FormError message={state.status === "error" ? state.message : undefined} />
      {FEATURES.teachers && <p className="text-sm text-muted">Adding a teacher? <Link className="ops-link" href="/teachers?add=1#add-teacher">Set up the teacher and optional sign-in together</Link>.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Name</label>
          <input name="name" required placeholder="Full name" className={inputCls} />
          <FieldError error={errors.name} />
        </div>
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Email</label>
          <input name="email" type="email" required placeholder="staff@brighthome.local" className={inputCls} />
          <FieldError error={errors.email} />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Password</label>
          <input name="password" type="password" required placeholder="10+ characters, letters and numbers" className={inputCls} />
          <FieldError error={errors.password} />
        </div>
        <div>
          <label className="block text-xs text-[var(--muted)] mb-1">Role</label>
          <select name="role" defaultValue="STAFF" className={inputCls}>
            <option value="STAFF">Staff</option>
            {!FEATURES.teachers && <option value="TEACHER">Teacher</option>}
            <option value="OWNER">Super Admin</option>
          </select>
          <FieldError error={errors.role} />
        </div>
      </div>
      <SubmitButton
        pendingLabel="Creating…"
        className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition disabled:opacity-60 disabled:cursor-not-allowed"
      >
        Create user
      </SubmitButton>
    </form>
  );
}
