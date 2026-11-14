import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { featureDisabledResponse } from "@/config/feature-guards";
import { spreadsheetText } from "@/lib/spreadsheet";
import { parseStudentFilters, studentWhere } from "@/lib/student-filters";
import { STATUS_LABELS, MARKETING_LABELS, GENDER_LABELS, type StudentStatus, type MarketingStatus } from "@/lib/student-lifecycle";
import { invoiceBalance, currentMonth, roundMoney } from "@/lib/teacher-calculation";
import { studentBillingScope } from "@/lib/billing-access";

/** Full filtered export: every matching row, the same filters as the Students screen. */
export async function GET(req: NextRequest) {
  const off = featureDisabledResponse("students");
  if (off) return off;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!(await hasPermission(user, "data.export"))) return new NextResponse("Forbidden", { status: 403 });

  const { searchParams } = new URL(req.url);
  const filters = parseStudentFilters(searchParams);
  const month = currentMonth();
  const where = { AND: [studentWhere(filters, month), await studentBillingScope(user)] };
  const families = searchParams.get("view") === "families";

  const students = await prisma.student.findMany({
    where, orderBy: families ? [{ parentName: "asc" }, { birthYear: "asc" }] : [{ active: "desc" }, { name: "asc" }],
    include: {
      contacts: { orderBy: { createdAt: "asc" }, select: { name: true, relation: true, phone: true } },
      invoices: { where: { status: { not: "DRAFT" } }, select: { status: true, items: { select: { amount: true } }, allocations: { select: { amount: true } } } },
      enrollments: { where: { startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] }, select: { feePlan: { select: { level: true, subject: { select: { name: true } } } } } },
    },
  });
  const t = spreadsheetText;
  const status = (s: string) => STATUS_LABELS[s as StudentStatus] ?? s;
  const marketing = (s: string) => MARKETING_LABELS[s as MarketingStatus] ?? s;
  const others = (s: { contacts: { name: string; relation: string; phone: string }[] }) => t(s.contacts.map(c => [c.phone, [c.name, c.relation].filter(Boolean).join(", ")].filter(Boolean).join(" ")).join("; "));

  const wb = XLSX.utils.book_new();
  if (families) {
    const rows = students.map(s => ({
      "Parent name": t(s.parentName), "Parent mobile": t(s.parentPhone), "Other mobiles": others(s), Email: t(s.parentEmail), Telegram: t(s.parentTelegram),
      "Child name": t(s.name), "Student ID": t(s.studentCode), "Birth year": s.birthYear ?? "", "Standard / form": t(s.schoolLevel),
      Status: status(s.status), "Marketing permission": marketing(s.marketingStatus),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [22, 16, 30, 24, 16, 24, 10, 10, 14, 18, 20].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, "Parents");
  } else {
    const rows = students.map(s => {
      const totals = s.invoices.reduce((acc, inv) => { const b = invoiceBalance(inv); return { billed: acc.billed + b.total, paid: acc.paid + b.paid, due: acc.due + b.due }; }, { billed: 0, paid: 0, due: 0 });
      return {
        "Student ID": t(s.studentCode), Student: t(s.name), "Chinese name": t(s.chineseName), "Birth year": s.birthYear ?? "", "Date of birth": t(s.dateOfBirth),
        Gender: s.gender ? GENDER_LABELS[s.gender] ?? s.gender : "", School: t(s.school), "Standard / form": t(s.schoolLevel),
        "Current subjects": t([...new Set(s.enrollments.map(e => `${e.feePlan.subject.name} (${e.feePlan.level})`))].join(", ")),
        Status: status(s.status), Registered: t(s.registeredOn),
        Parent: t(s.parentName), Mobile: t(s.parentPhone), "Other mobiles": others(s), Email: t(s.parentEmail), Telegram: t(s.parentTelegram), Address: t(s.address),
        "Marketing permission": marketing(s.marketingStatus),
        "Billed (RM)": roundMoney(totals.billed), "Paid (RM)": roundMoney(totals.paid), "Outstanding (RM)": roundMoney(totals.due),
        Notes: t(s.notes),
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [10, 24, 14, 10, 12, 8, 24, 14, 36, 16, 12, 22, 16, 30, 24, 16, 30, 20, 12, 12, 14, 30].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, "Students");
  }
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const org = await getOrgSettingsWithoutLogo();
  const prefix = (appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Students").slice(0, 40);
  const label = [filters.status, filters.birthYear, filters.level].filter(Boolean).join("_").replace(/[^\w.-]+/g, "_") || "All";
  return new NextResponse(buf, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="${prefix}_${families ? "Parents" : "Students"}_${label}.xlsx"`,
  } });
}
