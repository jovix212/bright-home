/** Pure attendance rules. Attendance is evidence only: it never changes fees or teacher pay. */

export const ATTENDANCE_STATUSES = ["PRESENT", "LATE", "ABSENT", "EXCUSED"] as const;
export type AttendanceStatus = typeof ATTENDANCE_STATUSES[number];
export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = { PRESENT: "Present", LATE: "Late", ABSENT: "Absent", EXCUSED: "Excused" };
/** Marks that mean the student came to the class. */
export const ATTENDED_STATUSES: readonly AttendanceStatus[] = ["PRESENT", "LATE"];

export const SESSION_KINDS = ["REGULAR", "REPLACEMENT", "RESCHEDULED", "SPECIAL"] as const;
export type SessionKind = typeof SESSION_KINDS[number];
export const SESSION_KIND_LABELS: Record<SessionKind, string> = { REGULAR: "Regular class", REPLACEMENT: "Replacement class", RESCHEDULED: "Rescheduled class", SPECIAL: "Special class" };

export function isAttendanceStatus(v: unknown): v is AttendanceStatus {
  return typeof v === "string" && (ATTENDANCE_STATUSES as readonly string[]).includes(v);
}
export function isSessionKind(v: unknown): v is SessionKind {
  return typeof v === "string" && (SESSION_KINDS as readonly string[]).includes(v);
}
export function validTime(v: string) {
  return v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

/** Present and late both count as attended; excused classes are left out of the rate. */
export function attendanceSummary(records: { status: string; date: string }[]) {
  const count = (s: AttendanceStatus) => records.filter(r => r.status === s).length;
  const present = count("PRESENT"), late = count("LATE"), absent = count("ABSENT"), excused = count("EXCUSED");
  const attended = present + late, counted = attended + absent;
  const lastAttended = records.filter(r => (ATTENDED_STATUSES as readonly string[]).includes(r.status)).map(r => r.date).sort().at(-1) ?? null;
  return { total: records.length, present, late, absent, excused, attended, rate: counted ? Math.round(attended / counted * 1000) / 10 : null, lastAttended };
}
