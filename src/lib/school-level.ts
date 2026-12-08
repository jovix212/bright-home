// The student's Standard / form must match the fee levels on Subject fees
// ("Standard 1"–"Standard 6", "Form 1"–"Form 5"), or the subject picker and the
// Form filters cannot find the student. Staff pick from a list; typed or imported
// values such as "Tingkatan 1", "T1", "F1", "Darjah 3" or "std3" are mapped to it.
export const SCHOOL_LEVELS = [
  ...Array.from({ length: 6 }, (_, i) => `Standard ${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `Form ${i + 1}`),
] as const;

export function normalizeSchoolLevel(value: string | null | undefined): string | null {
  const raw = (value ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return null;
  const m = raw.toLowerCase().match(/^(tingkatan|ting|form|f|t|standard|std|darjah|d|year|tahun)\.?\s*([1-6])$/);
  if (!m) return raw;
  const secondary = ["tingkatan", "ting", "form", "f", "t"].includes(m[1]);
  const n = Number(m[2]);
  if (secondary) return n <= 5 ? `Form ${n}` : raw;
  return `Standard ${n}`;
}
