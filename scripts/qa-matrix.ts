/**
 * QA: every page and download, as each role, against the local QA server (port 3016).
 * Run: node scripts/module-qa-server.mjs scripts/qa-matrix.ts   (with leo-qa running)
 * Flags server errors, unexpected 404s, broken downloads and role leaks.
 */
import crypto from "node:crypto";
import * as XLSX from "xlsx";

const base = "http://localhost:3016";
type Role = "out" | "owner" | "staff" | "teacher";

async function main() {
  const { prisma } = await import("../src/lib/db");
  if (!process.env.DATABASE_URL?.includes("bright_home_qa_")) throw new Error("QA only");
  const users = await prisma.user.findMany({ where: { email: { in: ["owner@qa.test", "office@qa.test", "teacher@qa.test"] } }, select: { id: true, email: true, password: true, role: true } });
  const cookie = (u: { id: string; password: string }) => { const v = `${u.id}.${Date.now() + 600000}`; return `bh_session=${v}.${crypto.createHmac("sha256", process.env.SESSION_SECRET!).update(`${v}.${u.password}`).digest("hex")}`; };
  const by = (email: string) => users.find(u => u.email === email)!;
  const jar: Record<Role, string | null> = { out: null, owner: cookie(by("owner@qa.test")), staff: cookie(by("office@qa.test")), teacher: cookie(by("teacher@qa.test")) };
  const own = await prisma.teacher.findFirst({ where: { userId: by("teacher@qa.test").id }, select: { id: true } });
  const other = await prisma.teacher.findFirst({ where: { id: { not: own!.id } }, select: { id: true } });
  const ownStudent = await prisma.studentEnrollment.findFirst({ where: { teachingAssignments: { some: { teacherId: own!.id } } }, select: { studentId: true } });
  const otherStudent = await prisma.studentEnrollment.findFirst({ where: { teachingAssignments: { none: { teacherId: own!.id } } }, select: { studentId: true } });
  const inv = await prisma.invoice.findFirst({ where: { status: "SENT" }, select: { id: true } });
  const paid = await prisma.invoice.findFirst({ where: { status: "PAID" }, select: { id: true } });
  const pay = await prisma.studentPayment.findFirst({ select: { id: true } });
  const sess = await prisma.classSession.findFirst({ select: { id: true } });
  const exp = await prisma.expense.findFirst({ select: { id: true } });
  const month = "2026-10";

  const pages = ["/", "/counter", "/students", "/students?view=families", "/students?status=WITHDRAWN", "/students/new", "/students/import", "/students/to-settle",
    `/students/${ownStudent!.studentId}`, ...["subjects", "account", "family", "attendance", "remarks", "history"].map(t => `/students/${ownStudent!.studentId}?tab=${t}`),
    `/students/${otherStudent!.studentId}`, `/students/${ownStudent!.studentId}/remarks`,
    "/invoices", "/invoices?status=PAID", "/invoices/monthly", `/invoices/monthly?month=${month}`, "/invoices/monthly?view=payments", "/invoices/outstanding", "/invoices/new",
    `/invoices/${inv!.id}`, `/invoices/${inv!.id}/print`, `/invoices/${paid!.id}`, `/invoices/${paid!.id}/print`, `/payments/${pay!.id}`,
    "/attendance", `/attendance/${sess!.id}`, "/teachers", `/teachers?month=${month}`, `/teachers/${own!.id}`, `/teachers/${own!.id}?tab=pay&month=${month}`, `/teachers/${own!.id}?tab=setup`,
    `/teachers/${other!.id}`, "/teachers/assignments", "/teachers/movement", "/teachers/pay", "/teachers/pay?view=year", "/teachers/pay/print", "/teachers/to-settle",
    "/expenses", "/expenses?range=last-month", "/expenses/new", `/expenses/${exp!.id}`,
    "/reports", ...["overview", "enrolment", "teachers", "billing", "finance"].map(k => `/reports?kind=${k}&month=${month}`), "/reports?kind=finance&period=year", "/reports?kind=finance&period=day",
    `/reports?section=earnings&view=month&month=${month}`, "/reports/print?kind=overview", `/reports/print?kind=finance&month=${month}`,
    "/month", `/month?month=${month}`, "/reports/accounts", "/reports/accounts?view=bs", "/reports/accounts?view=tb&from=2026-01-01&to=2026-11-09", "/reports/accounts?view=ledger&account=1100&from=2026-10-01&to=2026-10-31",
    "/announcements", "/settings", "/settings/org", "/settings/subject-fees", "/settings/presets", "/settings/expense-categories", "/settings/preview", "/settings/telegram", "/settings/accounts",
    "/admin/users", "/activity", "/activity?view=signins", "/outreach", "/parents", "/register", "/teacher", "/students/registrations", "/students/registrations?show=decided", "/students?added=week", "/students?q=0162223333", "/counter?q=0162223333", "/login", "/p/" + "x".repeat(43)];
  const downloads = ["/api/students/export", "/api/students/export?view=families", "/api/invoices/export", "/api/expenses/export", "/api/students/import-template", "/api/teachers/earnings/export?format=xlsx", "/api/teachers/earnings/export?format=csv", "/api/teachers/earnings/export?format=pdf",
    ...["overview", "enrolment", "teachers", "billing", "finance"].flatMap(k => ["xlsx", "csv", "pdf"].map(f => `/api/reports/export?kind=${k}&month=${month}&format=${f}`)),
    `/api/reports/export?kind=finance&period=year&month=${month}&format=xlsx`, `/api/reports/export?kind=teacher&teacherId=${own!.id}&month=${month}&format=pdf`,
    ...["pl", "bs", "tb", "ledger"].flatMap(v => ["xlsx", "csv", "pdf"].map(f => `/api/reports/accounts/export?view=${v}&from=2026-01-01&to=2026-11-09&account=1000&format=${f}`)),
    "/api/to-settle"];

  const problems: string[] = [];
  const matrix: string[] = [];
  const short = (r: string) => r.replace(/[a-z0-9]{20,}/g, "<id>");
  for (const r of [...pages, ...downloads]) {
    const cells: string[] = [];
    for (const role of ["out", "owner", "staff", "teacher"] as Role[]) {
      const res = await fetch(base + r, { headers: jar[role] ? { cookie: jar[role]! } : {}, redirect: "manual" });
      let tag = String(res.status);
      const type = res.headers.get("content-type") ?? "";
      if (res.status >= 300 && res.status < 400) tag += "→" + (res.headers.get("location") ?? "").replace(base, "").split("?")[0];
      else if (res.status >= 500) problems.push(`${short(r)} as ${role}: HTTP ${res.status}`);
      else if (res.status === 200 && type.includes("html")) {
        const html = await res.text();
        if (/Application error|Internal Server Error|Unhandled Runtime Error|digest:/.test(html)) { tag += " ERROR"; problems.push(`${short(r)} as ${role}: error page`); }
        const redirect = /NEXT_REDIRECT;(?:replace|push);([^;]+);/.exec(html);
        if (redirect) tag = `redirect→${redirect[1].split("?")[0]}`;
        else if (/NEXT_HTTP_ERROR_FALLBACK;404/.test(html)) tag = "404";
        else tag += ` «${(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").slice(0, 28)}»`;
      } else if (res.status === 200) {
        const buf = Buffer.from(await res.arrayBuffer());
        const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "";
        let check = "";
        if (type.includes("spreadsheetml")) { const book = XLSX.read(buf); const rows = book.SheetNames.reduce((s, n) => s + XLSX.utils.sheet_to_json(book.Sheets[n], { header: 1 }).length, 0); check = `xlsx ${book.SheetNames.length} sheets ${rows} rows`; if (!rows) problems.push(`${short(r)} as ${role}: empty spreadsheet`); }
        else if (type.includes("csv")) { const t = buf.toString("utf8"); check = `csv ${t.split("\n").length} lines${t.startsWith("﻿") ? " BOM" : " NO-BOM"}`; if (!t.startsWith("﻿")) problems.push(`${short(r)}: CSV without BOM (Excel shows Malay/Chinese wrongly)`); }
        else if (type.includes("pdf")) { const t = buf.toString("latin1"); const ok = t.startsWith("%PDF") && t.trimEnd().endsWith("%%EOF"); check = `pdf ${buf.length}b${ok ? "" : " BROKEN"}`; if (!ok) problems.push(`${short(r)} as ${role}: broken PDF`); }
        else check = `${type.split(";")[0]} ${buf.length}b`;
        if (!name && !type.includes("json")) problems.push(`${short(r)} as ${role}: download has no filename`);
        tag += ` ${check}`;
      }
      cells.push(tag);
    }
    matrix.push([short(r), ...cells].join(" | "));
  }
  console.log(["Route", "Signed out", "Owner", "Staff", "Teacher"].join(" | "));
  console.log(matrix.join("\n"));
  console.log(`\nPROBLEMS (${problems.length}):\n${problems.join("\n") || "none"}`);
  await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exitCode = 1; });
