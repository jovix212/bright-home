"use client";

import { SCHOOL_LEVELS } from "@/lib/school-level";
import { submitKeepingInput } from "@/components/form/useSavedAction";
import { useActionState, useState } from "react";
import { submitRegistration, type RegistrationFormState } from "@/app/actions/registration";

const FIELDS = ["name", "chineseName", "birthYear", "gender", "schoolLevel", "school", "parentName", "parentPhone", "parentEmail", "address", "secondName", "secondRelation", "secondPhone", "subjects", "notes"] as const;
type Values = Record<typeof FIELDS[number], string>;
const EMPTY = Object.fromEntries(FIELDS.map(f => [f, ""])) as Values;

export function RegisterForm() {
  const [state, action, pending] = useActionState<RegistrationFormState, FormData>(submitRegistration, { status: "idle" });
  // Kept in state so a rejected try doesn't wipe what the parent typed.
  const [values, setValues] = useState<Values>(EMPTY);
  const [consent, setConsent] = useState(false);
  const [doneFor, setDoneFor] = useState<RegistrationFormState | null>(null);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};
  const bind = (name: typeof FIELDS[number]) => ({ name, value: values[name], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setValues(v => ({ ...v, [name]: e.target.value })),
    "aria-invalid": errors[name] ? true : undefined });
  const error = (name: string) => errors[name] ? <span role="alert" className="reg-field-error">{errors[name]}</span> : null;

  if (state.status === "sent" && doneFor !== state) return <div className="space-y-4" role="status">
    <p className="text-base font-semibold">Thank you. We have received {values.name.trim() || "your child"}&apos;s registration.</p>
    <p className="parent-lookup-intro">The centre will check the details and contact you on {values.parentPhone.trim() || "your mobile number"}. You do not need to send it again.</p>
    <button type="button" className="ops-button-secondary w-full" onClick={() => { setDoneFor(state); setValues(v => ({ ...EMPTY, parentName: v.parentName, parentPhone: v.parentPhone, parentEmail: v.parentEmail, address: v.address, secondName: v.secondName, secondRelation: v.secondRelation, secondPhone: v.secondPhone })); }}>Register another child</button>
  </div>;

  return <form action={action} onSubmit={submitKeepingInput(action, pending)} className="parent-lookup-form" noValidate={false}>
    <fieldset className="reg-group"><legend>Student</legend>
      <label className="ops-label">Full name<input className="ops-field" {...bind("name")} required maxLength={160} autoComplete="off" />{error("name")}</label>
      <label className="ops-label">Chinese name (optional)<input className="ops-field" {...bind("chineseName")} maxLength={60} autoComplete="off" />{error("chineseName")}</label>
      <div className="reg-pair">
        <label className="ops-label">Year of birth<input className="ops-field" {...bind("birthYear")} required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="e.g. 2014" autoComplete="off" />{error("birthYear")}</label>
        <label className="ops-label">Gender (optional)<select className="ops-field" {...bind("gender")}><option value="">Prefer not to say</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select>{error("gender")}</label>
      </div>
      <div className="reg-pair">
        <label className="ops-label">Standard / form<select className="ops-field" {...bind("schoolLevel")}><option value="">Choose</option>{SCHOOL_LEVELS.map(l => <option key={l}>{l}</option>)}</select></label>
        <label className="ops-label">School (optional)<input className="ops-field" {...bind("school")} maxLength={160} autoComplete="off" /></label>
      </div>
      <label className="ops-label">Subjects you are interested in (optional)<input className="ops-field" {...bind("subjects")} maxLength={300} placeholder="e.g. Maths, Science" autoComplete="off" /></label>
    </fieldset>
    <fieldset className="reg-group"><legend>Parent or guardian</legend>
      <label className="ops-label">Your name<input className="ops-field" {...bind("parentName")} required maxLength={160} autoComplete="name" />{error("parentName")}</label>
      <label className="ops-label">Mobile number<input className="ops-field" {...bind("parentPhone")} required type="tel" inputMode="tel" autoComplete="tel" maxLength={40} placeholder="e.g. 012-345 6789" />{error("parentPhone")}
        <span className="ops-note">The centre uses this number to contact you, and you use it to view invoices and receipts.</span></label>
      <label className="ops-label">Email (optional)<input className="ops-field" {...bind("parentEmail")} type="email" autoComplete="email" maxLength={200} />{error("parentEmail")}</label>
      <label className="ops-label">Home address (optional)<input className="ops-field" {...bind("address")} maxLength={300} autoComplete="street-address" /></label>
    </fieldset>
    <fieldset className="reg-group"><legend>Second contact (optional)</legend>
      <div className="reg-pair">
        <label className="ops-label">Name<input className="ops-field" {...bind("secondName")} maxLength={160} autoComplete="off" /></label>
        <label className="ops-label">Relation<input className="ops-field" {...bind("secondRelation")} maxLength={60} placeholder="e.g. Father" autoComplete="off" /></label>
      </div>
      <label className="ops-label">Mobile number<input className="ops-field" {...bind("secondPhone")} type="tel" inputMode="tel" maxLength={40} autoComplete="off" />{error("secondPhone")}</label>
    </fieldset>
    <label className="ops-label">Anything the centre should know (optional)<textarea className="ops-field" {...bind("notes")} rows={3} maxLength={1000} /></label>
    <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="marketingConsent" value="yes" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1" /><span>The centre may send me news about classes and promotions.</span></label>
    {/* Hidden from people; automated form fillers complete it and are ignored. */}
    <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", height: 0, overflow: "hidden" }}><label>Website<input name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label></div>
    {state.status === "error" && <p role="alert" className="ops-error">{state.message}</p>}
    <button className="ops-button-primary w-full" disabled={pending}>{pending ? "Sending…" : "Send registration"}</button>
  </form>;
}
