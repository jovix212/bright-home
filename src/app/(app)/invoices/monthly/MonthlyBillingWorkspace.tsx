"use client";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DatePicker, MonthYearPicker } from "@/components/form/DatePicker";
import { ContextEditor } from "@/components/operations/ContextEditor";
import { PageHeader } from "@/components/PageHeader";
import { StudentSubjectPicker, type StudentSubjectPlan } from "@/components/StudentSubjectPicker";
import { issueMonthlyInvoices, type MonthlyResult } from "@/app/actions/monthly-invoices";
import type { MiscLine } from "@/lib/tuition-billing";
import { formatBillingMonth, formatRM } from "@/lib/format";
import { lineAmount, validMonth } from "@/lib/tuition-calculation";

export type BillingRow = {
  id: string; name: string; code: string | null; level: string; parentName: string; parentPhone: string; family: string;
  subjects: string[]; state: "ready" | "attention" | "invoiced"; error?: string;
  lines: { description: string; amount: number }[]; total: number; fingerprint: string;
  invoice?: { id: string; number: number; status: string };
  /** Unpaid on earlier or manual invoices / unpaid on this month's issued invoice / unused payments. */
  owing: number; dueThisMonth: number; credit: number;
};
type SetupStudent = { id: string; name: string; enrollments: { subjectId: string; startMonth: string; endMonth: string | null }[] };
type Tab = "all" | "ready" | "attention" | "invoiced";
type Group = { key: string; rows: BillingRow[]; visible: BillingRow[] };

const PAGE = 40;
const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const shiftMonth = (month: string, by: number) => { const d = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const addDays = (date: string, days: number) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const monthEnd = (month: string) => `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, "0")}`;

export function MonthlyBillingWorkspace({ rows: serverRows, month, today, focusStudent, initialTab = "all", unassigned, showBalances, canMisc, presets = [], canManageSubjects, setupPlans, setupStudents, announce }: {
  /** Ready-made extra charges from Settings → Extra charges; one click adds one to the open student's invoice. */
  presets?: { id: string; description: string; price: number }[];
  announce?: React.ReactNode;
  rows: BillingRow[]; month: string; today: string; focusStudent: string; initialTab?: Tab; unassigned: number; showBalances: boolean;
  canMisc: boolean; canManageSubjects: boolean; setupPlans: StudentSubjectPlan[]; setupStudents: SetupStudent[];
}) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const monthName = formatBillingMonth(month, today);
  const focus = serverRows.find(r => r.id === focusStudent);
  // Selection is stored as the ready students someone has unticked, so a student
  // fixed on this page joins the batch without another click.
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set(focus ? serverRows.filter(r => r.state === "ready" && r.id !== focus.id).map(r => r.id) : []));
  const [issued, setIssued] = useState<Record<string, string>>({});
  const rows = useMemo(() => serverRows.map(r => issued[r.id] && r.state !== "invoiced" ? { ...r, state: "invoiced" as const, invoice: { id: issued[r.id], number: 0, status: "SENT" } } : r), [serverRows, issued]);
  const [query, setQuery] = useState(focus?.name ?? "");
  const [level, setLevel] = useState("");
  const [tab, setTab] = useState<Tab>(initialTab);
  const [limit, setLimit] = useState(PAGE);
  const [openFamilies, setOpenFamilies] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<string | null>(null);
  const [extras, setExtras] = useState<Record<string, MiscLine[]>>({});
  const [requestedMonth, setRequestedMonth] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<MonthlyResult[] | null>(null);
  const [error, setError] = useState("");
  const [setupId, setSetupId] = useState<string | null>(null);
  const [setupDirty, setSetupDirty] = useState(false), [setupPending, setSetupPending] = useState(false);
  const setupTrigger = useRef<HTMLButtonElement>(null), issueTrigger = useRef<HTMLButtonElement>(null);
  const working = useRef(false);

  const hasExtras = Object.values(extras).some(list => list.length > 0);
  useEffect(() => {
    if (!hasExtras && !pending) return;
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [hasExtras, pending]);

  const extraTotal = (id: string) => (extras[id] ?? []).reduce((sum, e) => { try { return sum + lineAmount(e.unitPrice, e.quantity); } catch { return sum; } }, 0);
  const amountFor = (r: BillingRow) => round(r.total + extraTotal(r.id));
  const isSelected = (r: BillingRow) => r.state === "ready" && !excluded.has(r.id);
  const counts = { all: rows.length, ready: rows.filter(r => r.state === "ready").length, attention: rows.filter(r => r.state === "attention").length, invoiced: rows.filter(r => r.state === "invoiced").length };
  const readyTotal = round(rows.filter(r => r.state === "ready").reduce((s, r) => s + amountFor(r), 0));
  const selectedRows = rows.filter(isSelected);
  const selectedTotal = round(selectedRows.reduce((s, r) => s + amountFor(r), 0));
  const selectedFamilies = new Set(selectedRows.map(r => r.family)).size;
  const levels = [...new Set(rows.flatMap(r => r.level ? r.level.split(", ") : []))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const needle = query.trim().toLowerCase(), digits = query.replace(/\D/g, "");
  const matches = (r: BillingRow) => (tab === "all" || r.state === tab) && (!level || r.level.split(", ").includes(level)) &&
    (!needle || [r.name, r.code ?? "", r.parentName, ...r.subjects].some(v => v.toLowerCase().includes(needle)) || (digits.length >= 3 && r.parentPhone.replace(/\D/g, "").includes(digits)));
  const groups: Group[] = useMemo(() => {
    const byFamily = new Map<string, BillingRow[]>();
    for (const r of rows) byFamily.set(r.family, [...(byFamily.get(r.family) ?? []), r]);
    return [...byFamily.entries()].map(([key, members]) => ({ key, rows: members, visible: members.filter(matches) })).filter(g => g.visible.length);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, tab, level, needle, digits]);
  const shown = groups.slice(0, limit);
  const visibleReady = groups.flatMap(g => g.visible.filter(r => r.state === "ready"));
  const allVisibleSelected = visibleReady.length > 0 && visibleReady.every(isSelected);

  function setSelected(ids: string[], value: boolean) { setExcluded(all => { const next = new Set(all); for (const id of ids) { if (value) next.delete(id); else next.add(id); } return next; }); }
  function resetView() { setLimit(PAGE); setDetail(null); }
  function goToMonth(value: string) {
    if (!validMonth(value) || value === month || pending) return;
    if (hasExtras) { setRequestedMonth(value); return; }
    setRequestedMonth(null);
    startNavigation(() => router.push(`/invoices/monthly?month=${value}`));
  }
  function changeExtra(id: string, index: number, patch: Partial<MiscLine>) { setExtras(all => ({ ...all, [id]: (all[id] ?? []).map((e, i) => i === index ? { ...e, ...patch } : e) })); }

  async function issue() {
    if (working.current) return;
    for (const r of selectedRows) for (const e of extras[r.id] ?? []) {
      if (!e.description.trim() || !Number.isFinite(e.unitPrice) || e.unitPrice < 0 || !Number.isFinite(e.quantity) || e.quantity <= 0) { setError(`Complete the extra charge for ${r.name} (description, price and quantity) before issuing.`); return; }
    }
    working.current = true; setPending(true); setError(""); setResults(null);
    const batch = selectedRows.map(r => ({ studentId: r.id, fingerprint: r.fingerprint, extras: extras[r.id] ?? [] }));
    const done: MonthlyResult[] = [];
    setProgress({ done: 0, total: batch.length });
    try {
      for (let offset = 0; offset < batch.length; offset += 25) {
        done.push(...await issueMonthlyInvoices({ month, issueDate, dueDate, notes, students: batch.slice(offset, offset + 25) }));
        setProgress({ done: Math.min(offset + 25, batch.length), total: batch.length });
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Issuing stopped part-way. Issue again to continue; invoices already created will not be duplicated."); }
    finally {
      const createdIds = Object.fromEntries(done.filter(r => r.invoiceId).map(r => [r.studentId, r.invoiceId!]));
      setIssued(all => ({ ...all, ...createdIds }));
      setExtras(all => Object.fromEntries(Object.entries(all).filter(([id]) => !createdIds[id])));
      setResults(done); setProgress(null); setPending(false); working.current = false;
      router.refresh();
    }
  }

  const setupStudent = setupStudents.find(s => s.id === setupId);
  const created = results?.filter(r => r.invoiceId && !r.existing).length ?? 0;
  const failed = results?.filter(r => r.error) ?? [];

  const monthPicker = <div className="bill-month-picker">
    <button type="button" className="ops-button-secondary" aria-label="Previous month" disabled={pending || navigating} onClick={() => goToMonth(shiftMonth(month, -1))}>‹</button>
    <MonthYearPicker label="Billing month" value={month} required disabled={pending || navigating} onChange={goToMonth} />
    <button type="button" className="ops-button-secondary" aria-label="Next month" disabled={pending || navigating} onClick={() => goToMonth(shiftMonth(month, 1))}>›</button>
    {navigating && <span role="status" className="text-sm text-muted">Loading…</span>}
  </div>;

  return <><PageHeader wide title="Monthly billing" subtitle="Check this month's fees, fix anything flagged, then issue the invoices." actions={monthPicker} />
  <div className="ops-page bill-workspace space-y-5" aria-busy={pending || navigating}>
    {requestedMonth && <div role="alert" className="ops-banner" data-tone="warning"><span>Switch to {formatBillingMonth(requestedMonth, today)}? The extra charges you added here will be discarded.</span>
      <span className="flex gap-2 ml-auto"><button type="button" className="ops-button-secondary" onClick={() => setRequestedMonth(null)}>Stay here</button><button type="button" className="ops-button-secondary" onClick={() => { setExtras({}); const value = requestedMonth; setRequestedMonth(null); startNavigation(() => router.push(`/invoices/monthly?month=${value}`)); }}>Discard and switch</button></span></div>}

    {results && !confirming && <div role="status" className="ops-banner" data-tone={failed.length ? "warning" : "info"}>
      <strong>{created} invoice{created === 1 ? "" : "s"} issued for {monthName}.</strong>{failed.length > 0 && <span>{failed.length} could not be issued; they stay selected below.</span>}
      <span className="flex gap-4 ml-auto"><Link className="ops-link" href="/invoices">View documents</Link>{showBalances && <Link className="ops-link" href="/counter">Take payments at the Counter</Link>}<button type="button" className="ops-link" onClick={() => setResults(null)}>Dismiss</button></span></div>}

    {announce}

    {/* Status counts double as the filter */}
    <nav className="bill-summary" aria-label="Billing status">
      {([["all", "All students", counts.all, ""], ["ready", "Ready to invoice", counts.ready, formatRM(readyTotal)], ["attention", "Needs fixing", counts.attention, counts.attention ? "Fix before issuing" : "Nothing to fix"], ["invoiced", "Already invoiced", counts.invoiced, ""]] as const).map(([key, label, count, note]) =>
        <button key={key} type="button" aria-pressed={tab === key} data-tone={key === "attention" && count ? "warning" : undefined} onClick={() => { setTab(key); resetView(); }}>
          <span>{label}</span><strong>{count}</strong>{note && <small>{note}</small>}
        </button>)}
    </nav>

    <section className="ops-card bill-list">
      <div className="bill-toolbar">
        <label className="bill-search"><span className="sr-only">Search</span><input type="search" value={query} placeholder="Search student, parent, phone or subject" onChange={e => { setQuery(e.target.value); resetView(); }} className="ops-field" /></label>
        {levels.length > 1 && <label><span className="sr-only">School level</span><select value={level} onChange={e => { setLevel(e.target.value); resetView(); }} className="ops-field"><option value="">All school levels</option>{levels.map(l => <option key={l}>{l}</option>)}</select></label>}
        {unassigned > 0 && <Link href="/students" className="bill-toolbar-note">{unassigned} active student{unassigned === 1 ? " has" : "s have"} no subjects and won’t be billed</Link>}
      </div>

      <div className="bill-row bill-head" data-balances={showBalances} aria-hidden={!visibleReady.length}>
        <span className="bill-check"><input type="checkbox" aria-label="Select every ready student in this list" checked={allVisibleSelected} disabled={pending || !visibleReady.length} onChange={e => setSelected(visibleReady.map(r => r.id), e.target.checked)} /></span>
        <span className="bill-who">Student</span><span className="bill-subjects">Subjects this month</span><span className="bill-amount">This month</span>
        {showBalances && <span className="bill-balance">Balance after invoice</span>}<span className="bill-status">Status</span>
      </div>

      {shown.map(group => {
        const family = group.rows.length > 1;
        const open = !family || openFamilies.has(group.key) || needle.length > 0 || tab !== "all";
        const ready = group.rows.filter(r => r.state === "ready");
        const picked = ready.filter(isSelected).length;
        return <Fragment key={group.key}>
          {family && <div className="bill-row bill-family" data-balances={showBalances} data-selected={picked > 0}>
            <span className="bill-check"><input type="checkbox" aria-label={`Select all of ${group.rows[0].parentName}'s children`} checked={ready.length > 0 && picked === ready.length} ref={el => { if (el) el.indeterminate = picked > 0 && picked < ready.length; }} disabled={pending || !ready.length} onChange={e => setSelected(ready.map(r => r.id), e.target.checked)} /></span>
            <span className="bill-who"><button type="button" className="bill-expand" aria-expanded={open} onClick={() => setOpenFamilies(all => { const next = new Set(all); if (next.has(group.key)) next.delete(group.key); else next.add(group.key); return next; })}>
              <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-muted" style={{ transform: open ? "rotate(90deg)" : undefined, transition: "transform .15s" }}><polyline points="9 6 15 12 9 18" /></svg><span><span><strong>{group.rows[0].parentName || "Family"}</strong></span><small>{group.rows.length} children · <span className="ops-phone">{group.rows[0].parentPhone}</span></small></span></button></span>
            <span className="bill-subjects text-muted" style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" }} title={group.rows.map(r => r.name).join(", ")}>{group.rows.map(r => r.name).join(", ")}</span>
            <span className="bill-amount">{ready.length ? formatRM(round(ready.reduce((s, r) => s + amountFor(r), 0))) : "—"}</span>
            {showBalances && <span className="bill-balance"><Balance rows={group.rows} amountFor={amountFor} /></span>}
            <span className="bill-status"><FamilyState rows={group.rows} /></span>
          </div>}
          {open && group.visible.map(r => <Fragment key={r.id}>
            <div className="bill-row" data-balances={showBalances} data-child={family || undefined} data-selected={isSelected(r)}>
              <span className="bill-check"><input type="checkbox" aria-label={`Include ${r.name}`} checked={isSelected(r)} disabled={pending || r.state !== "ready"} onChange={e => setSelected([r.id], e.target.checked)} /></span>
              <span className="bill-who"><Link href={`/students/${r.id}`} className="font-medium hover:text-brand-dark">{r.name}</Link>
                <small>{[r.code, r.level].filter(Boolean).join(" · ")}{!family && <>{(r.code || r.level) && " · "}{r.parentName}{r.parentName && r.parentPhone && " · "}<span className="ops-phone">{r.parentPhone}</span></>}</small></span>
              <span className="bill-subjects">{r.subjects.join(" · ") || <span className="text-muted">No subjects this month</span>}{(extras[r.id]?.length ?? 0) > 0 && <small className="text-brand-dark">+ {extras[r.id].length} extra charge{extras[r.id].length === 1 ? "" : "s"}</small>}</span>
              <span className="bill-amount">{r.state === "ready" ? formatRM(amountFor(r)) : "—"}</span>
              {showBalances && <span className="bill-balance"><Balance rows={[r]} amountFor={amountFor} /></span>}
              <span className="bill-status">
                {r.state === "ready" && <><span className="ops-pill" data-tone="success">Ready</span><button type="button" className="ops-link text-xs" aria-expanded={detail === r.id} onClick={() => setDetail(detail === r.id ? null : r.id)}>{detail === r.id ? "Hide details" : canMisc ? "Details / add charge" : "Details"}</button></>}
                {r.state === "invoiced" && <><span className="ops-pill">Invoiced</span><Link className="ops-link text-xs" href={`/invoices/${r.invoice!.id}`}>{r.invoice!.number ? `Open #${r.invoice!.number}` : "Open invoice"}</Link></>}
                {r.state === "attention" && <span className="bill-problem"><span className="ops-pill" data-tone="warning">Needs fixing</span><small>{r.error}</small>
                  {/No fee set|switched off/.test(r.error ?? "") && canManageSubjects ? <Link className="ops-link text-xs" href="/settings/subject-fees">Set the fee</Link> : canManageSubjects ? <button type="button" className="ops-link text-xs" disabled={pending} onClick={e => { setupTrigger.current = e.currentTarget; setSetupDirty(false); setSetupPending(false); setSetupId(r.id); }}>Fix subjects</button> : <Link className="ops-link text-xs" href={`/students/${r.id}`}>Open student</Link>}</span>}
              </span>
            </div>
            {detail === r.id && r.state === "ready" && <div className="bill-detail">
              <dl>{r.lines.map((l, i) => <div key={i}><dt>{l.description}</dt><dd>{formatRM(l.amount)}</dd></div>)}</dl>
              {(extras[r.id] ?? []).map((e, i) => <div key={i} className="bill-extra">
                <label className="ops-label">Extra charge<input className="ops-field" value={e.description} maxLength={500} placeholder="e.g. Workbook" disabled={pending} onChange={ev => changeExtra(r.id, i, { description: ev.target.value })} /></label>
                <label className="ops-label">Price (RM)<input className="ops-field" type="number" min="0" step="0.01" value={e.unitPrice} disabled={pending} onChange={ev => changeExtra(r.id, i, { unitPrice: Number(ev.target.value) })} /></label>
                <label className="ops-label">Qty<input className="ops-field" type="number" min="0.01" step="0.01" value={e.quantity} disabled={pending} onChange={ev => changeExtra(r.id, i, { quantity: Number(ev.target.value) })} /></label>
                <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => setExtras(all => ({ ...all, [r.id]: all[r.id].filter((_, index) => index !== i) }))}>Remove</button>
              </div>)}
              {canMisc && presets.length > 0 && <div className="bill-presets" role="group" aria-label={`Add an extra charge for ${r.name}`}>
                <span className="ops-note">Add an extra charge:</span>
                {presets.map(p => <button key={p.id} type="button" className="ops-button-secondary" disabled={pending} onClick={() => setExtras(all => ({ ...all, [r.id]: [...(all[r.id] ?? []), { description: p.description, unitPrice: p.price, quantity: 1 }] }))}>+ {p.description} · {formatRM(p.price)}</button>)}
              </div>}
              <div className="bill-detail-foot">{canMisc && <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => setExtras(all => ({ ...all, [r.id]: [...(all[r.id] ?? []), { description: "", unitPrice: 0, quantity: 1 }] }))}>{presets.length ? "+ Other charge" : "+ Add extra charge"}</button>}
                <strong>Invoice total {formatRM(amountFor(r))}</strong></div>
            </div>}
          </Fragment>)}
        </Fragment>;
      })}

      {!groups.length && <p className="ops-empty">{rows.length ? "No students match this search or filter." : `No students are enrolled for ${monthName}. Add subjects to a student to bill them.`}</p>}
      {groups.length > limit && <div className="bill-more"><button type="button" className="ops-button-secondary" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, groups.length - limit)} more</button><span>Showing {limit} of {groups.length}</span></div>}

      <div className="bill-actionbar">
        <div><strong>{selectedRows.length ? `${selectedRows.length} invoice${selectedRows.length === 1 ? "" : "s"} selected · ${formatRM(selectedTotal)}` : counts.ready ? "No students selected" : "Nothing left to invoice"}</strong>
          <small>{selectedRows.length ? `${selectedFamilies} famil${selectedFamilies === 1 ? "y" : "ies"} · untick anyone you want to hold back` : counts.ready ? "Tick the students to invoice" : counts.attention ? "Fix the flagged students to invoice them" : `${monthName} is done`}</small></div>
        <div className="flex flex-wrap gap-2">
          {excluded.size > 0 && counts.ready > 0 && <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => setExcluded(new Set())}>Select all ready</button>}
          {selectedRows.length > 0 && <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => setSelected(rows.filter(r => r.state === "ready").map(r => r.id), false)}>Clear</button>}
          <button ref={issueTrigger} type="button" className="ops-button-primary" disabled={pending || navigating || !selectedRows.length} onClick={() => { setError(""); setResults(null); setConfirming(true); }}>Issue {selectedRows.length || ""} invoice{selectedRows.length === 1 ? "" : "s"}…</button>
        </div>
      </div>
    </section>

    {/* One confirmation step: dates and note live here, not on the page */}
    <ContextEditor open={confirming} title={results ? "Invoices issued" : `Issue ${selectedRows.length} invoice${selectedRows.length === 1 ? "" : "s"}`} description={monthName} pending={pending} returnFocus={issueTrigger} onRequestClose={() => setConfirming(false)}>
      {results ? <div className="space-y-4">
        <p className="ops-banner" data-tone={failed.length ? "warning" : "info"}><strong>{created} invoice{created === 1 ? "" : "s"} issued.</strong>{results.filter(r => r.existing).length > 0 && ` ${results.filter(r => r.existing).length} already existed and were not duplicated.`}</p>
        {failed.length > 0 && <div className="space-y-2"><p className="text-sm font-medium">Not issued</p>{failed.map(r => <p key={r.studentId} className="text-sm"><strong>{rows.find(x => x.id === r.studentId)?.name}</strong>: <span className="text-danger">{r.error}</span></p>)}</div>}
        {error && <p role="alert" className="ops-error">{error}</p>}
        <div className="flex flex-wrap gap-2"><button type="button" className="ops-button-primary" onClick={() => setConfirming(false)}>Done</button><Link className="ops-button-secondary" href="/invoices">View documents</Link></div>
      </div> : <div className="space-y-5">
        <dl className="bill-confirm-facts">
          <div><dt>Invoices</dt><dd>{selectedRows.length}</dd></div>
          <div><dt>Families</dt><dd>{selectedFamilies}</dd></div>
          <div><dt>Total fees</dt><dd>{formatRM(selectedTotal)}</dd></div>
        </dl>
        {showBalances && <p className="ops-note">Credit a student already has is used automatically, starting with the oldest unpaid invoice.</p>}
        <div className="ops-form-grid">
          <label className="ops-label">Issue date<DatePicker label="Issue date" value={issueDate} onChange={setIssueDate} required disabled={pending} /></label>
          <div className="ops-label">Due date (optional)<DatePicker label="Due date" value={dueDate} onChange={setDueDate} disabled={pending} />
            <span className="bill-quick">{([["None", ""], ["7 days", addDays(issueDate, 7)], ["14 days", addDays(issueDate, 14)], ["End of month", monthEnd(month)]] as const).map(([label, value]) =>
              <button key={label} type="button" aria-pressed={dueDate === value} disabled={pending} onClick={() => setDueDate(value)}>{label}</button>)}</span></div>
        </div>
        <label className="ops-label">Note printed on every invoice (optional)<input className="ops-field" value={notes} maxLength={2000} disabled={pending} placeholder="e.g. Please pay by bank transfer to …" onChange={e => setNotes(e.target.value)} /></label>
        {dueDate && dueDate < issueDate && <p role="alert" className="ops-error">The due date can’t be before the issue date.</p>}
        {error && <p role="alert" className="ops-error">{error}</p>}
        {progress && <div role="status" className="space-y-2"><div className="bill-progress"><span style={{ width: `${Math.round(progress.done / Math.max(1, progress.total) * 100)}%` }} /></div><p className="text-sm text-muted">Issuing {progress.done} of {progress.total}… keep this window open.</p></div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ops-button-primary" disabled={pending || !issueDate || !selectedRows.length || Boolean(dueDate && dueDate < issueDate)} onClick={() => void issue()}>{pending ? "Issuing…" : `Issue ${selectedRows.length} invoice${selectedRows.length === 1 ? "" : "s"} · ${formatRM(selectedTotal)}`}</button>
          <button type="button" className="ops-button-secondary" disabled={pending} onClick={() => setConfirming(false)}>Back to the list</button>
        </div>
      </div>}
    </ContextEditor>

    <ContextEditor open={Boolean(setupStudent) && canManageSubjects} title={`Fix subjects · ${setupStudent?.name ?? "student"}`} description={`Correct this student's subjects for ${monthName}. The list updates when you save.`}
      dirty={setupDirty} pending={setupPending} returnFocus={setupTrigger} onRequestClose={() => setSetupId(null)}>
      {setupStudent && <div onChangeCapture={() => setSetupDirty(true)} className="space-y-4">
        {rows.find(r => r.id === setupStudent.id)?.error && <p className="ops-banner" data-tone="warning">{rows.find(r => r.id === setupStudent.id)?.error}</p>}
        <StudentSubjectPicker key={`${setupStudent.id}:${month}`} studentId={setupStudent.id} plans={setupPlans} month={month} existing={setupStudent.enrollments} active externalLinks onPendingChange={setSetupPending}
          onSaved={() => { setSetupDirty(false); setSetupPending(false); setSetupId(null); router.refresh(); }} />
        <Link className="ops-link text-sm" target="_blank" rel="noopener noreferrer" href={`/students/${setupStudent.id}?tab=subjects&month=${month}`}>Open the full student record (new tab)</Link>
      </div>}
    </ContextEditor>
  </div></>;
}

function Balance({ rows, amountFor }: { rows: BillingRow[]; amountFor: (r: BillingRow) => number }) {
  const before = round(rows.reduce((s, r) => s + r.owing - r.credit, 0));
  const after = round(before + rows.reduce((s, r) => s + (r.state === "ready" ? amountFor(r) : r.state === "invoiced" ? r.dueThisMonth : 0), 0));
  const label = (v: number) => v > 0 ? `${formatRM(v)} to pay` : v < 0 ? `${formatRM(-v)} credit` : "Nothing owed";
  return <>{label(after)}{before !== 0 && <small className={before > 0 ? "text-warning" : "text-success"}>{before > 0 ? `incl. ${formatRM(before)} unpaid before` : `after ${formatRM(-before)} credit`}</small>}</>;
}

function FamilyState({ rows }: { rows: BillingRow[] }) {
  const n = (state: BillingRow["state"]) => rows.filter(r => r.state === state).length;
  return <span className="bill-family-state">{n("ready") > 0 && <span className="ops-pill" data-tone="success">{n("ready")} ready</span>}{n("attention") > 0 && <span className="ops-pill" data-tone="warning">{n("attention")} to fix</span>}{n("invoiced") > 0 && <span className="ops-pill">{n("invoiced")} invoiced</span>}</span>;
}
