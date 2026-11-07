import { prisma } from "@/lib/db";
import { addStudentRemark } from "@/app/actions/students";
import { isNewRemark } from "@/lib/remarks";
import { RemarkForm } from "./RemarkForm";
import { MarkRemarksRead } from "./MarkRemarksRead";

/** The remark list and composer. Teachers only ever see TEAM remarks. */
export async function RemarksThread({ studentId, staff, viewerId, readAt }: { studentId: string; staff: boolean; viewerId: string; readAt: Date | null }) {
  const remarks = await prisma.studentRemark.findMany({ where: { studentId, ...(staff ? {} : { audience: "TEAM" }) }, orderBy: { createdAt: "desc" }, take: 200 });
  const fresh = new Set(remarks.filter(r => isNewRemark(r, viewerId, readAt)).map(r => r.id));
  return <div className="ops-split">
    {fresh.size > 0 && <MarkRemarksRead studentId={studentId} seenAt={new Date().toISOString()} />}
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">Remarks<span className="ops-note">{fresh.size ? `${fresh.size} new since you last looked` : "Newest first"}</span></h2>
      {remarks.length ? <ol className="divide-y divide-border">{remarks.map(r => <li key={r.id} className="remark-item px-5 py-4" data-new={fresh.has(r.id) || undefined}>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">{fresh.has(r.id) && <span className="ops-pill" data-tone="info">New</span>}<span className="font-medium text-foreground">{r.authorName}</span>
          <span className="ops-pill" data-tone={r.authorRole === "TEACHER" ? "brand" : undefined}>{r.authorRole === "TEACHER" ? "Teacher" : "Staff"}</span>
          {r.audience === "STAFF" && <span className="ops-pill" data-tone="warning">Staff only</span>}
          <span className="whitespace-nowrap">{r.createdAt.toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).replace("Sept", "Sep")}</span></div>
        <p className="mt-2 whitespace-pre-wrap text-sm">{r.body}</p></li>)}</ol>
        : <p className="ops-empty">No remarks yet. Teachers and staff can leave notes for each other here.</p>}
    </section>
    <section className="ops-card p-5"><RemarkForm studentId={studentId} staff={staff} action={addStudentRemark} /></section>
  </div>;
}
