/** Pure student-record rules shared by forms, imports, reports and tests. */

export const STUDENT_STATUSES = ["NEW", "ACTIVE", "TEMPORARY_STOP", "INACTIVE", "WITHDRAWN", "GRADUATED", "TRANSFERRED", "NEVER_ATTENDED"] as const;
export type StudentStatus = typeof STUDENT_STATUSES[number];

export const STATUS_LABELS: Record<StudentStatus, string> = {
  NEW: "New",
  ACTIVE: "Active",
  TEMPORARY_STOP: "Temporary stop",
  INACTIVE: "Inactive",
  WITHDRAWN: "Withdrawn",
  GRADUATED: "Graduated",
  TRANSFERRED: "Transferred",
  NEVER_ATTENDED: "Registered, never attended",
};

/** Tone keys map to existing design tokens (success/warning/danger/muted/info). */
export const STATUS_TONES: Record<StudentStatus, "success" | "info" | "warning" | "muted" | "danger"> = {
  NEW: "info",
  ACTIVE: "success",
  TEMPORARY_STOP: "warning",
  INACTIVE: "muted",
  WITHDRAWN: "danger",
  GRADUATED: "muted",
  TRANSFERRED: "muted",
  NEVER_ATTENDED: "muted",
};

/** Statuses that keep a student billable and on class rosters. */
export const CURRENT_STATUSES: readonly StudentStatus[] = ["NEW", "ACTIVE"];
/** Statuses that mean a student has left; used for "left" movement reasons. */
export const LEFT_STATUSES: readonly StudentStatus[] = ["TEMPORARY_STOP", "INACTIVE", "WITHDRAWN", "GRADUATED", "TRANSFERRED"];

export function isStudentStatus(value: unknown): value is StudentStatus {
  return typeof value === "string" && (STUDENT_STATUSES as readonly string[]).includes(value);
}
export function statusLabel(value: string): string {
  return isStudentStatus(value) ? STATUS_LABELS[value] : value;
}
export function isCurrentStatus(status: string): boolean {
  return (CURRENT_STATUSES as readonly string[]).includes(status);
}

/** Statuses that say the student has never come to a class. */
export const NOT_YET_ATTENDED_STATUSES: readonly StudentStatus[] = ["NEW", "NEVER_ATTENDED"];

/**
 * Why a student can't move from `from` to `to`, or null when the move is allowed.
 * Any status may follow any other (students stop, leave and come back), except: no move to the same status,
 * and once a class is marked Present or Late, "New" and "Registered, never attended" would contradict the
 * attendance record. See docs/STATE_MACHINES.md.
 */
export function studentMoveProblem(from: string, to: string, attended: boolean): string | null {
  if (!isStudentStatus(to)) return "Choose a status.";
  if (from === to) return `This student is already ${statusLabel(to).toLowerCase()}.`;
  if (attended && NOT_YET_ATTENDED_STATUSES.includes(to)) return `This student has attended classes, so the status can't be “${statusLabel(to)}”.`;
  return null;
}

/** Describe a status change the way staff talk about it. */
export function transitionLabel(from: string | null, to: string): string {
  if (!from) return `Registered as ${statusLabel(to).toLowerCase()}`;
  if (isCurrentStatus(to) && !isCurrentStatus(from)) return "Resumed";
  if (to === "TEMPORARY_STOP") return "Stopped temporarily";
  if (to === "WITHDRAWN") return "Withdrew";
  if (to === "GRADUATED") return "Graduated";
  if (to === "TRANSFERRED") return "Transferred out";
  if (to === "INACTIVE") return "Marked inactive";
  if (to === "ACTIVE" && from === "NEW") return "Started classes";
  return `${statusLabel(from)} → ${statusLabel(to)}`;
}

export const MARKETING_STATUSES = ["ALLOWED", "NOT_ALLOWED", "OPTED_OUT", "INVALID_CONTACT", "DO_NOT_CONTACT"] as const;
export type MarketingStatus = typeof MARKETING_STATUSES[number];
export const MARKETING_LABELS: Record<MarketingStatus, string> = {
  ALLOWED: "Marketing allowed",
  NOT_ALLOWED: "Marketing not allowed",
  OPTED_OUT: "Opted out",
  INVALID_CONTACT: "Invalid contact",
  DO_NOT_CONTACT: "Do not contact",
};
export function isMarketingStatus(value: unknown): value is MarketingStatus {
  return typeof value === "string" && (MARKETING_STATUSES as readonly string[]).includes(value);
}

export const GENDERS = ["MALE", "FEMALE"] as const;
export const GENDER_LABELS: Record<string, string> = { MALE: "Male", FEMALE: "Female" };

/** Digits-only Malaysian mobile key: "+60 12-345 6789" and "012-3456789" match. */
export function phoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("60") ? `0${digits.slice(2)}` : digits;
}

export function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/**
 * DOB wins when present; otherwise the typed birth year. Returns an error
 * message instead of throwing so forms can show it next to the field.
 */
export function resolveBirthYear(input: { birthYear?: string | number | null; dateOfBirth?: string | null }, thisYear: number):
  { birthYear: number | null; dateOfBirth: string | null; error?: { field: "birthYear" | "dateOfBirth"; message: string } } {
  const dob = (input.dateOfBirth ?? "").toString().trim();
  const typed = (input.birthYear ?? "").toString().trim();
  if (dob) {
    if (!validIsoDate(dob)) return { birthYear: null, dateOfBirth: null, error: { field: "dateOfBirth", message: "Use a real date." } };
    const year = Number(dob.slice(0, 4));
    if (year < thisYear - 100 || year > thisYear) return { birthYear: null, dateOfBirth: null, error: { field: "dateOfBirth", message: "Date of birth looks wrong." } };
    if (typed && Number(typed) !== year) return { birthYear: null, dateOfBirth: null, error: { field: "birthYear", message: `Birth year must match the date of birth (${year}).` } };
    return { birthYear: year, dateOfBirth: dob };
  }
  if (!typed) return { birthYear: null, dateOfBirth: null };
  const year = Number(typed);
  if (!Number.isInteger(year) || year < thisYear - 100 || year > thisYear) return { birthYear: null, dateOfBirth: null, error: { field: "birthYear", message: `Enter a four-digit year up to ${thisYear}.` } };
  return { birthYear: year, dateOfBirth: null };
}

function normaliseName(name: string): string {
  return name.toLowerCase().replace(/\b(bin|binti|a\/l|a\/p|s\/o|d\/o)\b/g, " ").replace(/[^a-z0-9一-鿿]+/g, " ").trim().replace(/\s+/g, " ");
}
function tokens(name: string): Set<string> {
  return new Set(normaliseName(name).split(" ").filter(Boolean));
}

export type DuplicateCandidate = { id: string; name: string; chineseName?: string | null; birthYear: number | null; phoneKey: string; parentName?: string };
export type DuplicateMatch = { id: string; name: string; reasons: string[]; strength: "strong" | "possible" };

/**
 * Suggest — never merge — records that may describe the same child.
 * Strong: same normalised name and (same parent mobile or same birth year).
 * Possible: same name alone, or a similar name with the same birth year.
 * Siblings share a mobile and often a generation name, so those alone are not flagged.
 */
export function findDuplicateStudents(input: { name: string; chineseName?: string | null; birthYear: number | null; phoneKey: string }, candidates: DuplicateCandidate[], excludeId?: string): DuplicateMatch[] {
  const name = normaliseName(input.name), words = tokens(input.name);
  const chinese = (input.chineseName ?? "").replace(/\s/g, "");
  const matches: DuplicateMatch[] = [];
  for (const c of candidates) {
    if (c.id === excludeId) continue;
    const reasons: string[] = [];
    const sameName = normaliseName(c.name) === name && name.length > 0;
    const other = tokens(c.name);
    const overlap = [...words].filter(w => w.length > 1 && other.has(w)).length;
    const similar = !sameName && overlap >= 2;
    const samePhone = Boolean(input.phoneKey) && c.phoneKey === input.phoneKey;
    const sameYear = input.birthYear !== null && c.birthYear === input.birthYear;
    const sameChinese = chinese.length > 1 && (c.chineseName ?? "").replace(/\s/g, "") === chinese;
    if (sameName) reasons.push("Same name");
    else if (similar) reasons.push("Similar name");
    if (sameChinese) reasons.push("Same Chinese name");
    if (samePhone) reasons.push("Same parent mobile");
    if (sameYear) reasons.push("Same birth year");
    const nameSignal = sameName || sameChinese;
    if (nameSignal && (samePhone || sameYear)) matches.push({ id: c.id, name: c.name, reasons, strength: "strong" });
    // Siblings often share surname and generation name, so a similar name needs the same birth year.
    else if (nameSignal || (similar && sameYear)) matches.push({ id: c.id, name: c.name, reasons, strength: "possible" });
  }
  return matches.sort((a, b) => (a.strength === b.strength ? a.name.localeCompare(b.name) : a.strength === "strong" ? -1 : 1)).slice(0, 8);
}

export type FieldChange = { field: string; label: string; from: string | null; to: string | null };

/** Compare two flat records and list labelled before/after values for the audit trail. */
export function diffFields(before: Record<string, unknown>, after: Record<string, unknown>, labels: Record<string, string>): FieldChange[] {
  const text = (v: unknown) => v === null || v === undefined || v === "" ? null : String(v);
  return Object.keys(labels).flatMap(field => {
    const from = text(before[field]), to = text(after[field]);
    return from === to ? [] : [{ field, label: labels[field], from, to }];
  });
}

export const STUDENT_FIELD_LABELS: Record<string, string> = {
  name: "Student name", chineseName: "Chinese name", birthYear: "Birth year", dateOfBirth: "Date of birth", gender: "Gender",
  school: "School", schoolLevel: "Standard / form", address: "Address", parentName: "Parent name", parentPhone: "Parent mobile",
  parentEmail: "Parent email", parentTelegram: "Parent Telegram", registeredOn: "Registration date", marketingStatus: "Marketing permission", notes: "Notes",
};

/** Next "S0001"-style code after the highest existing numeric code. */
export function nextStudentCode(existing: (string | null)[]): string {
  const max = existing.reduce((m, code) => {
    const n = code && /^S(\d+)$/.test(code) ? Number(code.slice(1)) : 0;
    return Math.max(m, n);
  }, 0);
  return `S${String(max + 1).padStart(4, "0")}`;
}
