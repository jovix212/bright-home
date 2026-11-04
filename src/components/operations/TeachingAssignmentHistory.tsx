"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { endTeachingAssignmentInPlace } from "@/app/actions/teachers";
import { ContextEditor } from "./ContextEditor";
import { ContextActionForm } from "./ContextActionForm";

type HistoryRow = { id: string; student: string; subject: string; level: string; startMonth: string; endMonth: string | null };
export function TeachingAssignmentHistory({ rows }: { rows: HistoryRow[] }) {
  const router = useRouter(), trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [page, setPage] = useState(1);
  const [editing, setEditing] = useState<HistoryRow | null>(null), [dirty, setDirty] = useState(false), [pending, setPending] = useState(false), [notice, setNotice] = useState("");
  const search = query.trim().toLowerCase();
  const matches = rows.filter(row => !search || `${row.student} ${row.subject} ${row.level}`.toLowerCase().includes(search)).sort((a, b) => b.startMonth.localeCompare(a.startMonth) || a.student.localeCompare(b.student) || a.subject.localeCompare(b.subject) || a.level.localeCompare(b.level) || a.id.localeCompare(b.id));
  const pages = Math.max(1, Math.ceil(matches.length / 10)), currentPage = Math.min(page, pages), visible = matches.slice((currentPage - 1) * 10, currentPage * 10);

  return <>
    <details className="ops-card p-5" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="text-sm cursor-pointer">Current and past teaching assignments · {rows.length}</summary>
      {open && <div className="space-y-4 pt-4">
        {rows.length > 0 && <label className="ops-label max-w-sm">Find assignment<input className="ops-field" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} placeholder="Student, subject or form" /></label>}
        <p className="ops-note" role="status">{matches.length ? `${matches.length} matching · Page ${currentPage} of ${pages} · 10 records per page` : rows.length ? "No assignments match this search." : "No teaching assignments recorded."}</p>
        {notice && <p role="status" className="ops-note">{notice}</p>}
        <ul className="divide-y divide-border">{visible.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1"><p className="text-sm font-medium break-words">{row.student}</p><p className="ops-note mt-1 break-words">{row.subject} · {row.level}</p><p className="ops-note mt-1">Teaching from {row.startMonth}{row.endMonth ? ` · Ending before ${row.endMonth}` : " · No end month"}</p></div>
          <button type="button" className="ops-button-secondary" aria-label={`Change end month for ${row.student}, ${row.subject}, ${row.level}, from ${row.startMonth}`} onClick={event => {
            trigger.current = event.currentTarget; setDirty(false); setPending(false); setEditing({ ...row });
          }}>Change end month</button>
        </li>)}</ul>
        {matches.length > 0 && <nav aria-label="Assignment history pages" className="flex flex-wrap gap-2">
          <button type="button" className="ops-button-secondary" disabled={currentPage === 1} onClick={() => setPage(1)}>First</button>
          <button type="button" className="ops-button-secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button>
          <button type="button" className="ops-button-secondary" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</button>
          <button type="button" className="ops-button-secondary" disabled={currentPage === pages} onClick={() => setPage(pages)}>Last</button>
        </nav>}
      </div>}
    </details>
    <ContextEditor open={Boolean(editing)} title="End teaching assignment" description={editing ? `${editing.student} · ${editing.subject} · ${editing.level}` : undefined} returnFocus={trigger} dirty={dirty} pending={pending} layout="form" onRequestClose={() => setEditing(null)}>
      {editing && <ContextActionForm action={endTeachingAssignmentInPlace} editorLayout submit="Save end month" onDirtyChange={setDirty} onPendingChange={setPending} onSuccess={() => {
        setNotice(`End month saved for ${editing.student}. This assignment remains in teaching history.`);
        setDirty(false); setPending(false); setEditing(null); router.refresh();
      }}>{() => <>
        <input type="hidden" name="id" value={editing.id} />
        <p className="ops-note">Teaching started in {editing.startMonth}.{editing.endMonth ? ` Currently ending before ${editing.endMonth}.` : " No end month is recorded."}</p>
        <label className="ops-label">First month no longer taught<MonthYearPicker label="Assignment end month" name="endMonth" defaultValue={editing.endMonth ?? ""} required /></label>
        <p className="ops-note">The end month is not included. Earlier teaching history and approved earnings remain protected. This does not change sign-in access or billing permissions.</p>
      </>}</ContextActionForm>}
    </ContextEditor>
  </>;
}
