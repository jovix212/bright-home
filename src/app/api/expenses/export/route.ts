import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { featureDisabledResponse } from "@/config/feature-guards";
import { isValidDateInput, parseDateRange } from "@/lib/date-range";
import { spreadsheetText } from "@/lib/spreadsheet";

export async function GET(req: NextRequest) {
  const off = featureDisabledResponse("expenses");
  if (off) return off;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  // A spreadsheet is the whole dataset in one file — gate it like any other
  // bulk read, not just behind "is signed in".
  if (!(await hasPermission(user, "data.export"))) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const q = (searchParams.get("q") ?? "").trim();
  if ((from && !isValidDateInput(from)) || (to && !isValidDateInput(to)) || (from && to && from > to)) {
    return new NextResponse("Invalid date range", { status: 400 });
  }

  // Must mirror the filter on the expenses page exactly — an export that
  // silently returns more rows than the screen shows is worse than no export.
  const where: Prisma.ExpenseWhereInput = {};
  const dateFilter = parseDateRange(from, to);
  if (dateFilter) where.date = dateFilter;
  if (q) {
    where.OR = [
      { vendor: { contains: q, mode: "insensitive" } },
      { category: { contains: q, mode: "insensitive" } },
    ];
  }

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: { date: "asc" },
  });

  // Resolve creator names
  const userIds = [...new Set(expenses.flatMap((e) => [e.createdById, e.updatedById]).filter(Boolean) as string[])];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.name]));

  // Build rows
  const rows = expenses.map((e) => ({
    Date: new Date(e.date).toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" }).replace("Sept", "Sep"),
    Vendor: spreadsheetText(e.vendor),
    Category: spreadsheetText(e.category),
    Description: spreadsheetText(e.description),
    Amount: e.amount,
    "Payment Method": spreadsheetText(e.paymentMethod),
    Type: e.isOneTime ? "One-time" : "Recurring",
    Notes: spreadsheetText(e.notes),
    "Recorded By": spreadsheetText(e.createdById ? userMap[e.createdById] : ""),
  }));

  // Summary row
  const total = expenses.reduce((s, e) => s + e.amount, 0);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  // Column widths
  ws["!cols"] = [
    { wch: 14 }, // Date
    { wch: 20 }, // Vendor
    { wch: 18 }, // Category
    { wch: 30 }, // Description
    { wch: 12 }, // Amount
    { wch: 16 }, // Payment Method
    { wch: 12 }, // Type
    { wch: 30 }, // Notes
    { wch: 16 }, // Recorded By
  ];

  // Append total row
  const totalRowIdx = rows.length + 1; // 1-indexed, header is row 1
  XLSX.utils.sheet_add_aoa(ws, [["", "", "", "TOTAL", total, "", "", "", ""]], {
    origin: { r: totalRowIdx, c: 0 },
  });

  XLSX.utils.book_append_sheet(wb, ws, "Expenses");

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  // Sanitize: the label lands in the Content-Disposition header.
  const label = (searchParams.get("label") || "All").replace(/[^\w.-]+/g, "_");
  // Filename follows this instance's own branding, not a hardcoded client name.
  const org = await getOrgSettingsWithoutLogo();
  const prefix = (appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Expenses").slice(0, 40);
  const filename = `${prefix}_Expenses_${label}.xlsx`;

  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
