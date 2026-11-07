import type { Prisma } from "@/generated/prisma/client";
import { isMarketingStatus, isStudentStatus, phoneKey } from "./student-lifecycle";
import { currentMonth } from "./teacher-calculation";

export type StudentFilters = {
  q: string; status: string; birthYear: string; level: string; subjectId: string; teacherId: string; marketing: string;
};
export const FILTER_KEYS = ["q", "status", "birthYear", "level", "subjectId", "teacherId", "marketing"] as const;

/** "current" = New + Active; "former" = left for good (same four statuses as the Former tile); "" = all.
 * Temporary stop and Never attended have their own tiles. */
export const FORMER_STATUSES = ["INACTIVE", "WITHDRAWN", "GRADUATED", "TRANSFERRED"] as const;
export function parseStudentFilters(sp: Record<string, string | undefined> | URLSearchParams): StudentFilters {
  const get = (k: string) => ((sp instanceof URLSearchParams ? sp.get(k) : sp[k]) ?? "").trim().slice(0, 120);
  const status = get("status");
  const year = get("birthYear");
  const marketing = get("marketing");
  return {
    q: get("q"),
    status: ["current", "former"].includes(status) || isStudentStatus(status) ? status : "",
    birthYear: /^\d{4}$/.test(year) ? year : "",
    level: get("level"),
    subjectId: get("subjectId"),
    teacherId: get("teacherId"),
    marketing: isMarketingStatus(marketing) ? marketing : "",
  };
}

export function hasStudentFilters(f: StudentFilters) {
  return FILTER_KEYS.some(k => f[k]);
}

export function studentFilterQuery(f: StudentFilters, extra: Record<string, string> = {}) {
  const q = new URLSearchParams();
  for (const k of FILTER_KEYS) if (f[k]) q.set(k, f[k]);
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  return q;
}

export function studentWhere(f: StudentFilters, month = currentMonth()): Prisma.StudentWhereInput {
  const and: Prisma.StudentWhereInput[] = [];
  if (f.q) {
    const digits = phoneKey(f.q);
    and.push({ OR: [
      { name: { contains: f.q, mode: "insensitive" } },
      { chineseName: { contains: f.q, mode: "insensitive" } },
      { studentCode: { equals: f.q.toUpperCase() } },
      { parentName: { contains: f.q, mode: "insensitive" } },
      { school: { contains: f.q, mode: "insensitive" } },
      ...(digits.length >= 4 ? [{ phoneKey: { contains: digits } }] : []),
    ] });
  }
  if (f.status === "current") and.push({ status: { in: ["NEW", "ACTIVE"] } });
  else if (f.status === "former") and.push({ status: { in: [...FORMER_STATUSES] } });
  else if (f.status) and.push({ status: f.status });
  if (f.birthYear) and.push({ birthYear: Number(f.birthYear) });
  if (f.marketing) and.push({ marketingStatus: f.marketing });
  const current = { startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] };
  // Subject/form/teacher filters use this month's enrolments for current students,
  // and any past enrolment for former students so history stays searchable.
  const enrolmentScope = f.status === "former" ? {} : current;
  if (f.level) and.push({ OR: [{ schoolLevel: { equals: f.level, mode: "insensitive" } }, { enrollments: { some: { ...enrolmentScope, feePlan: { level: f.level } } } }] });
  // "none" lists students with no subject at all — they cannot be billed.
  if (f.subjectId === "none") and.push({ enrollments: { none: {} } });
  else if (f.subjectId) and.push({ enrollments: { some: { ...enrolmentScope, subjectId: f.subjectId } } });
  if (f.teacherId) and.push({ enrollments: { some: { ...enrolmentScope, teachingAssignments: { some: { teacherId: f.teacherId, ...(f.status === "former" ? {} : current) } } } } });
  return and.length ? { AND: and } : {};
}
