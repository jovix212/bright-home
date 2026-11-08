"use client";
import { useState } from "react";
import Link from "next/link";
export type TableCell = string | number | null;
export type ReportSection = { title: string; columns: string[]; rows: TableCell[][]; cellLinks?: (string | null)[][]; strongRows?: number[] };
export function ReportTable({ section, printable = false }: { section: ReportSection; printable?: boolean }) {
  const [page, setPage] = useState(1), pages = Math.max(1, Math.ceil(section.rows.length / 50)), safePage = Math.min(page, pages);
  const rows = printable ? section.rows : section.rows.slice((safePage - 1) * 50, safePage * 50);
  return <section className="ops-card overflow-hidden"><h2 className="ops-card-title">{section.title}<span className="text-muted text-xs font-normal">{section.rows.length} rows</span></h2>
    <div className="ops-scroll"><table className="ops-table"><thead><tr>{section.columns.map((c, i) => <th key={i}>{c}</th>)}</tr></thead><tbody>
      {rows.map((row, i) => <tr key={i} className={section.strongRows?.includes(i + (printable ? 0 : (safePage - 1) * 50)) ? "font-semibold" : undefined}>{row.map((v, j) => {
        const label = v === null ? "N/A" : typeof v === "number" && /RM|%/.test(section.columns[j]) ? v.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : v;
        const href = section.cellLinks?.[i + (printable ? 0 : (safePage - 1) * 50)]?.[j];
        return <td key={j} className={typeof v === "number" ? "tabular-nums" : ""}>{href && !printable ? <Link className="ops-link" href={href}>{label}</Link> : label}</td>;
      })}</tr>)}
      {!section.rows.length && <tr><td colSpan={section.columns.length} className="ops-empty">No records match this period and scope.</td></tr>}
    </tbody></table></div>{!printable && pages > 1 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-3 text-xs"><span className="text-muted">Page {safePage} of {pages} · Export includes all {section.rows.length} rows</span><div className="flex gap-2"><button className="ops-button-secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button><button className="ops-button-secondary" disabled={safePage >= pages} onClick={() => setPage(safePage + 1)}>Next</button></div></div>}
  </section>;
}
