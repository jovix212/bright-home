// Subjects are told apart by name everywhere staff choose them. Two subjects with
// the same name (e.g. two "Mathematics") looked identical, so a teacher set to teach
// one was refused for students enrolled in the other. New duplicates are refused
// (createSubject / updateSubject); existing ones show their code beside the name.
export const subjectNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

/** Ids of subjects whose name another subject in the list also uses. */
export function sharedSubjectNames(subjects: { id: string; name: string }[]) {
  const count = new Map<string, number>();
  for (const s of new Map(subjects.map(s => [s.id, s])).values()) count.set(subjectNameKey(s.name), (count.get(subjectNameKey(s.name)) ?? 0) + 1);
  return new Set(subjects.filter(s => (count.get(subjectNameKey(s.name)) ?? 0) > 1).map(s => s.id));
}

/** "Mathematics", or "Mathematics (F2-MM)" when another subject has the same name. */
export const subjectLabel = (s: { id: string; name: string; code: string }, shared: Set<string>) => shared.has(s.id) ? `${s.name} (${s.code})` : s.name;
