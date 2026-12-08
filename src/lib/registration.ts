/**
 * Pure rules for the public registration form (/register). A parent fills it in;
 * nothing becomes a student until staff approve it. No database access here, so
 * tests can load it directly.
 */
import { normalizeSchoolLevel } from "./school-level";
import { GENDERS, phoneKey, resolveBirthYear } from "./student-lifecycle";

/** Registrations one device address may send in the window. */
export const REGISTRATION_MAX_PER_IP = 5;
export const REGISTRATION_WINDOW_MS = 60 * 60_000;
/** Once this many are waiting, the form asks parents to contact the centre instead. */
export const REGISTRATION_MAX_PENDING = 300;

export type RegistrationData = {
  name: string; chineseName: string | null; birthYear: number; dateOfBirth: string | null; gender: string | null;
  school: string | null; schoolLevel: string | null; address: string | null;
  parentName: string; parentPhone: string; phoneKey: string; parentEmail: string | null;
  secondName: string | null; secondRelation: string | null; secondPhone: string | null;
  subjects: string | null; notes: string | null; marketingConsent: boolean;
};
export type RegistrationParse = { ok: true; data: RegistrationData } | { ok: false; fieldErrors: Record<string, string> };

const validMobile = (v: string) => { const k = phoneKey(v); return k.length >= 9 && k.length <= 15; };

export function parseRegistration(get: (key: string) => string, thisYear: number): RegistrationParse {
  const text = (key: string, max: number) => get(key).trim().slice(0, max);
  const optional = (key: string, max: number) => text(key, max) || null;
  const errors: Record<string, string> = {};
  const name = text("name", 160), parentName = text("parentName", 160), parentPhone = text("parentPhone", 40);
  const gender = text("gender", 10), parentEmail = optional("parentEmail", 200), secondPhone = optional("secondPhone", 40);
  if (!name) errors.name = "Enter the student's full name.";
  if (!parentName) errors.parentName = "Enter the parent or guardian's name.";
  if (!validMobile(parentPhone)) errors.parentPhone = "Enter a mobile number with 9–15 digits.";
  if (gender && !(GENDERS as readonly string[]).includes(gender)) errors.gender = "Choose a listed option.";
  if (parentEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) errors.parentEmail = "Enter a valid email or leave it blank.";
  if (secondPhone && !validMobile(secondPhone)) errors.secondPhone = "Enter a mobile number with 9–15 digits, or leave it blank.";
  else if (secondPhone && phoneKey(secondPhone) === phoneKey(parentPhone)) errors.secondPhone = "This is the same as the first mobile number.";
  const year = resolveBirthYear({ birthYear: text("birthYear", 4), dateOfBirth: text("dateOfBirth", 10) }, thisYear);
  if (year.error) errors[year.error.field] = year.error.message;
  else if (year.birthYear === null) errors.birthYear = "Enter the year the student was born.";
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, data: {
    name, chineseName: optional("chineseName", 60), birthYear: year.birthYear!, dateOfBirth: year.dateOfBirth, gender: gender || null,
    school: optional("school", 160), schoolLevel: normalizeSchoolLevel(optional("schoolLevel", 40)), address: optional("address", 300),
    parentName, parentPhone, phoneKey: phoneKey(parentPhone), parentEmail,
    secondName: secondPhone ? optional("secondName", 160) : null, secondRelation: secondPhone ? optional("secondRelation", 60) : null, secondPhone,
    subjects: optional("subjects", 300), notes: optional("notes", 1000), marketingConsent: get("marketingConsent") === "yes",
  } };
}
