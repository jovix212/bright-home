/** Presentation links from an already parsed report. Destination guards remain authoritative. */
export const REPORT_SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "enrolment", label: "Enrolment & subjects" },
  { id: "teachers", label: "Teachers" },
  { id: "billing", label: "Billing & collections" },
  { id: "finance", label: "Profit & loss" },
  { id: "earnings", label: "Teacher earnings" },
] as const;

export type ReportSectionId = typeof REPORT_SECTIONS[number]["id"];
export type ReportSectionLink = { id: ReportSectionId; label: string; href: string };
export type ReportNavigationState = {
  section: ReportSectionId; month: string; window?: "6" | "12";
  subjectId?: string; level?: string; teacherId?: string;
};
const scoped = (section: ReportSectionId) => section === "enrolment" || section === "teachers";

export function reportSectionLinks(state: ReportNavigationState, teachersEnabled: boolean): ReportSectionLink[] {
  return REPORT_SECTIONS.filter(section => teachersEnabled || section.id !== "earnings").map(section => {
    const params = section.id === "earnings"
      ? new URLSearchParams({ section: "earnings", view: "month", month: state.month })
      : new URLSearchParams({ kind: section.id, month: state.month, window: state.window ?? "6" });
    if (scoped(section.id) && scoped(state.section)) {
      if (state.subjectId) params.set("subjectId", state.subjectId);
      if (state.level) params.set("level", state.level);
    }
    if ((scoped(section.id) || section.id === "earnings") && (scoped(state.section) || state.section === "earnings") && state.teacherId) {
      params.set("teacherId", state.teacherId);
    }
    return { ...section, href: `/reports?${params}` };
  });
}

/** The query is the same normalized report query used by the screen and chart. */
export function reportExportLinks(query: string) {
  const params = new URLSearchParams(query);
  params.delete("format");
  const search = params.toString();
  return [
    { label: "Excel", href: `/api/reports/export?${search}&format=xlsx`, newTab: false },
    { label: "CSV", href: `/api/reports/export?${search}&format=csv`, newTab: false },
    { label: "PDF", href: `/api/reports/export?${search}&format=pdf`, newTab: false },
    { label: "Print", href: `/reports/print?${search}`, newTab: true },
  ];
}
