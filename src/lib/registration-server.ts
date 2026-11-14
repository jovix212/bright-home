import { prisma } from "./db";
import { findDuplicateStudents } from "./student-lifecycle";

/** Existing students who may be the same child as a registration; staff confirm before approving over a match. */
export async function possibleDuplicates(r: { name: string; chineseName: string | null; birthYear: number | null; phoneKey: string }) {
  const firstWord = r.name.trim().split(/\s+/)[0] ?? "";
  const candidates = await prisma.student.findMany({
    where: { OR: [{ phoneKey: r.phoneKey }, { name: { contains: firstWord, mode: "insensitive" } }, ...(r.chineseName ? [{ chineseName: r.chineseName }] : [])] },
    select: { id: true, name: true, chineseName: true, birthYear: true, phoneKey: true, studentCode: true }, take: 400,
  });
  return findDuplicateStudents(r, candidates).map(m => ({ ...m, code: candidates.find(c => c.id === m.id)?.studentCode ?? "" }));
}
