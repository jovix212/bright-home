import { reportExportLinks } from "@/lib/report-navigation";

export function ReportExportMenu({ query, endpoint, printPage }: { query: string; endpoint?: string; printPage?: string | null }) {
  return <details className="relative shrink-0 bh-no-print">
    <summary className="ops-button-secondary cursor-pointer list-none">Export</summary>
    <div className="absolute right-0 z-40 mt-2 flex min-w-40 flex-col gap-1 rounded-lg border border-border bg-surface p-2">
      {reportExportLinks(query, endpoint, printPage).map(item => <a key={item.label} className="ops-tab" href={item.href} target={item.newTab ? "_blank" : undefined} rel={item.newTab ? "noopener" : undefined}>{item.label}</a>)}
    </div>
  </details>;
}
