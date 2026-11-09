import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { isValidDateInput, parseDateRange } from "@/lib/date-range";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { outreachStatusLabel, OUTREACH_STATUSES, type OutreachStatus } from "@/lib/outreach";
import { featureDisabledResponse } from "@/config/feature-guards";
import { spreadsheetText } from "@/lib/spreadsheet";

export async function GET(request: NextRequest) {
  const disabled = featureDisabledResponse("outreach");
  if (disabled) return disabled;

  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const [canView, canExport] = await Promise.all([
    hasPermission(user, "outreach.view"),
    hasPermission(user, "data.export"),
  ]);
  if (!canView || !canExport) return new NextResponse("Forbidden", { status: 403 });

  const { searchParams } = new URL(request.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const query = (searchParams.get("q") ?? "").trim();
  const statusParam = searchParams.get("status") ?? "";
  if ((from && !isValidDateInput(from)) || (to && !isValidDateInput(to)) || (from && to && from > to)) {
    return new NextResponse("Invalid date range", { status: 400 });
  }
  const status = OUTREACH_STATUSES.includes(statusParam as OutreachStatus) ? statusParam : "";

  const where: Prisma.OutreachWhereInput = {};
  const dateFilter = parseDateRange(from, to);
  if (dateFilter) where.date = dateFilter;
  if (status) where.status = status;
  if (query) {
    where.OR = [
      { businessName: { contains: query, mode: "insensitive" } },
      { contactName: { contains: query, mode: "insensitive" } },
      { sector: { contains: query, mode: "insensitive" } },
      { source: { contains: query, mode: "insensitive" } },
      { remarks: { contains: query, mode: "insensitive" } },
    ];
  }

  const records = await prisma.outreach.findMany({ where, orderBy: { date: "asc" } });
  const userIds = [...new Set(records.flatMap((record) => [record.updatedById, record.contactedById]).filter(Boolean) as string[])];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const userMap = Object.fromEntries(users.map((item) => [item.id, item.name]));

  const rows = records.map((record) => {
    const updaterId = record.updatedById ?? record.contactedById;
    return {
      Date: record.date.toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" }),
      "Business Name": spreadsheetText(record.businessName),
      "Contact Person": spreadsheetText(record.contactName),
      Sector: spreadsheetText(record.sector),
      Source: spreadsheetText(record.source),
      Status: outreachStatusLabel(record.status),
      Phone: spreadsheetText(record.phone),
      Email: spreadsheetText(record.email),
      Website: spreadsheetText(record.website),
      Remarks: spreadsheetText(record.remarks),
      "Last Updated By": spreadsheetText(updaterId ? userMap[updaterId] : ""),
    };
  });

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = [
    { wch: 14 },
    { wch: 28 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 24 },
    { wch: 16 },
    { wch: 28 },
    { wch: 34 },
    { wch: 36 },
    { wch: 20 },
  ];

  XLSX.utils.sheet_add_aoa(
    worksheet,
    [
      ["Total outreach", records.length],
      ["Appointment Done", records.filter((record) => record.status === "APPOINTMENT_DONE").length],
      ["Converted", records.filter((record) => record.status === "CONVERTED").length],
    ],
    { origin: { r: rows.length + 2, c: 0 } },
  );
  XLSX.utils.book_append_sheet(workbook, worksheet, "Outreach");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  const label = (searchParams.get("label") || "All").replace(/[^\w.-]+/g, "_");
  const org = await getOrgSettingsWithoutLogo();
  const prefix = (appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Outreach").slice(0, 40);

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${prefix}_Outreach_${label}.xlsx"`,
    },
  });
}
