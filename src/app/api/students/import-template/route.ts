import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { IMPORT_COLUMNS, IMPORT_EXAMPLE } from "@/lib/student-import";
import { STATUS_LABELS, MARKETING_LABELS } from "@/lib/student-lifecycle";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!(await hasPermission(user, "student.import"))) return new NextResponse("Forbidden", { status: 403 });
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([[...IMPORT_COLUMNS], IMPORT_EXAMPLE]);
  ws["!cols"] = IMPORT_COLUMNS.map(c => ({ wch: Math.max(12, c.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  const guide = XLSX.utils.aoa_to_sheet([
    ["Column", "Required?", "How to fill it"],
    ["Student name", "Required", "Full name as used by the centre."],
    ["Birth year", "Recommended", "Four digits, e.g. 2013. Leave blank only if truly unknown."],
    ["Date of birth", "Optional", "YYYY-MM-DD or DD/MM/YYYY. Birth year is taken from it."],
    ["Parent mobile", "Required", "Children with the same mobile are grouped as one family."],
    ["Registration date", "Optional", "YYYY-MM-DD. Blank uses the import date."],
    ["Status", "Optional", `One of: ${Object.values(STATUS_LABELS).join(", ")}. Blank = Active.`],
    ["Marketing permission", "Optional", `One of: ${Object.values(MARKETING_LABELS).join(", ")}. Blank = Marketing not allowed.`],
    ["", "", "Delete the example row before importing. Subjects, fees and payment history are set up in the system after import."],
  ]);
  guide["!cols"] = [{ wch: 22 }, { wch: 14 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, guide, "How to fill");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new NextResponse(buf, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": 'attachment; filename="Student_import_template.xlsx"',
  } });
}
