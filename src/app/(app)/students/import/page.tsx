import Link from "next/link";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { PageHeader } from "@/components/PageHeader";
import { previewStudentImport, commitStudentImport } from "@/app/actions/student-import";
import { ImportForm } from "./ImportForm";

export default async function StudentImportPage() {
  requireFeature("students");
  await requirePermission("student.import");
  return <>
    <PageHeader wide title="Import students" subtitle="Bring existing student and parent records in from Excel. Subjects, fees and payments are set up afterwards in the system."
      actions={<Link className="ops-button-secondary" href="/students">Back to students</Link>} />
    <div className="ops-page"><ImportForm preview={previewStudentImport} commit={commitStudentImport} /></div>
  </>;
}
