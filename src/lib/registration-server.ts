import { prisma } from "./db";
import { findDuplicateStudents } from "./student-lifecycle";

/** Existing students who may be the same child as a registration; staff confirm before approving over a match. */
export async function possibleDuplicates(r: { name: string; chineseName: string | null; birthYear: number | null; phoneKey: string }) {
  const words = [...new Set(r.name.trim().split(/\s+/).filter(w => w.length > 1))].slice(0, 8), firstWord = words[0] ?? "";
  const select = { id: true, name: true, chineseName: true, birthYear: true, phoneKey: true, studentCode: true } as const;
  // Everything that can make a match on its own account: the same mobile, the same Chinese name, the same
  // name, or a shared word in the same birth year. One birth year is a small group, so this is never cut off.
  const strong = await prisma.student.findMany({
    where: { OR: [{ phoneKey: r.phoneKey }, { name: { equals: r.name.trim(), mode: "insensitive" } }, ...(r.chineseName ? [{ chineseName: r.chineseName }] : []),
      ...(r.birthYear !== null && words.length ? [{ birthYear: r.birthYear, OR: words.map(w => ({ name: { contains: w, mode: "insensitive" as const } })) }] : [])] },
    select, take: 1000,
  });
  // Then names that only differ in spacing or punctuation. A common first word can match hundreds, so this part is capped.
  const loose = firstWord ? await prisma.student.findMany({ where: { name: { contains: firstWord, mode: "insensitive" }, id: { notIn: strong.map(s => s.id) } }, select, take: 400 }) : [];
  const candidates = [...strong, ...loose];
  return findDuplicateStudents(r, candidates).map(m => ({ ...m, code: candidates.find(c => c.id === m.id)?.studentCode ?? "" }));
}
