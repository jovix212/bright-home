import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { createStudent } from "@/app/actions/students";
import { StudentForm } from "../StudentForm";

export default async function NewStudentPage() {
  await requirePermission("student.create");
  return (
    <>
      <PageHeader title="Add student" subtitle="Add a new student to your roster." />
      <div className="p-8">
        <StudentForm action={createStudent} submitLabel="Create student" />
      </div>
    </>
  );
}
