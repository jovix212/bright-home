import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getOrgSettings, appIdentity } from "@/lib/org";
import { featureDisabledResponse } from "@/config/feature-guards";
import { spreadsheetText } from "@/lib/spreadsheet";

export async function GET(req: NextRequest) {
  const off = featureDisabledResponse("students");
  if (off) return off;
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  // A spreadsheet is the whole dataset in one file — gate it like any other
  // bulk read, not just behind "is signed in".
  if (!(await hasPermission(user, "data.export"))) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const status = searchParams.get("status"); // "active" | "inactive" | null

  // Mirrors the students page filter, so the spreadsheet matches the screen.
  const where: Prisma.StudentWhereInput = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { parentName: { contains: q, mode: "insensitive" } },
      { parentPhone: { contains: q, mode: "insensitive" } },
    ];
  }
  if (status === "active") where.active = true;
  if (status === "inactive") where.active = false;

  const students = await prisma.student.findMany({
    where,
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: {
      invoices: {
        select: { status: true, items: { select: { amount: true } } },
      },
    },
  });

  const rows = students.map((s) => {
    const totals = s.invoices.reduce(
      (acc, inv) => {
        const value = inv.items.reduce((sum, it) => sum + it.amount, 0);
        acc.billed += value;
        if (inv.status === "PAID") acc.paid += value;
        return acc;
      },
      { billed: 0, paid: 0 },
    );
    return {
      Student: spreadsheetText(s.name),
      Parent: spreadsheetText(s.parentName),
      Phone: spreadsheetText(s.parentPhone),
      Email: spreadsheetText(s.parentEmail),
      Status: s.active ? "Active" : "Inactive",
      Invoices: s.invoices.length,
      "Total Billed": totals.billed,
      "Total Paid": totals.paid,
      Outstanding: totals.billed - totals.paid,
      Enrolled: new Date(s.createdAt).toLocaleDateString("en-MY", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      Notes: spreadsheetText(s.notes),
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);

  ws["!cols"] = [
    { wch: 22 }, // Student
    { wch: 20 }, // Parent
    { wch: 16 }, // Phone
    { wch: 24 }, // Email
    { wch: 10 }, // Status
    { wch: 10 }, // Invoices
    { wch: 14 }, // Total Billed
    { wch: 14 }, // Total Paid
    { wch: 14 }, // Outstanding
    { wch: 14 }, // Enrolled
    { wch: 30 }, // Notes
  ];

  // Totals row, aligned with the numeric columns above.
  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + pick(r), 0);
  XLSX.utils.sheet_add_aoa(
    ws,
    [[
      "TOTAL", "", "", "", "",
      sum((r) => r.Invoices),
      sum((r) => r["Total Billed"]),
      sum((r) => r["Total Paid"]),
      sum((r) => r.Outstanding),
      "", "",
    ]],
    { origin: { r: rows.length + 1, c: 0 } },
  );

  XLSX.utils.book_append_sheet(wb, ws, "Students");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  const org = await getOrgSettings();
  const prefix = (appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Students").slice(0, 40);
  // Label lands in the Content-Disposition header — sanitise it.
  const label = (searchParams.get("label") || "All").replace(/[^\w.-]+/g, "_");
  const filename = `${prefix}_Students_${label}.xlsx`;

  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
