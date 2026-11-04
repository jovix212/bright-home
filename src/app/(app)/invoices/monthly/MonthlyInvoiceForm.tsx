"use client";
import { DatePicker, MonthYearPicker } from "@/components/form/DatePicker";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ContextEditor } from "@/components/operations/ContextEditor";
import { StudentSubjectPicker, type StudentSubjectPlan } from "@/components/StudentSubjectPicker";
import { previewMonthlyInvoices, issueMonthlyInvoices, type MonthlyResult } from "@/app/actions/monthly-invoices";
import type { MonthlyPreview, MiscLine } from "@/lib/tuition-billing";
import { eligibleMonth, studentsForBillingMonth, validMonth } from "@/lib/tuition-calculation";
import { formatRM, formatDateShort } from "@/lib/format";
import { FEATURES } from "@/config/features";

export type BillingStudent = { id: string; name: string; parentName: string; parentPhone: string; invoicedMonths: string[]; enrollments: { subjectId: string; startMonth: string; endMonth: string | null; feePlan: { level: string; subject: { name: string } } }[] };
const field = "rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30";
export function MonthlyInvoiceForm({ students, initialStudent, initialMonth, today, canMisc, canManageSubjects = false, setupPlans = [] }: { students: BillingStudent[]; initialStudent: string; initialMonth: string; today: string; canMisc: boolean; canManageSubjects?: boolean; setupPlans?: StudentSubjectPlan[] }) {
  const [month, setMonth] = useState(initialMonth);
  const [lastInitialMonth, setLastInitialMonth] = useState(initialMonth);
  const [requestedMonth, setRequestedMonth] = useState<string | null>(null);
  const [setupStudentId, setSetupStudentId] = useState<string | null>(null);
  const [setupDirty, setSetupDirty] = useState(false), [setupPending, setSetupPending] = useState(false);
  const setupTrigger = useRef<HTMLButtonElement>(null), router = useRouter();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [previews, setPreviews] = useState<MonthlyPreview[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [extras, setExtras] = useState<Record<string, MiscLine[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [results, setResults] = useState<MonthlyResult[]>([]);
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const [pending, setPending] = useState(false);
  const working = useRef(false);
  const hasDraft = selected.length > 0 || Object.values(extras).some(lines => lines.length > 0);
  useEffect(() => {
    if (!hasDraft && !pending && !setupPending) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [hasDraft, pending, setupPending]);
  // A setup refresh may update the server's month prop to the month already
  // selected locally. Keep that draft instead of remounting the whole batch.
  if (lastInitialMonth !== initialMonth) {
    setLastInitialMonth(initialMonth);
    if (month !== initialMonth) {
      if (hasDraft) setRequestedMonth(initialMonth);
      else resetMonthState(initialMonth);
    }
  }
  async function runOperation(task: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setPending(true);
    try { await task(); }
    finally { working.current = false; setPending(false); }
  }
  const byId = new Map(previews.map(p => [p.studentId, p]));
  const monthStudents = studentsForBillingMonth(students, month);
  const unassignedCount = students.filter(s => !s.enrollments.length).length;
  const levels = [...new Set(monthStudents.flatMap(s => s.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month)).map(e => e.feePlan.level)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  function stateOf(id: string) { const p = byId.get(id); return !p ? "unchecked" : p.error ? "error" : p.existingId ? "existing" : "ready"; }
  const readyIds = previews.filter(p => !p.error && !p.existingId).map(p => p.studentId);
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = monthStudents.filter(s => [s.name, s.parentName, s.parentPhone].some(value => value.toLowerCase().includes(normalizedQuery)) && (!level || s.enrollments.some(e => eligibleMonth(e.startMonth, e.endMonth, month) && e.feePlan.level === level)) && (status === "all" || stateOf(s.id) === status));
  const pages = Math.max(1, Math.ceil(filtered.length / 25));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * 25, currentPage * 25);
  const matchingReady = filtered.filter(s => stateOf(s.id) === "ready").map(s => s.id);
  const visibleReady = visible.filter(s => stateOf(s.id) === "ready").map(s => s.id);
  const totalFor = (p: MonthlyPreview) => p.total + (extras[p.studentId] ?? []).reduce((sum, e) => sum + Math.round(e.unitPrice * e.quantity * 100) / 100, 0);
  const selectedPreviews = previews.filter(p => selected.includes(p.studentId) && stateOf(p.studentId) === "ready");
  const total = selectedPreviews.reduce((sum, p) => sum + totalFor(p), 0);
  const allVisibleSelected = visibleReady.length > 0 && visibleReady.every(id => selected.includes(id));
  function toggle(ids: string[], value: boolean) { setSelected(all => value ? [...new Set([...all, ...ids])] : all.filter(id => !ids.includes(id))); }
  function resetMonthState(value: string) {
    setMonth(value); setLoaded(false); setPreviews([]); setSelected([]); setExtras({}); setResults([]); setError(""); setExpanded(null); setLevel(""); setStatus("all"); setPage(1);
    setRequestedMonth(null); setSetupStudentId(null); setSetupDirty(false); setSetupPending(false);
  }
  function storeMonth(value: string) {
    // Keep workspace return navigation in the same month without refetching or
    // carrying invoice previews and unsaved charges into a different period.
    const url = new URL(window.location.href);
    url.searchParams.set("month", value);
    window.history.replaceState(null, "", url.pathname + url.search);
  }
  function changeMonth(value: string) {
    if (!validMonth(value) || value === month || pending) return;
    if (hasDraft) setRequestedMonth(value);
    else { resetMonthState(value); storeMonth(value); }
  }
  function openSetup(id: string, trigger: HTMLButtonElement) {
    setupTrigger.current = trigger; setSetupDirty(false); setSetupPending(false); setSetupStudentId(id);
  }
  const setupStudent = students.find(student => student.id === setupStudentId);
  function review() { void runOperation(async () => {
    setError(""); setResults([]); setPreviews([]); setLoaded(false); setSelected([]);
    const rows: MonthlyPreview[] = [];
    try {
      for (let offset = 0; offset < monthStudents.length; offset += 25) {
        setProgress(`Reviewing ${Math.min(offset + 25, monthStudents.length)} of ${monthStudents.length} students…`);
        rows.push(...await previewMonthlyInvoices(monthStudents.slice(offset, offset + 25).map(s => s.id), month));
      }
      setPreviews(rows); setLoaded(true);
      const ready = rows.filter(p => !p.error && !p.existingId).filter(p => {
        const student = students.find(s => s.id === p.studentId);
        return student && [student.name, student.parentName, student.parentPhone].some(value => value.toLowerCase().includes(normalizedQuery))
          && (!level || student.enrollments.some(e => eligibleMonth(e.startMonth, e.endMonth, month) && e.feePlan.level === level))
          && (status === "all" || status === "ready");
      }).map(p => p.studentId);
      setSelected(initialStudent && ready.includes(initialStudent) ? [initialStudent] : ready);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load monthly fees. Try again."); }
    finally { setProgress(""); }
  }); }
  function issue() { void runOperation(async () => {
    setError(""); const issued: MonthlyResult[] = [];
    try {
      for (const p of selectedPreviews) for (const extra of extras[p.studentId] ?? []) {
        if (!extra.description.trim() || !Number.isFinite(extra.unitPrice) || extra.unitPrice < 0 || !Number.isFinite(extra.quantity) || extra.quantity <= 0) throw new Error("Complete the description, price and quantity for each extra charge before issuing.");
      }
      for (let offset = 0; offset < selectedPreviews.length; offset += 25) {
        setProgress(`Issuing ${Math.min(offset + 25, selectedPreviews.length)} of ${selectedPreviews.length} invoices…`);
        issued.push(...await issueMonthlyInvoices({ month, issueDate, dueDate, notes,
          students: selectedPreviews.slice(offset, offset + 25).map(p => ({ studentId: p.studentId, fingerprint: p.fingerprint, extras: extras[p.studentId] ?? [] })) }));
        setResults([...issued]);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "The batch stopped. Retry to continue; existing invoices will not duplicate."); }
    finally {
      setResults(issued);
      const succeeded = new Map(issued.filter(r => r.invoiceId).map(r => [r.studentId, r.invoiceId!]));
      setPreviews(all => all.map(p => succeeded.has(p.studentId) ? { ...p, existingId: succeeded.get(p.studentId) } : p));
      setSelected(all => all.filter(id => !succeeded.has(id))); setProgress("");
    }
  }); }
  function changeExtra(id: string, index: number, patch: Partial<MiscLine>) { setExtras(all => ({ ...all, [id]: (all[id] ?? []).map((e, i) => i === index ? { ...e, ...patch } : e) })); }
  return <div className="space-y-5" aria-busy={pending}>
    {requestedMonth && <div role="alert" className="ops-card p-4 space-y-3"><p className="text-sm">Change billing month to {requestedMonth}? This clears the fee review, selected students and extra charges.</p><div className="flex flex-wrap gap-2"><button type="button" className="ops-button-secondary" onClick={() => { setRequestedMonth(null); storeMonth(month); }}>Keep current month</button><button type="button" className="ops-button-secondary" disabled={pending} onClick={() => { resetMonthState(requestedMonth); storeMonth(requestedMonth); }}>Discard and change month</button></div></div>}
    <section className="rounded-xl border border-border bg-surface px-5 py-4 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 w-full lg:w-auto flex-wrap items-end gap-4"><label className="block min-w-0 w-full sm:w-auto text-xs font-medium text-muted">Billing month<MonthYearPicker label="Billing" value={month} required disabled={pending} onChange={changeMonth} className="mt-1 w-full sm:w-56 text-foreground" /></label><div className="pb-2"><p className="text-sm font-medium">{monthStudents.length} student{monthStudents.length === 1 ? "" : "s"} for this month</p><p className="text-xs text-muted mt-1">Review the month, then issue all ready invoices in one batch.</p></div></div>
      <button type="button" onClick={review} disabled={pending || !monthStudents.length} className="rounded-lg bg-brand text-white px-4 py-2.5 text-sm font-medium disabled:opacity-40">{pending ? "Working…" : loaded ? "Refresh monthly fees" : "Review monthly fees"}</button>
    </section>
    {unassignedCount > 0 && <p className="rounded-lg border border-border bg-surface-soft px-4 py-3 text-xs text-muted">{unassignedCount} active student{unassignedCount === 1 ? " has" : "s have"} no subjects assigned. Assign subjects before including them in monthly billing. <Link href="/students" className="text-brand-dark underline">Review students</Link></p>}
    {progress && <p role="status" className="text-sm text-brand-dark">{progress}</p>}
    {error && <p role="alert" className="rounded-lg bg-danger/10 text-danger px-4 py-3 text-sm">{error}</p>}
    {loaded && <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm px-1"><span><strong className="text-success">{readyIds.length}</strong> ready to issue</span><span><strong>{previews.filter(p => p.existingId).length}</strong> already invoiced</span><button type="button" disabled={pending} onClick={() => { setStatus("error"); setSelected([]); setPage(1); }} className="text-danger underline decoration-danger/30"><strong>{previews.filter(p => p.error).length}</strong> need attention</button><span className="text-muted ml-auto">Only ready students matching the current filters are selected automatically.</span></div>}
    <details className="rounded-xl border border-border bg-surface p-4 sm:p-5"><summary className="cursor-pointer text-sm font-medium">Invoice dates & notes <span className="ml-2 font-normal text-xs text-muted">Issue on {formatDateShort(issueDate)}</span></summary><div className="mt-4"><div className="grid lg:grid-cols-[minmax(0,250px)_minmax(0,250px)_minmax(0,1fr)] gap-4"><label className="text-xs text-muted">Issue date<DatePicker label="Issue date" value={issueDate} onChange={setIssueDate} required disabled={pending} className="w-full mt-1" /></label><label className="text-xs text-muted">Due date (optional)<DatePicker label="Due date" value={dueDate} onChange={setDueDate} disabled={pending} className="w-full mt-1" /></label><label className="text-xs text-muted">Notes (optional)<input aria-label="Invoice notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} disabled={pending} className={`${field} block w-full mt-1 text-foreground`} /></label></div></div></details>
    <div className="sticky top-0 z-20 rounded-xl border border-border-strong bg-surface shadow-lg px-5 py-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">{selectedPreviews.length} invoices selected <span className="text-muted font-normal mx-2">·</span> {formatRM(total)} in fees</p><p className="text-xs text-muted mt-1">{FEATURES.studentAccounts ? "Existing credit is applied automatically, oldest unpaid invoice first." : "Creates unpaid invoices."} Sending messages is a separate step.</p></div><button type="button" onClick={issue} disabled={pending || !loaded || !selectedPreviews.length || !issueDate} className="w-full sm:w-auto bg-brand text-white rounded-lg px-4 sm:px-6 py-3 text-sm font-semibold disabled:opacity-40">{pending ? "Working…" : `Issue ${selectedPreviews.length || "selected"} invoice${selectedPreviews.length === 1 ? "" : "s"}`}</button></div>
    <section className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="px-5 py-4 space-y-2 border-b border-border"><div className="flex flex-wrap gap-3"><input aria-label="Search students, parents or phone numbers" placeholder="Search student, parent or phone…" value={query} disabled={pending} onChange={e => { setQuery(e.target.value); setSelected([]); setPage(1); }} className={`${field} w-full sm:w-64`} /><select aria-label="Filter school level" value={level} disabled={pending} onChange={e => { setLevel(e.target.value); setSelected([]); setPage(1); }} className={field}><option value="">All school levels</option>{levels.map(l => <option key={l}>{l}</option>)}</select><select aria-label="Filter billing status" value={status} disabled={pending} onChange={e => { setStatus(e.target.value); setSelected([]); setPage(1); }} className={field}><option value="all">All billing statuses</option><option value="ready">Ready to issue</option><option value="existing">Already invoiced</option><option value="error">Needs attention</option></select></div><p className="ops-note">Changing filters clears the selection. Extra charges stay with their student for this month.</p></div>
      {loaded && <div className="px-5 py-3 bg-surface-soft flex flex-wrap items-center justify-between gap-2 text-xs"><span>{selected.length} selected across the full list</span><div className="flex gap-4"><button type="button" disabled={pending || !matchingReady.length} onClick={() => setSelected(matchingReady)} className="text-brand-dark font-medium">Select only these {matchingReady.length} ready students</button><button type="button" disabled={pending} onClick={() => setSelected([])} className="text-muted">Clear selection</button></div></div>}
      <div className="overflow-x-auto"><table className="w-full min-w-[680px] table-fixed text-sm"><colgroup><col className="w-14" /><col className="w-[24%]" /><col className="w-[30%]" /><col className="w-[17%]" /><col /></colgroup><thead className="bg-surface-soft text-xs text-muted"><tr><th className="px-5 py-3 w-12"><input aria-label="Select this page" type="checkbox" checked={allVisibleSelected} disabled={pending || !visibleReady.length} onChange={e => toggle(visibleReady, e.target.checked)} className="accent-brand h-4 w-4" /></th>{["Student", "Enrolled subjects", "Monthly total", "Status / action"].map(h => <th key={h} className="text-left px-4 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{visible.map(s => {
        const p = byId.get(s.id); const rowState = stateOf(s.id); const enrolled = s.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month));
        return <StudentRow key={s.id}>
          <tr className={`border-t border-border ${selected.includes(s.id) ? "bg-brand-soft/40" : "hover:bg-surface-soft/60"}`}>
            <td className="px-5 py-3"><input type="checkbox" aria-label={`Select ${s.name}`} disabled={pending || rowState !== "ready"} checked={selected.includes(s.id)} onChange={e => toggle([s.id], e.target.checked)} className="accent-brand h-4 w-4" /></td>
            <td className="px-4 py-3 min-w-40">{canManageSubjects ? <button type="button" disabled={pending} aria-label={`Edit subjects for ${s.name}`} onClick={event => openSetup(s.id, event.currentTarget)} className="text-left font-medium hover:text-brand-dark">{s.name}</button> : <Link href={`/students/${s.id}`} className="font-medium hover:text-brand-dark">{s.name}</Link>}<span className="block text-xs text-muted mt-1">{s.parentName} · {s.parentPhone}</span><span className="block text-xs text-muted mt-1">{[...new Set(enrolled.map(e => e.feePlan.level))].join(", ") || "No subjects assigned"}</span></td>
            <td className="px-4 py-3 max-w-80"><span className="line-clamp-2 text-xs text-muted">{enrolled.map(e => e.feePlan.subject.name).join(" · ") || "Assign subjects from the student’s profile"}</span>{(extras[s.id]?.length ?? 0) > 0 && <span className="block text-xs text-brand-dark mt-1">+ {extras[s.id].length} extra charge(s)</span>}</td>
            <td className="px-4 py-3 font-medium tabular-nums whitespace-nowrap">{p && rowState === "ready" ? formatRM(totalFor(p)) : "—"}</td>
            <td className="px-4 py-3 min-w-48">{rowState === "existing" ? <Link className="text-xs text-brand-dark underline" href={`/invoices/${p?.existingId}`}>Already invoiced · View</Link> : rowState === "error" ? <div><p className="text-xs text-danger max-w-64">{p?.error}</p>{canManageSubjects ? <button type="button" disabled={pending} onClick={event => openSetup(s.id, event.currentTarget)} className="text-xs text-brand-dark underline">Fix student subjects</button> : <Link href={`/students/${s.id}`} className="text-xs text-brand-dark underline">View student subjects</Link>}</div> : rowState === "ready" ? <div className="flex gap-3 items-center"><span className="text-xs text-success">Ready</span><button type="button" disabled={pending} onClick={() => setExpanded(expanded === s.id ? null : s.id)} className="text-xs text-brand-dark underline">{expanded === s.id ? "Close details" : canMisc ? "Details / extras" : "View details"}</button></div> : <span className="text-xs text-muted">Awaiting fee review</span>}</td>
          </tr>
          {expanded === s.id && p && rowState === "ready" && <tr className="bg-surface-soft border-t border-border"><td colSpan={5} className="px-5 sm:px-16 py-5"><div className="max-w-3xl space-y-3"><h3 className="text-sm font-medium">{s.name} · Invoice details</h3>{p.lines.map(l => <div key={l.enrollmentId} className="flex justify-between gap-4 text-sm"><span>{l.description}</span><span className="tabular-nums">{formatRM(l.amount)}</span></div>)}{(extras[s.id] ?? []).map((e, i) => <div key={i} className="grid grid-cols-1 sm:grid-cols-[minmax(120px,1fr)_100px_80px_auto] gap-2 items-end"><label className="text-xs text-muted">Description<input aria-label={`${s.name} extra ${i + 1} description`} value={e.description} disabled={pending} onChange={event => changeExtra(s.id, i, { description: event.target.value })} className={`${field} block w-full mt-1`} /></label><label className="text-xs text-muted">Price (RM)<input type="number" min="0" step="0.01" aria-label={`${s.name} extra ${i + 1} price`} disabled={pending} value={e.unitPrice} onChange={event => changeExtra(s.id, i, { unitPrice: Number(event.target.value) })} className={`${field} block w-full mt-1`} /></label><label className="text-xs text-muted">Quantity<input type="number" min="0.01" step="0.01" aria-label={`${s.name} extra ${i + 1} quantity`} disabled={pending} value={e.quantity} onChange={event => changeExtra(s.id, i, { quantity: Number(event.target.value) })} className={`${field} block w-full mt-1`} /></label><button type="button" disabled={pending} onClick={() => setExtras(all => ({ ...all, [s.id]: all[s.id].filter((_, index) => index !== i) }))} className="text-xs text-muted pb-3">Remove</button></div>)}{canMisc && <button type="button" disabled={pending} onClick={() => setExtras(all => ({ ...all, [s.id]: [...(all[s.id] ?? []), { description: "", unitPrice: 0, quantity: 1 }] }))} className="text-xs font-medium text-brand-dark">+ Add extra charge</button>}</div></td></tr>}
        </StudentRow>;
      })}</tbody></table></div>
      {!filtered.length && <p className="px-5 py-10 text-center text-sm text-muted">{monthStudents.length ? "No students match these filters." : "No students are enrolled or already invoiced for this month."}</p>}
      <div className="px-5 py-3 flex items-center justify-between gap-4 border-t border-border text-xs text-muted"><span>{filtered.length ? `${(currentPage - 1) * 25 + 1}–${Math.min(currentPage * 25, filtered.length)} of ${filtered.length} students` : "0 students"}</span><div className="flex items-center gap-4"><button type="button" disabled={pending || currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="disabled:opacity-30">← Previous</button><span>{currentPage} / {pages}</span><button type="button" disabled={pending || currentPage >= pages} onClick={() => setPage(currentPage + 1)} className="disabled:opacity-30">Next →</button></div></div>
    </section>
    {!!results.length && <section role="status" className="border border-border bg-surface rounded-xl px-5 py-4"><p className="font-medium text-sm">{results.filter(r => r.invoiceId && !r.existing).length} created · {results.filter(r => r.existing).length} already existed · {results.filter(r => r.error).length} failed</p>{results.filter(r => r.error).map(r => <p key={r.studentId} className="text-xs text-danger mt-2">{students.find(s => s.id === r.studentId)?.name}: {r.error}</p>)}<Link href="/invoices" className="inline-block text-xs text-brand-dark underline mt-3">View invoice list →</Link></section>}
    <ContextEditor open={Boolean(setupStudent) && canManageSubjects} title={`Subjects · ${setupStudent?.name ?? "student"}`} description="Update the subject setup while keeping the billing draft on this page."
      dirty={setupDirty} pending={setupPending} returnFocus={setupTrigger} onRequestClose={() => setSetupStudentId(null)}>
      {setupStudent && <div onChangeCapture={() => setSetupDirty(true)} className="space-y-4">
        <p className="ops-note">{setupStudent.enrollments.length} saved subject enrolments. Saving subjects invalidates the fee review; extra charges stay with their student until you review again.</p>
        <StudentSubjectPicker key={`${setupStudent.id}:${month}`} studentId={setupStudent.id} plans={setupPlans} month={month} existing={setupStudent.enrollments} active externalLinks onPendingChange={setSetupPending}
          onSaved={() => { setSetupDirty(false); setSetupPending(false); setSetupStudentId(null); setLoaded(false); setPreviews([]); setSelected([]); }} />
        <div className="flex flex-wrap gap-3"><button type="button" disabled={setupPending} className="ops-button-secondary" onClick={() => router.refresh()}>Refresh setup data</button><Link className="ops-link text-sm" target="_blank" rel="noopener noreferrer" href={`/students/${setupStudent.id}?tab=subjects&month=${month}`}>Full student record (new tab)</Link></div>
      </div>}
    </ContextEditor>
  </div>;
}
import { Fragment, type ReactNode } from "react";
function StudentRow({ children }: { children: ReactNode }) { return <Fragment>{children}</Fragment>; }
