import type { Prisma } from "@/generated/prisma/client";

/** "T001"-style teacher ID. A teacher may type it instead of an email address to sign in. */
export function formatTeacherCode(n: number) {
  return `T${String(n).padStart(3, "0")}`;
}
export function isTeacherCode(value: string) {
  return /^T\d{1,6}$/i.test(value.trim());
}
/** Next number after the highest existing numeric code, compared as numbers so T1000 follows T999. */
export async function nextTeacherCodeNumber(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ max: number | null }[]>`SELECT MAX(CAST(SUBSTRING("teacherCode" FROM 2) AS INTEGER))::int AS max FROM "Teacher" WHERE "teacherCode" ~ '^T[0-9]+$'`;
  return (Number(rows[0]?.max) || 0) + 1;
}

// A teacher who signs in with the Teacher ID alone still needs a unique account address in the
// database. It is built from the ID on a reserved domain that can never receive mail, and every
// screen shows it as "Teacher ID T007" rather than as an email.
const ID_ONLY_DOMAIN = "@teacher-id.invalid";
export function teacherIdEmail(code: string) {
  return `${code.trim().toLowerCase()}${ID_ONLY_DOMAIN}`;
}
export function isTeacherIdEmail(email: string) {
  return email.trim().toLowerCase().endsWith(ID_ONLY_DOMAIN);
}
// Tries on the attendance-only page (/teacher) are logged under this prefix plus the Teacher ID typed.
export const ATTEND_PREFIX = "teacher-attendance:";
/**
 * What to show for a sign-in: the email, "Teacher ID T007" when the account has no email, or
 * "Attendance page · Teacher ID T007" for a try on the attendance-only page.
 */
export function signInName(email: string) {
  if (email.startsWith(ATTEND_PREFIX)) {
    const code = email.slice(ATTEND_PREFIX.length);
    return `Attendance page · ${isTeacherCode(code) ? `Teacher ID ${code.toUpperCase()}` : "Teacher ID not recognised"}`;
  }
  return isTeacherIdEmail(email) ? `Teacher ID ${email.trim().split("@")[0].toUpperCase()}` : email;
}
