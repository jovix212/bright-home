/** Pure validation for the student import template. Unknown legacy details stay blank. */
import { normalizeSchoolLevel } from "./school-level";
import { MARKETING_LABELS, STATUS_LABELS, phoneKey, resolveBirthYear, validIsoDate, type MarketingStatus, type StudentStatus } from "./student-lifecycle";

export const IMPORT_COLUMNS = [
  "Student name", "Chinese name", "Birth year", "Date of birth", "Gender", "School", "Standard / form",
  "Parent name", "Parent mobile", "Parent email", "Telegram", "Address", "Registration date", "Status", "Marketing permission", "Notes",
] as const;
export const REQUIRED_COLUMNS = ["Student name", "Parent name", "Parent mobile"] as const;
export const IMPORT_EXAMPLE = ["Tan Wei Ming", "陈伟明", "2013", "2013-05-14", "Male", "SJK(C) Example", "Standard 6", "Tan Ah Kow", "012-345 6789", "", "", "", "2025-01-06", "Active", "Marketing allowed", "Example row — delete before importing"];
export const MAX_IMPORT_ROWS = 2000;

export type ImportRow = {
  line: number; name: string; chineseName: string | null; birthYear: number | null; dateOfBirth: string | null; gender: string | null;
  school: string | null; schoolLevel: string | null; parentName: string; parentPhone: string; phoneKey: string; parentEmail: string | null;
  parentTelegram: string | null; address: string | null; registeredOn: string | null; status: StudentStatus; marketingStatus: MarketingStatus; notes: string | null;
  errors: string[]; warnings: string[];
};

const lookup = <T extends string>(labels: Record<T, string>, extra: Record<string, T> = {}) => {
  const map = new Map<string, T>();
  for (const [k, v] of Object.entries(labels) as [T, string][]) { map.set(k.toLowerCase(), k); map.set(v.toLowerCase(), k); }
  for (const [k, v] of Object.entries(extra)) map.set(k.toLowerCase(), v);
  return (value: string) => map.get(value.trim().toLowerCase().replace(/_/g, " ").replace(/\s+/g, " ")) ?? map.get(value.trim().toLowerCase());
};
const statusOf = lookup<StudentStatus>(STATUS_LABELS, { "never attended": "NEVER_ATTENDED", "temporary stop": "TEMPORARY_STOP", stopped: "TEMPORARY_STOP", "temporary_stop": "TEMPORARY_STOP", "never_attended": "NEVER_ATTENDED" });
const marketingOf = lookup<MarketingStatus>(MARKETING_LABELS, { allowed: "ALLOWED", yes: "ALLOWED", "not allowed": "NOT_ALLOWED", no: "NOT_ALLOWED", "opted out": "OPTED_OUT", invalid: "INVALID_CONTACT", "do not contact": "DO_NOT_CONTACT" });

/** Excel date cells arrive as local midnight: shift to noon before reading the UTC date, so any server time zone gives the same day. */
export const excelDate = (d: Date) => new Date(d.getTime() + 12 * 3600_000).toISOString().slice(0, 10);

/**
 * Reads the uploaded file. CSV is decoded as UTF-8 so Chinese text survives (SheetJS would read the bytes as
 * Latin-1) and kept as plain text, so mobiles keep their leading 0 and 09/11/2026 stays day/month.
 */
export function readSpreadsheet(buffer: Buffer, read: (data: Buffer | string, opts: { type: "buffer" | "string"; cellDates: true; raw?: true }) => unknown) {
  const binary = buffer.length > 1 && ((buffer[0] === 0x50 && buffer[1] === 0x4b) || (buffer[0] === 0xd0 && buffer[1] === 0xcf));
  return binary ? read(buffer, { type: "buffer", cellDates: true }) : read(buffer.toString("utf8").replace(/^\uFEFF/, ""), { type: "string", cellDates: true, raw: true });
}

/** A mobile typed into a number-formatted Excel cell loses its leading 0 (0123456789 → 123456789); put it back. */
export function mobileCell(v: unknown): string {
  return typeof v === "number" && /^1\d{7,9}$/.test(String(v)) ? `0${v}` : cell(v);
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return excelDate(v);
  return String(v).trim();
}
/** Excel may store dates as serial numbers; convert 1900-system serials. */
function dateCell(v: unknown): string {
  if (typeof v === "number" && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const s = cell(v);
  const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return dmy ? `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}` : s;
}

export function validateImport(records: Record<string, unknown>[], thisYear: number): { rows: ImportRow[]; missingColumns: string[] } {
  const headers = new Set(records.flatMap(r => Object.keys(r).map(k => k.trim())));
  const missingColumns = REQUIRED_COLUMNS.filter(c => !headers.has(c));
  if (missingColumns.length) return { rows: [], missingColumns };
  const get = (r: Record<string, unknown>, k: string) => { const key = Object.keys(r).find(x => x.trim() === k); return key ? r[key] : undefined; };
  const rows = records.slice(0, MAX_IMPORT_ROWS).map((r, i) => {
    const errors: string[] = [], warnings: string[] = [];
    const name = cell(get(r, "Student name")), parentName = cell(get(r, "Parent name")), parentPhone = mobileCell(get(r, "Parent mobile"));
    if (!name) errors.push("Student name is missing");
    if (!parentName) errors.push("Parent name is missing");
    const key = phoneKey(parentPhone);
    if (key.length < 9 || key.length > 15) errors.push("Parent mobile needs 9–15 digits");
    const by = resolveBirthYear({ birthYear: cell(get(r, "Birth year")), dateOfBirth: dateCell(get(r, "Date of birth")) }, thisYear);
    if (by.error) errors.push(by.error.message);
    else if (by.birthYear === null) warnings.push("No birth year");
    const reg = dateCell(get(r, "Registration date"));
    if (reg && !validIsoDate(reg)) errors.push("Registration date must be a real date");
    const statusText = cell(get(r, "Status"));
    const status = statusText ? statusOf(statusText) : "ACTIVE";
    if (!status) errors.push(`Unknown status “${statusText}” (use ${Object.values(STATUS_LABELS).join(", ")})`);
    const marketingText = cell(get(r, "Marketing permission"));
    const marketing = marketingText ? marketingOf(marketingText) : "NOT_ALLOWED";
    if (!marketing) errors.push(`Unknown marketing permission “${marketingText}” (use Yes or No)`);
    const genderText = cell(get(r, "Gender")).toLowerCase();
    const gender = !genderText ? null : ["m", "male", "lelaki"].includes(genderText) ? "MALE" : ["f", "female", "perempuan"].includes(genderText) ? "FEMALE" : null;
    if (genderText && !gender) warnings.push("Gender not recognised; left blank");
    const email = cell(get(r, "Parent email"));
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Parent email is not valid");
    return { line: i + 2, name, chineseName: cell(get(r, "Chinese name")) || null, birthYear: by.birthYear, dateOfBirth: by.dateOfBirth,
      gender, school: cell(get(r, "School")) || null, schoolLevel: normalizeSchoolLevel(cell(get(r, "Standard / form"))), parentName, parentPhone, phoneKey: key,
      parentEmail: email || null, parentTelegram: cell(get(r, "Telegram")) || null, address: cell(get(r, "Address")) || null,
      registeredOn: reg || null, status: status ?? "ACTIVE", marketingStatus: marketing ?? "NOT_ALLOWED", notes: cell(get(r, "Notes")) || null, errors, warnings } satisfies ImportRow;
  }).filter(r => r.name || r.parentName || r.parentPhone);
  // Duplicates inside the file itself.
  const seen = new Map<string, number>();
  for (const r of rows) {
    const k = `${r.name.toLowerCase().replace(/\s+/g, " ")}|${r.phoneKey}`;
    if (seen.has(k)) r.errors.push(`Same student and mobile as row ${seen.get(k)}`);
    else seen.set(k, r.line);
  }
  return { rows, missingColumns };
}
