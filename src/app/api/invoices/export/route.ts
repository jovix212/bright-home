import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { featureDisabledResponse } from "@/config/feature-guards";
import { statusLabel } from "@/lib/format";
import { isValidDateInput, parseDateRange } from "@/lib/date-range";
import { spreadsheetText } from "@/lib/spreadsheet";
import { invoiceBalance } from "@/lib/teacher-calculation";

export async function GET(req: NextRequest) {
  const off = featureDisabledResponse("invoicing");
  if (off) return off;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!(await hasPermission(user, "data.export"))) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const rawStatus = (searchParams.get("status") ?? "all").toLowerCase();
  const status = ["all", "draft", "sent", "paid"].includes(rawStatus) ? rawStatus : "all";
  const q = (searchParams.get("q") ?? "").trim();
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if ((from && !isValidDateInput(from)) || (to && !isValidDateInput(to)) || (from && to && from > to)) {
    return new NextResponse("Invalid date range", { status: 400 });
  }

  // Mirrors the invoices page filter so the spreadsheet matches the screen.
  const where: Prisma.InvoiceWhereInput = {
    ...(status !== "all" ? { status: status.toUpperCase() } : {}),
  };
  if (q) {
    // Same two-way match as the invoices page: student name, or invoice number.
    where.OR = [
      { student: { is: { name: { contains: q, mode: "insensitive" } } } },
      ...(/^\d+$/.test(q) && Number(q) <= 2_147_483_647 ? [{ number: Number(q) }] : []),
    ];
  }
  const dateFilter = parseDateRange(from, to);
  if (dateFilter) where.issueDate = dateFilter;

  const invoices = await prisma.invoice.findMany({
    where,
    orderBy: { number: "asc" },
    include: { student: true, items: { orderBy: { sortOrder: "asc" } }, allocations: true },
  });

  const rows = invoices.map((inv) => {
    const total = inv.items.reduce((s, i) => s + i.amount, 0);
    const paid = inv.status === "PAID";
    return {
      "Invoice #": inv.number,
      // A paid invoice IS the receipt — same record, so the sheet labels which
      // document a row currently represents rather than splitting the two.
      Document: paid ? "Receipt" : "Invoice",
      Student: spreadsheetText(inv.student.name),
      Parent: spreadsheetText(inv.student.parentName),
      Phone: spreadsheetText(inv.student.parentPhone),
      "Issue Date": fmt(inv.issueDate),
      "Due Date": inv.dueDate ? fmt(inv.dueDate) : "",
      Status: statusLabel(inv.status),
      Items: spreadsheetText(inv.items.map((i) => i.description).join(", ")),
      Amount: total,
      Paid: invoiceBalance(inv).paid,
      Outstanding: invoiceBalance(inv).due,
      "Paid On": inv.paidAt ? fmt(inv.paidAt) : "",
      "Payment Method": spreadsheetText(inv.paymentMethod),
      Notes: spreadsheetText(inv.notes),
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  ws["!cols"] = [
    { wch: 10 }, { wch: 10 }, { wch: 22 }, { wch: 20 }, { wch: 16 },
    { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 34 }, { wch: 12 },
    { wch: 12 }, { wch: 13 }, { wch: 14 }, { wch: 16 }, { wch: 26 },
  ];

  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + pick(r), 0);
  XLSX.utils.sheet_add_aoa(
    ws,
    [[
      "TOTAL", "", "", "", "", "", "", "", "",
      sum((r) => r.Amount),
      sum((r) => r.Paid),
      sum((r) => r.Outstanding),
      "", "", "",
    ]],
    { origin: { r: rows.length + 1, c: 0 } },
  );

  XLSX.utils.book_append_sheet(wb, ws, "Invoices");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  const org = await getOrgSettingsWithoutLogo();
  const prefix = (appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Invoices").slice(0, 40);
  // Label lands in the Content-Disposition header — sanitise it.
  const label = (searchParams.get("label") || "All").replace(/[^\w.-]+/g, "_");
  const filename = `${prefix}_Invoices_${label}.xlsx`;

  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

function fmt(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" }).replace("Sept", "Sep");
}
