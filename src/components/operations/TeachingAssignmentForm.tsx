"use client";
import { Fragment, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "./ActionForm";
import { SubmitButton } from "@/components/form/SubmitButton";
import { ContextEditor } from "./ContextEditor";
import { ContextActionForm } from "./ContextActionForm";
import { TeacherSubjectFields } from "./TeacherSubjectFields";
import { CommissionEditor } from "./CommissionEditor";
import { TeacherPayArrangementForm } from "./TeacherPayArrangementForm";
import { addTeacherSubjectsInPlace, assignTeacher } from "@/app/actions/teachers";
type Row = { id: string; student: string; subjectId: string; feePlanId?: string; subject: string; level: string; teacher: string };
type Teacher = { id: string; name: string; subjectIds: string[]; /** Set when the teacher cannot be chosen this month, e.g. "starts Dec 2026". */ unavailable?: string };
type PaySetup = { teacherId: string; mode: string; arrangementMonth: string | null; rules: { feePlanId: string; effectiveMonth: string; mode: string; value: number }[] };
type PayPlan = { id: string; subjectId: string; subject: string; level: string; fee: number | null };
export function TeachingAssignmentForm({ month, rows, teachers, subjects = [], canManageSubjects = false, canManageRules = false, paySetup = [], payPlans = [], defaultTeacherId = "" }: { month: string; rows: Row[]; teachers: Teacher[]; subjects?: { id: string; name: string; code: string }[]; canManageSubjects?: boolean; canManageRules?: boolean; paySetup?: PaySetup[]; payPlans?: PayPlan[]; /** Preselects the teacher, e.g. on that teacher's own page. */ defaultTeacherId?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(""), [subject, setSubject] = useState(""), [level, setLevel] = useState(""), [unassigned, setUnassigned] = useState(false), [selected, setSelected] = useState<string[]>([]), [page, setPage] = useState(1);
  const [teacherId, setTeacherId] = useState(defaultTeacherId), [setupTeacherId, setSetupTeacherId] = useState("");
  const [editing, setEditing] = useState<Teacher | null>(null), [dirty, setDirty] = useState(false), [pending, setPending] = useState(false), [notice, setNotice] = useState("");
  const setupTrigger = useRef<HTMLButtonElement>(null);
  const payTrigger = useRef<HTMLButtonElement>(null);
  const arrangementTrigger = useRef<HTMLButtonElement>(null);
  const [arrangementOptionsOpen, setArrangementOptionsOpen] = useState(false);
  const [arrangementEditing, setArrangementEditing] = useState<Teacher | null>(null);
  const [payEditing, setPayEditing] = useState<{ teacher: Teacher; setup: PaySetup; plans: PayPlan[] } | null>(null);
  const filtered = rows.filter(r => (!q || r.student.toLowerCase().includes(q.toLowerCase())) && (!subject || r.subject === subject) && (!level || r.level === level) && (!unassigned || !r.teacher));
  const pages = Math.max(1, Math.ceil(filtered.length / 50)), safePage = Math.min(page, pages), visible = filtered.slice((safePage - 1) * 50, safePage * 50);
  const chosenRows = rows.filter(r => selected.includes(r.id));
  // Subjects among the ticked rows that a teacher is not set to teach; a teacher with any cannot take the batch.
  const missingSubjects = (t: Teacher) => [...new Set(chosenRows.filter(r => !t.subjectIds.includes(r.subjectId)).map(r => r.subject))];
  const eligibleTeachers = teachers.filter(t => !t.unavailable && !missingSubjects(t).length);
  const blockedTeachers = teachers.filter(t => !eligibleTeachers.includes(t));
  const chosenTeacher = eligibleTeachers.find(t => t.id === teacherId), chosenPay = paySetup.find(t => t.teacherId === chosenTeacher?.id);
  const selectedPlans = payPlans.filter(p => rows.some(r => selected.includes(r.id) && r.feePlanId === p.id) && chosenTeacher?.subjectIds.includes(p.subjectId));
  const missingRules = selectedPlans.filter(p => !chosenPay?.rules.some(r => r.feePlanId === p.id));
  return <><ActionForm action={assignTeacher} disabled>
    <input type="hidden" name="month" value={month} />{selected.map(id => <input key={id} type="hidden" name="enrollmentId" value={id} />)}
    <div className="ops-filter-grid"><label className="ops-label">Student search<input className="ops-field" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} placeholder="Find a student" /></label><label className="ops-label">Subject<select className="ops-field" value={subject} onChange={e => { setSubject(e.target.value); setPage(1); }}><option value="">All subjects</option>{[...new Set(rows.map(r => r.subject))].sort().map(s => <option key={s}>{s}</option>)}</select></label><label className="ops-label">Form / level<select className="ops-field" value={level} onChange={e => { setLevel(e.target.value); setPage(1); }}><option value="">All forms</option>{[...new Set(rows.map(r => r.level))].sort().map(s => <option key={s}>{s}</option>)}</select></label></div>
    <div className="flex flex-wrap items-center gap-3 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={unassigned} onChange={e => setUnassigned(e.target.checked)} />Unassigned only</label><span className="text-muted">{filtered.length} matching · {selected.length} selected</span><button type="button" className="ops-link" onClick={() => setSelected(prev => [...new Set([...prev, ...filtered.map(r => r.id)])])}>Select all {filtered.length} matching</button><button type="button" className="ops-link" onClick={() => setSelected([])}>Clear selection</button></div>
    <div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th className="ops-check-cell"><input type="checkbox" aria-label="Select this page" checked={Boolean(visible.length) && visible.every(r => selected.includes(r.id))} onChange={e => setSelected(prev => e.target.checked ? [...new Set([...prev, ...visible.map(r => r.id)])] : prev.filter(id => !visible.some(r => r.id === id)))} /></th><th>Student</th><th>Subject</th><th>Form</th><th>Currently taught by</th></tr></thead><tbody>{visible.map((r, i) => <Fragment key={r.id}>{(i === 0 || visible[i - 1].student !== r.student) && <tr className="ops-assign-student"><td colSpan={5}>{r.student}</td></tr>}<tr><td className="ops-check-cell"><input type="checkbox" aria-label={`Select ${r.student}, ${r.subject}`} checked={selected.includes(r.id)} onChange={e => setSelected(prev => e.target.checked ? [...prev, r.id] : prev.filter(id => id !== r.id))} /></td><td data-card-hide="">{r.student}</td><td data-card-title="">{r.subject}</td><td>{r.level}</td><td>{r.teacher || <span className="text-muted">Unassigned</span>}</td></tr></Fragment>)}{!visible.length && <tr><td colSpan={5} className="ops-empty">No eligible enrolments match these filters.</td></tr>}</tbody></table></div>
    <div className="flex flex-wrap items-center justify-between gap-3"><span className="ops-note">Page {safePage} of {pages} · 50 rows per page</span><div className="flex gap-2"><button type="button" className="ops-button-secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button><button type="button" className="ops-button-secondary" disabled={safePage >= pages} onClick={() => setPage(safePage + 1)}>Next</button></div></div>
    {/* Stays at the bottom of the screen while the list scrolls, so ticking and assigning happen in one place. */}
    <div className="ops-assign-bar">
      <p className="ops-assign-count"><strong>{selected.length}</strong> selected</p>
      <label className="ops-label"><span className="bh-desk-inline">Assign to</span><select className="ops-field" name="teacherId" required value={teacherId} onChange={e => setTeacherId(e.target.value)}><option value="" disabled>Choose teacher</option>{eligibleTeachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}{blockedTeachers.map(t => <option key={t.id} value={t.id} disabled>{t.name} ({t.unavailable ?? `not set to teach ${missingSubjects(t).join(", ")}`})</option>)}</select></label>
      <SubmitButton className="ops-button-primary" pendingLabel="Assigning…" disabled={!selected.length || !eligibleTeachers.some(t => t.id === teacherId)}>Assign {selected.length}<span className="bh-desk-inline"> subject enrolment{selected.length === 1 ? "" : "s"}</span></SubmitButton>
    </div>
    {selected.length > 0 && chosenTeacher && <div className="space-y-3 text-sm">
      {canManageRules && chosenPay ? <>
        <p className="ops-note">{chosenPay.mode === "SALARY" ? "This teacher has a monthly salary; subject commission is not needed." : chosenPay.mode === "COMMISSION" ? missingRules.length ? `${missingRules.length} selected subject / form${missingRules.length === 1 ? " needs" : "s need"} a commission rule for ${month}.` : "Commission rules are set for the selected active subjects and forms." : "No pay arrangement is set for this month. Complete the teacher’s dated pay arrangement before approving earnings."}</p>
        {chosenPay.mode === "COMMISSION" && selectedPlans.length > 0 && <button ref={payTrigger} type="button" className="ops-button-secondary" onClick={() => { setDirty(false); setPending(false); setPayEditing({ teacher: chosenTeacher, setup: chosenPay, plans: selectedPlans }); }}>Update commission rules</button>}
        <details className="pt-1" open={chosenPay.mode === "MISSING" || arrangementOptionsOpen} onToggle={event => setArrangementOptionsOpen(event.currentTarget.open)}><summary className="cursor-pointer">Pay arrangement options</summary><div className="space-y-3 pt-3"><p className="ops-note">{chosenPay.arrangementMonth ? `Current structure is effective from ${chosenPay.arrangementMonth}. Add a later dated arrangement to change it; existing records are preserved.` : "Choose salary or subject commission explicitly. Commission also needs subject rules."}</p><button ref={arrangementTrigger} type="button" className="ops-button-secondary" onClick={() => { setDirty(false); setPending(false); setArrangementEditing(chosenTeacher); }}>{chosenPay.mode === "MISSING" ? "Set pay arrangement" : "Add dated pay arrangement"}</button></div></details>
      </> : <p className="ops-note">Pay rules are managed separately by staff with teacher pay-rule permission.</p>}
    </div>}
    {selected.length > 0 && eligibleTeachers.length > 0 && blockedTeachers.length > 0 && <p className="ops-note">A teacher shown in grey cannot take everything you ticked; the reason is beside their name. Tick only the subjects they teach{canManageSubjects ? ", or add the subject under “Teacher missing from the list?” below" : ""}.</p>}
    {selected.length > 0 && !eligibleTeachers.length && <p className="ops-note">No active teacher is tagged for every selected subject. {canManageSubjects ? "Update teaching subjects below, or select one subject at a time." : "Select one subject at a time, or ask staff with teacher profile permission to update teaching subjects."}</p>}
    {selected.length > 0 && canManageSubjects && <details className="border-t border-border pt-4"><summary className="text-sm cursor-pointer">Teacher missing from the list?</summary><div className="mt-3 space-y-3"><p className="ops-note">Add teaching subjects here without leaving your selected enrolments. This does not change pay rules or billing access.</p><div className="flex flex-wrap items-end gap-3"><label className="ops-label w-full sm:max-w-sm sm:flex-1">Teacher to update<select className="ops-field" value={setupTeacherId} onChange={e => setSetupTeacherId(e.target.value)}><option value="">Choose teacher</option>{teachers.filter(t => !t.unavailable).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><button ref={setupTrigger} type="button" className="ops-button-secondary" disabled={!setupTeacherId} onClick={() => {
      const teacher = teachers.find(t => t.id === setupTeacherId);
      if (teacher) { setDirty(false); setPending(false); setEditing({ ...teacher, subjectIds: [...teacher.subjectIds] }); }
    }}>Update teaching subjects</button></div></div></details>}
    {notice && <p role="status" className="ops-note">{notice}</p>}
    <p className="ops-note">Changes take effect from the selected month. Existing teaching assignments end before that month. Billing permissions are managed separately.</p>
  </ActionForm>
    <ContextEditor open={Boolean(editing)} title={editing ? `${editing.name} · Teaching subjects` : "Teaching subjects"} description="Add subjects, then return to the same assignment selection." returnFocus={setupTrigger} dirty={dirty} pending={pending} layout="form" onRequestClose={() => setEditing(null)}>
      {editing && <ContextActionForm action={addTeacherSubjectsInPlace} editorLayout submit="Save teaching subjects" onDirtyChange={setDirty} onPendingChange={setPending} onSuccess={result => {
        if (rows.filter(r => selected.includes(r.id)).every(r => result.subjectIds.includes(r.subjectId))) setTeacherId(result.teacherId);
        setNotice("Teaching subjects saved. Your enrolment selection is retained; review the teacher before assigning.");
        setDirty(false); setPending(false); setEditing(null); router.refresh();
      }}>{() => <><input type="hidden" name="teacherId" value={editing.id} /><input type="hidden" name="month" value={month} /><TeacherSubjectFields subjects={subjects} selected={editing.subjectIds} keepExisting /><p className="ops-note">Existing subjects stay selected. Remove a subject through Teacher setup after reviewing ongoing assignments.</p></>}</ContextActionForm>}
    </ContextEditor>
    <ContextEditor open={Boolean(arrangementEditing)} title={arrangementEditing ? `${arrangementEditing.name} · Pay arrangement` : "Pay arrangement"} description="Choose the dated structure, then return to your selected enrolments." returnFocus={arrangementTrigger} dirty={dirty} pending={pending} layout="form" onRequestClose={() => setArrangementEditing(null)}>
      {arrangementEditing && <TeacherPayArrangementForm teacherId={arrangementEditing.id} month={month} recovery={{ onDirtyChange: setDirty, onPendingChange: setPending, onSuccess: () => {
        setNotice("Pay arrangement saved. Your enrolment selection is retained; review the teacher before assigning.");
        setArrangementOptionsOpen(true); setDirty(false); setPending(false); setArrangementEditing(null); router.refresh();
      } }} />}
    </ContextEditor>
    <ContextEditor open={Boolean(payEditing)} title={payEditing ? `${payEditing.teacher.name} · Commission rules` : "Commission rules"} description="Save dated rules, then return to your selected enrolments." returnFocus={payTrigger} dirty={dirty} pending={pending} layout="form" onRequestClose={() => setPayEditing(null)}>
      {payEditing && <CommissionEditor teacherId={payEditing.teacher.id} month={month} plans={payEditing.plans} rules={payEditing.setup.rules} recovery={{ onDirtyChange: setDirty, onPendingChange: setPending, onSuccess: () => {
        setNotice("Commission rules saved. Your enrolment selection is retained; review the teacher before assigning.");
        setDirty(false); setPending(false); setPayEditing(null); router.refresh();
      } }} />}
    </ContextEditor>
  </>;
}
