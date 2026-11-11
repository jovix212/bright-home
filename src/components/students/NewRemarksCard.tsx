import Link from "next/link";
import type { UnreadRemark } from "@/lib/remarks";

const when = (d: Date) => d.toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).replace("Sept", "Sep");

/** Newest unread remarks; opening one marks that student's remarks as read. */
export function NewRemarksCard({ remarks, className = "", teacher = false }: { remarks: UnreadRemark[]; className?: string; teacher?: boolean }) {
  if (!remarks.length) return null;
  return <section className={`ops-card ${className}`} id="new-remarks" aria-labelledby="new-remarks-title">
    <div className="settle-card-head"><h2 id="new-remarks-title">New remarks</h2><small>{remarks.length === 6 ? "6 latest" : `${remarks.length} unread`}</small></div>
    <ul className="settle-card-body settle-remarks">{remarks.map(r => <li key={r.id}>
      <span className="text-sm"><Link className="font-medium hover:text-brand-dark" href={teacher ? `/students/${r.studentId}/remarks` : `/students/${r.studentId}?tab=remarks`}>{r.studentName}</Link> <span className="text-muted">· {r.authorName}{r.authorRole === "TEACHER" ? " (teacher)" : ""} · <span className="whitespace-nowrap">{when(r.createdAt)}</span></span></span>
      <p>{r.body}</p>
    </li>)}</ul>
  </section>;
}
