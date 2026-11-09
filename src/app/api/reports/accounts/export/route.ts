import * as XLSX from "xlsx";
import { NextResponse } from "next/server";
import { FEATURES } from "@/config/features";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatRM, formatDateShort } from "@/lib/format";
import { renderPdfReport } from "@/lib/pdf-report";
import { spreadsheetText } from "@/lib/spreadsheet";
import { getOrgSettingsWithoutLogo, appIdentity } from "@/lib/org";
import { buildAccountsReport, parseAccountsQuery, todayMY } from "@/lib/accounting-reports";

/** Excel, CSV or PDF of one Accounts report, with the same period and account as the screen. */
export async function GET(request: Request) {
  if (!FEATURES.reports || !FEATURES.accounting) return new NextResponse("Not found", { status: 404 });
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (user.role === "TEACHER" || !(await hasPermission(user, "accounts.view")) || !(await hasPermission(user, "data.export"))) return new NextResponse("Forbidden", { status: 403 });
  const params = new URL(request.url).searchParams;
  const format = params.get("format") || "xlsx";
  if (!["xlsx", "csv", "pdf"].includes(format)) return new NextResponse("Choose Excel, CSV or PDF.", { status: 400 });
  let q; try { q = parseAccountsQuery(params, todayMY()); } catch (error) { return new NextResponse(error instanceof Error ? error.message : "Invalid report", { status: 400 }); }
  let report; try { report = await buildAccountsReport(prisma, q, formatDateShort); } catch (error) { return new NextResponse(error instanceof Error ? error.message : "Could not read the accounts.", { status: 400 }); }
  const org = await getOrgSettingsWithoutLogo();
  const generatedAt = new Date();
  const name = (appIdentity(org).appName.replace(/[^\w.-]+/g, "_") || "Tuition").slice(0, 40);
  const filename = `${name}_accounts_${q.view}${q.view === "ledger" ? `_${q.account}` : ""}_${q.view === "bs" ? q.to : `${q.from}_${q.to}`}.${format}`;
  const headers = { "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" };

  if (format === "pdf") {
    const pdf = renderPdfReport({ organisation: org.name, title: report.title, subtitle: report.subtitle,
      generated: `Generated ${generatedAt.toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" })} (Malaysia time)`,
      metrics: report.metrics.map(m => ({ label: m.label, value: formatRM(m.value) })),
      tables: report.sections.map(s => ({ title: s.title, columns: s.columns, rows: s.rows })), notes: report.notes });
    return new NextResponse(pdf as BodyInit, { headers: { ...headers, "Content-Type": "application/pdf" } });
  }
  const safe = (rows: (string | number | null)[][]) => rows.map(row => row.map(v => typeof v === "string" ? spreadsheetText(v) : v));
  const context = [["Organisation", org.name], ["Report", report.title], ["Period", report.subtitle], ["Generated at (UTC)", generatedAt.toISOString()], ...report.notes.map((n, i) => [`Basis ${i + 1}`, n])];
  const summary = [["Measure", "Amount (RM)"], ...report.metrics.map(m => [m.label, m.value])];
  if (format === "csv") {
    const rows = [...context, [], ...summary, ...report.sections.flatMap(s => [[], [s.title], s.columns, ...s.rows])];
    return new NextResponse(`﻿${XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(safe(rows)))}`, { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
  }
  const wb = XLSX.utils.book_new();
  const sheet = (title: string, rows: (string | number | null)[][]) => {
    const ws = XLSX.utils.aoa_to_sheet(safe(rows));
    const count = Math.max(...rows.map(r => r.length), 1);
    ws["!cols"] = Array.from({ length: count }, (_, i) => ({ wch: Math.min(60, Math.max(12, ...rows.map(r => String(r[i] ?? "").length + 2))) }));
    XLSX.utils.book_append_sheet(wb, ws, title.replace(/[\\/?*\[\]:]/g, " ").slice(0, 31));
  };
  sheet("Report context", context); sheet("Summary", summary);
  report.sections.forEach((s, i) => sheet(`${i + 1} ${s.title}`, [s.columns, ...s.rows]));
  return new NextResponse(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } });
}
