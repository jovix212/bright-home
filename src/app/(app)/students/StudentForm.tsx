"use client";

import { SCHOOL_LEVELS } from "@/lib/school-level";
import { submitKeepingInput } from "@/components/form/useSavedAction";
import Link from "next/link";
import { useActionState, useId, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ContextEditor } from "@/components/operations/ContextEditor";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import type { ContextAction } from "@/lib/context-forms";
import { ActionState, idleState } from "@/lib/forms";
import { SubmitButton } from "@/components/form/SubmitButton";
import { FieldError } from "@/components/form/FieldError";
import { FormError } from "@/components/form/FormError";
import { DatePicker } from "@/components/form/DatePicker";
import { MARKETING_LABELS, MARKETING_STATUSES, GENDER_LABELS, STATUS_LABELS } from "@/lib/student-lifecycle";

export interface StudentInitial {
  id?: string;
  studentCode?: string | null;
  name?: string;
  chineseName?: string | null;
  birthYear?: number | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  school?: string | null;
  schoolLevel?: string | null;
  address?: string | null;
  parentName?: string;
  parentPhone?: string;
  parentEmail?: string | null;
  parentTelegram?: string | null;
  registeredOn?: string | null;
  marketingStatus?: string;
  status?: string;
  notes?: string | null;
  active?: boolean;
}

/** Legacy full-page form (used when tuition billing is off). */
export function StudentForm({ action, submitLabel, initial }: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  initial?: StudentInitial;
}) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const errors = state.status === "error" ? state.fieldErrors ?? {} : {};
  return (
    <form action={formAction} onSubmit={submitKeepingInput(formAction, pending)} className="ops-card p-6 space-y-6">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <FormError message={state.status === "error" ? state.message : undefined} />
      <StudentFields initial={initial} errors={errors} isNew={!initial?.id} />
      <div className="flex items-center justify-end gap-2 border-t border-border pt-5">
        <Link href="/students" className="ops-button-secondary">Cancel</Link>
        <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <section className="ops-form-section">
    <div className="ops-form-section-head"><h3>{title}</h3>{hint && <p className="ops-note">{hint}</p>}</div>
    <div className="ops-form-grid">{children}</div>
  </section>;
}

function StudentFields({ initial, errors, isNew, compact = false }: { initial?: StudentInitial; errors: Record<string, string>; isNew: boolean; compact?: boolean }) {
  const notesId = useId();
  // A full date of birth sets the birth year, as the hint promises, so staff never type it twice.
  const fillBirthYear = (dob: string) => {
    const input = document.querySelector<HTMLInputElement>(`[data-student-fields="${notesId}"] input[name="birthYear"]`);
    if (input && /^\d{4}-\d{2}-\d{2}$/.test(dob)) input.value = dob.slice(0, 4);
  };
  const sections = <>
    <Section title="Student" hint="Birth year is required for new students. Add the exact date only if the parent gave it — the year is filled from it.">
      <Field label="Full name" name="name" required defaultValue={initial?.name} error={errors.name} />
      <Field label="Chinese name (optional)" name="chineseName" defaultValue={initial?.chineseName} error={errors.chineseName} />
      <Field label={isNew || initial?.birthYear ? "Birth year" : "Birth year (not recorded yet)"} name="birthYear" inputMode="numeric" placeholder="e.g. 2013" required={isNew || Boolean(initial?.birthYear)} defaultValue={initial?.birthYear ? String(initial.birthYear) : ""} error={errors.birthYear} />
      <div className="min-w-0">
        <span className="ops-field-label">Date of birth (optional)</span>
        <DatePicker label="Date of birth" name="dateOfBirth" defaultValue={initial?.dateOfBirth ?? ""} past onChange={fillBirthYear} />
        <FieldError error={errors.dateOfBirth} />
      </div>
      <Select label="Gender (optional)" name="gender" defaultValue={initial?.gender ?? ""} options={[["", "Not recorded"], ...Object.entries(GENDER_LABELS)]} error={errors.gender} />
      {/* A list, so the level always matches the Subject fees levels; an older typed value stays selectable. */}
      <Select label="Standard / form" name="schoolLevel" defaultValue={initial?.schoolLevel ?? ""} options={[["", "Not recorded"], ...(initial?.schoolLevel && !(SCHOOL_LEVELS as readonly string[]).includes(initial.schoolLevel) ? [[initial.schoolLevel, initial.schoolLevel] as const] : []), ...SCHOOL_LEVELS.map(l => [l, l] as const)]} error={errors.schoolLevel} />
      <Field label="School (optional)" name="school" defaultValue={initial?.school} error={errors.school} wide />
    </Section>
    <Section title="Parent / guardian" hint="Children with the same parent mobile are grouped as one family at the Counter and on the parents page.">
      <Field label="Parent name" name="parentName" required defaultValue={initial?.parentName} error={errors.parentName} />
      <Field label="Parent mobile" name="parentPhone" type="tel" required placeholder="012-345 6789" defaultValue={initial?.parentPhone} error={errors.parentPhone} />
      <Field label="Email (optional)" name="parentEmail" type="email" defaultValue={initial?.parentEmail} error={errors.parentEmail} />
      <Field label="Telegram (optional)" name="parentTelegram" placeholder="@username or number" defaultValue={initial?.parentTelegram} error={errors.parentTelegram} />
      <Field label="Address (optional)" name="address" defaultValue={initial?.address} error={errors.address} wide />
    </Section>
    <Section title="Registration" hint="Marketing permission controls whether this family may be included in future promotion lists.">
      <div className="min-w-0">
        <span className="ops-field-label">Registration date</span>
        <DatePicker label="Registration date" name="registeredOn" defaultValue={initial?.registeredOn ?? ""} />
        <FieldError error={errors.registeredOn} />
      </div>
      {isNew && <Select label="Starting status" name="status" defaultValue="NEW" options={[["NEW", STATUS_LABELS.NEW], ["ACTIVE", STATUS_LABELS.ACTIVE], ["NEVER_ATTENDED", STATUS_LABELS.NEVER_ATTENDED]]} error={errors.status} />}
      <Select label="Marketing permission" name="marketingStatus" defaultValue={initial?.marketingStatus ?? "NOT_ALLOWED"} options={MARKETING_STATUSES.map(s => [s, MARKETING_LABELS[s]])} error={errors.marketingStatus} />
      <div className="min-w-0 ops-form-wide">
        <label htmlFor={notesId} className="ops-field-label">Notes (optional)</label>
        <textarea id={notesId} name="notes" defaultValue={initial?.notes ?? ""} rows={compact ? 2 : 3} className="ops-field" />
      </div>
      {!isNew && <Field label="Reason for change (optional)" name="changeReason" placeholder="Shown in the change history" wide />}
    </Section>
    {isNew && errors.confirmDifferent && <label className="ops-banner items-start" data-tone="warning">
      <input type="checkbox" name="confirmDifferent" value="yes" className="mt-1" />
      <span><span className="font-medium">This is a different student.</span><span className="block ops-note">Tick only after checking the possible matches listed below.</span></span>
    </label>}
  </>;
  return <div className="space-y-6" data-student-fields={notesId}>{sections}</div>;
}

/** Profile summary with an in-place editor; saving stays on the student record. */
export function StudentContactEditor({ initial, action, compact = false }: {
  initial: StudentInitial;
  action: ContextAction<{ studentId: string }>;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  return <section className={compact ? "" : "ops-card p-5 space-y-3"}>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className={compact ? "text-sm font-semibold" : "sr-only"}>Profile</h2>
      <div className="flex flex-wrap items-center gap-3">
        {saved && <p role="status" className="text-sm text-brand-dark">Profile saved.</p>}
        <button ref={trigger} type="button" className="ops-button-secondary" onClick={() => { setDirty(false); setSaved(false); setOpen(true); }}>Edit profile</button>
      </div>
    </div>
    <StudentProfileFacts student={initial} compact={compact} />
    <ContextEditor open={open} title="Edit student profile" description="Changes are recorded in the change history with old and new values."
      dirty={dirty} pending={pending} returnFocus={trigger} onRequestClose={() => setOpen(false)}>
      <ContextActionForm action={action} onDirtyChange={setDirty} onPendingChange={setPending} editorLayout submit="Save profile"
        onSuccess={() => { setSaved(true); setOpen(false); router.refresh(); }}>
        {state => <>
          <input type="hidden" name="id" value={initial.id} />
          <StudentFields compact initial={initial} isNew={false} errors={state.status === "error" ? state.fieldErrors ?? {} : {}} />
        </>}
      </ContextActionForm>
    </ContextEditor>
  </section>;
}

/** "2026-08-01" → "1 Aug 2026"; anything else is shown as typed. */
function dayLabel(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace("Sept", "Sep") : value;
}

export function StudentProfileFacts({ student, compact = false }: { student: StudentInitial; compact?: boolean }) {
  const facts: [string, ReactNode][] = [
    ["Parent", student.parentName],
    ["Mobile", student.parentPhone],
    ["Birth year", student.birthYear ?? <span className="text-muted">Not recorded</span>],
    ["Standard / form", student.schoolLevel || <span className="text-muted">—</span>],
    ["School", student.school || <span className="text-muted">—</span>],
    ["Registered", student.registeredOn ? dayLabel(student.registeredOn) : <span className="text-muted">—</span>],
  ];
  const extra: [string, ReactNode][] = [
    ...(student.chineseName ? [["Chinese name", student.chineseName] as [string, ReactNode]] : []),
    ...(student.dateOfBirth ? [["Date of birth", dayLabel(student.dateOfBirth)] as [string, ReactNode]] : []),
    ...(student.gender ? [["Gender", GENDER_LABELS[student.gender] ?? student.gender] as [string, ReactNode]] : []),
    ...(student.parentEmail ? [["Email", student.parentEmail] as [string, ReactNode]] : []),
    ...(student.parentTelegram ? [["Telegram", student.parentTelegram] as [string, ReactNode]] : []),
    ...(student.address ? [["Address", student.address] as [string, ReactNode]] : []),
    ["Marketing", MARKETING_LABELS[student.marketingStatus as keyof typeof MARKETING_LABELS] ?? "Not recorded"],
  ];
  return <dl className={compact ? "ops-facts ops-facts-compact" : "ops-facts"}>
    {[...facts, ...extra].map(([label, value]) => <div key={label} className={label === "Email" || label === "Address" ? "ops-facts-span" : undefined}><dt>{label}</dt><dd>{value}</dd></div>)}
    {student.notes && <div className="ops-facts-wide"><dt>Notes</dt><dd className="whitespace-pre-wrap">{student.notes}</dd></div>}
  </dl>;
}

export function StudentSetupDetails({ action }: { action: ContextAction<{ studentId: string }> }) {
  const router = useRouter();
  return <section className="ops-card p-5 md:p-6">
    <ContextActionForm action={action} submit="Save details and continue"
      onSuccess={({ studentId }) => router.replace(`/students/new?studentId=${encodeURIComponent(studentId)}&stage=subjects`)}>
      {state => <><StudentFields isNew errors={state.status === "error" ? state.fieldErrors ?? {} : {}} />
        <p className="ops-note border-t border-border pt-4">Saving creates the student record and checks for possible duplicates. Subjects and teachers are set in the next step.</p></>}
    </ContextActionForm>
  </section>;
}

function Field({ label, name, required, type = "text", defaultValue, error, placeholder, inputMode, wide }: {
  label: string; name: string; required?: boolean; type?: string; defaultValue?: string | null; error?: string;
  placeholder?: string; inputMode?: "numeric" | "text"; wide?: boolean;
}) {
  const id = useId();
  return (
    <div className={`min-w-0 ${wide ? "ops-form-wide" : ""}`}>
      <label htmlFor={id} className="ops-field-label">{label}</label>
      <input id={id} type={type} name={name} required={required} placeholder={placeholder} inputMode={inputMode}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
        defaultValue={defaultValue ?? ""} className="ops-field" />
      <div id={`${id}-error`}><FieldError error={error} /></div>
    </div>
  );
}

function Select({ label, name, defaultValue, options, error }: { label: string; name: string; defaultValue: string; options: (readonly [string, string] | string[])[]; error?: string }) {
  const id = useId();
  return <div className="min-w-0">
    <label htmlFor={id} className="ops-field-label">{label}</label>
    <select id={id} name={name} defaultValue={defaultValue} className="ops-field">{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    <FieldError error={error} />
  </div>;
}
