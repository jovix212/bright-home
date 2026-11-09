"use client";

import { submitKeepingInput } from "@/components/form/useSavedAction";
import { useActionState, useState } from "react";
import { startParentLookup, type ParentLookupState } from "@/app/actions/parent-lookup";

export function ParentLookupForm() {
  const [state, action, pending] = useActionState<ParentLookupState, FormData>(startParentLookup, {});
  // Kept in state so a failed try doesn't wipe what the parent typed.
  const [phone, setPhone] = useState(""), [studentId, setStudentId] = useState("");
  return <form action={action} onSubmit={submitKeepingInput(action, pending)} className="parent-lookup-form">
    <label className="ops-label">Mobile number
      <input className="ops-field" name="phone" value={phone} onChange={e => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="e.g. 012-345 6789" maxLength={40} required />
    </label>
    <label className="ops-label">Student ID
      <input className="ops-field" name="studentId" value={studentId} onChange={e => setStudentId(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="e.g. S0011" maxLength={40} required />
      <span className="ops-note">Any one of your children&apos;s IDs. It is printed on every invoice and receipt.</span>
    </label>
    {state.error && <p role="alert" className="ops-error">{state.error}</p>}
    <button className="ops-button-primary w-full" disabled={pending}>{pending ? "Checking…" : "View invoices and receipts"}</button>
  </form>;
}
