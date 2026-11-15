import type { Prisma } from "@/generated/prisma/client";
import { isMarketingStatus, isStudentStatus, phoneKey } from "./student-lifecycle";
import { currentMonth } from "./teacher-calculation";

export type StudentFilters = {
  q: string; status: string; birthYear: string; level: string; subjectId: string; teacherId: string; marketing: string; added: string;
};
export const FILTER_KEYS = ["q", "status", "birthYear", "level", "subjectId", "teacherId", "marketing", "added"] as const;

/** A student record counts as "newly added" for this many days after it was created. */
export const NEWLY_ADDED_DAYS = 7;
export function newlyAddedSince(now = new Date()) {
  return new Date(now.getTime() - NEWLY_ADDED_DAYS * 864e5);
}
/** "Added today", "Added yesterday" or "Added 3 days ago" for a newly added record; null once it is older. */
export function newlyAddedLabel(createdAt: Date, now = new Date()): string | null {
  if (createdAt < newlyAddedSince(now)) return null;
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(d);
  const days = Math.round((Date.parse(`${day(now)}T00:00:00Z`) - Date.parse(`${day(createdAt)}T00:00:00Z`)) / 864e5);
  return days <= 0 ? "Added today" : days === 1 ? "Added yesterday" : `Added ${days} days ago`;
}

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
    added: get("added") === "week" ? "week" : "",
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

/**
 * Names close to what was typed, for when a search finds nobody: every word but one must appear
 * in the name, so "lim ah gau" still offers "Lim Ah Kau". Null when there are fewer than two words.
 */
export function similarNameWhere(q: string): Prisma.StudentWhereInput | null {
  const words = [...new Set(q.toLowerCase().split(/\s+/).filter(w => w.length >= 2))].slice(0, 5);
  if (words.length < 2) return null;
  return { OR: words.map((_, skip) => ({ AND: words.filter((__, i) => i !== skip).map(w => ({ name: { contains: w, mode: "insensitive" as const } })) })) };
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
      // Any of the student's numbers finds them: the main parent mobile or an extra contact.
      ...(digits.length >= 4 ? [{ phoneKey: { contains: digits } }, { contacts: { some: { phoneKey: { contains: digits } } } }] : []),
    ] });
  }
  if (f.status === "current") and.push({ status: { in: ["NEW", "ACTIVE"] } });
  else if (f.status === "former") and.push({ status: { in: [...FORMER_STATUSES] } });
  else if (f.status) and.push({ status: f.status });
  if (f.birthYear) and.push({ birthYear: Number(f.birthYear) });
  if (f.marketing) and.push({ marketingStatus: f.marketing });
  if (f.added) and.push({ createdAt: { gte: newlyAddedSince() } });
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
