import * as XLSX from "xlsx";
import { NextResponse } from "next/server";
import { loadTeacherEarnings } from "@/lib/teacher-earnings-query";
import { EarningsReadError } from "@/lib/teacher-earnings-access";
import { earningsExportTables } from "@/lib/teacher-earnings-export";
import { spreadsheetText } from "@/lib/spreadsheet";
import { appIdentity, getOrgSettings } from "@/lib/org";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  let read;
  try { read = await loadTeacherEarnings(params, "export"); }
  catch (error) { if (!(error instanceof EarningsReadError)) throw error; return new NextResponse(error.message, { status: error.status, headers: { "Cache-Control": "private, no-store" } }); }
  const format = params.get("format") ?? "xlsx";
  if (params.getAll("format").length > 1 || !["xlsx", "csv"].includes(format)) return new NextResponse("Choose Excel or CSV. Use PDF / Print for a printable view.", { status: 400 });
  const org = await getOrgSettings(), tables = earningsExportTables(read.overview);
  tables.context.unshift(["Organisation", org.name], ["Teacher filter", read.access.ownId ? "Own teacher profile" : read.query.teacherId || "All matching teachers"], ["Teacher search", read.query.q], ["Generated at (UTC)", read.generatedAt]);
  const safe = (rows: (string | number | null)[][]) => rows.map(row => row.map(value => typeof value === "string" ? spreadsheetText(value) : value));
  const period = read.overview.input.view === "year" ? String(read.overview.input.year) : read.overview.input.month;
  const filename = `${appIdentity(org).appName.replace(/[^\w.-]+/g, "_").slice(0, 40) || "Tuition"}_teacher_earnings_${period}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" };
  if (format === "csv") {
    const sheet = XLSX.utils.aoa_to_sheet(safe([...tables.context, [], ...tables.cells, [], ...tables.totals]));
    return new NextResponse(`\uFEFF${XLSX.utils.sheet_to_csv(sheet)}`, { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  }
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of [["Report context", tables.context], ["Monthly earnings", tables.cells], ["Totals", tables.totals]] as const) {
    const sheet = XLSX.utils.aoa_to_sheet(safe(rows));
    sheet["!cols"] = Array.from({ length: Math.max(1, ...rows.map(row => row.length)) }, (_, index) => ({ wch: index === 0 ? 30 : 22 }));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  }
  return new NextResponse(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }), { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
}
