import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { PageHeader } from "@/components/PageHeader";
import { RemarksThread } from "@/components/students/RemarksThread";
import { lastRemarkRead, teacherCanUseRemarks } from "@/lib/remarks";

/** Remarks for teachers who teach a student but don't open the full student
 *  record. Shows the name, form and TEAM remarks only: no contacts or money. */
export default async function StudentRemarksPage({ params }: { params: Promise<{ id: string }> }) {
  if (!FEATURES.students) notFound();
  const { id } = await params;
  const user = await requireUser();
  if (user.role !== "TEACHER") redirect(`/students/${encodeURIComponent(id)}?tab=remarks`);
  if (!(await teacherCanUseRemarks(user.id, id))) notFound();
  const [student, readAt] = await Promise.all([
    prisma.student.findUnique({ where: { id }, select: { name: true, schoolLevel: true, studentCode: true } }),
    lastRemarkRead(user.id, id),
  ]);
  if (!student) notFound();
  return <>
    <PageHeader wide title={student.name} subtitle={[student.studentCode, student.schoolLevel, "Remarks shared between you and the office"].filter(Boolean).join(" · ")} actions={<Link className="ops-button-secondary" href="/">Back to Today</Link>} />
    <div className="ops-page"><RemarksThread studentId={id} staff={false} viewerId={user.id} readAt={readAt} /></div>
  </>;
}
