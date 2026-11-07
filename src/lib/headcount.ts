/**
 * Teacher headcount movement, reconstructed from dated teaching assignments
 * and subject enrolments (end months are exclusive). Nothing is overwritten:
 * any past month can be rebuilt with its own student lists.
 */
import { eligibleMonth } from "./tuition-calculation";
import { readableDates } from "./format";

export type HeadcountAssignment = {
  teacherId: string; teacherName: string; startMonth: string; endMonth: string | null;
  enrollment: {
    id: string; studentId: string; startMonth: string; endMonth: string | null;
    student: { name: string; studentCode: string | null; status: string; registeredOn: string | null };
    feePlan: { id: string; level: string; subject: { id: string; name: string } };
  };
};
export type StatusEvent = { studentId: string; toStatus: string; effectiveDate: string; reason: string | null };
export type Scope = { teacherId: string; subjectId?: string; level?: string };

export type MovementStudent = {
  studentId: string; name: string; code: string | null; status: string; registeredOn: string | null;
  subjects: string[]; note: string; returning?: boolean;
};
export type Movement = { month: string; opening: number; joined: number; left: number; closing: number };

function shift(month: string, offset: number) {
  const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}
const inScope = (a: HeadcountAssignment, s: Scope) =>
  a.teacherId === s.teacherId && (!s.subjectId || a.enrollment.feePlan.subject.id === s.subjectId) && (!s.level || a.enrollment.feePlan.level === s.level);
const live = (a: HeadcountAssignment, month: string) =>
  eligibleMonth(a.startMonth, a.endMonth, month) && eligibleMonth(a.enrollment.startMonth, a.enrollment.endMonth, month);

export function rosterLines(all: HeadcountAssignment[], scope: Scope, month: string) {
  return all.filter(a => inScope(a, scope) && live(a, month));
}
function roster(all: HeadcountAssignment[], scope: Scope, month: string) {
  return new Set(rosterLines(all, scope, month).map(a => a.enrollment.studentId));
}

export function movement(all: HeadcountAssignment[], scope: Scope, month: string): Movement {
  const before = roster(all, scope, shift(month, -1)), after = roster(all, scope, month);
  const joined = [...after].filter(id => !before.has(id)).length, left = [...before].filter(id => !after.has(id)).length;
  return { month, opening: before.size, joined, left, closing: after.size };
}

/** Students behind one movement figure, with the most specific reason available. */
export function movementStudents(all: HeadcountAssignment[], events: StatusEvent[], scope: Scope, month: string, kind: "joined" | "left" | "closing" | "opening"): MovementStudent[] {
  const prev = shift(month, -1);
  const beforeLines = rosterLines(all, scope, prev), afterLines = rosterLines(all, scope, month);
  const before = new Set(beforeLines.map(a => a.enrollment.studentId)), after = new Set(afterLines.map(a => a.enrollment.studentId));
  const ids = kind === "closing" ? [...after] : kind === "opening" ? [...before] : kind === "joined" ? [...after].filter(id => !before.has(id)) : [...before].filter(id => !after.has(id));
  const linesFor = (id: string) => (kind === "left" || kind === "opening" ? beforeLines : afterLines).filter(a => a.enrollment.studentId === id);
  const monthEnd = shift(month, 1);
  return ids.map(id => {
    const lines = linesFor(id), first = lines[0], s = first.enrollment.student;
    const subjects = [...new Set(lines.map(a => `${a.enrollment.feePlan.subject.name} · ${a.enrollment.feePlan.level}`))];
    let note = "", returning = false;
    if (kind === "joined") {
      const enrolIds = new Set(lines.map(a => a.enrollment.id));
      const fromOther = all.find(o => enrolIds.has(o.enrollment.id) && o.teacherId !== scope.teacherId && o.endMonth === month);
      returning = all.some(o => inScope(o, scope) && o.enrollment.studentId === id && o.startMonth < prev && (o.endMonth ?? "9999-12") <= prev);
      note = fromOther ? `Moved from ${fromOther.teacherName}` : returning ? "Returned after a break" : s.registeredOn?.slice(0, 7) === month ? `New student, registered ${readableDates(s.registeredOn)}` : `Started ${subjects.join(", ")}`;
    } else if (kind === "left") {
      const enrolIds = new Set(lines.map(a => a.enrollment.id));
      const toOther = all.find(o => enrolIds.has(o.enrollment.id) && o.teacherId !== scope.teacherId && o.startMonth === month);
      const event = events.filter(e => e.studentId === id && e.effectiveDate >= `${prev}-01` && e.effectiveDate < `${monthEnd}-01` && !["NEW", "ACTIVE"].includes(e.toStatus)).sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];
      const ended = lines.every(a => a.enrollment.endMonth !== null && a.enrollment.endMonth <= month);
      note = toOther ? `Moved to ${toOther.teacherName}` : event ? `${statusWord(event.toStatus)} from ${readableDates(event.effectiveDate)}${event.reason ? ` — ${event.reason}` : ""}` : ended ? "Subject ended" : "Teaching assignment ended";
    } else {
      note = s.registeredOn ? `Registered ${s.registeredOn}` : "";
    }
    return { studentId: id, name: s.name, code: s.studentCode, status: s.status, registeredOn: s.registeredOn, subjects, note, returning };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function statusWord(status: string) {
  return ({ TEMPORARY_STOP: "Stopped temporarily", INACTIVE: "Inactive", WITHDRAWN: "Withdrew", GRADUATED: "Graduated", TRANSFERRED: "Transferred", NEVER_ATTENDED: "Never attended" } as Record<string, string>)[status] ?? status;
}

/** Teacher → subject → form breakdown for one month, each with its own movement. */
export function classBreakdown(all: HeadcountAssignment[], teacherId: string, month: string) {
  const prev = shift(month, -1);
  const keys = new Map<string, { subjectId: string; subject: string; level: string }>();
  for (const a of all) if (a.teacherId === teacherId && (live(a, month) || live(a, prev))) {
    const p = a.enrollment.feePlan;
    keys.set(`${p.subject.id}|${p.level}`, { subjectId: p.subject.id, subject: p.subject.name, level: p.level });
  }
  return [...keys.values()].sort((a, b) => a.subject.localeCompare(b.subject) || a.level.localeCompare(b.level))
    .map(k => ({ ...k, ...movement(all, { teacherId, subjectId: k.subjectId, level: k.level }, month) }));
}

export function yearMonths(month: string) {
  return Array.from({ length: 12 }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`);
}
