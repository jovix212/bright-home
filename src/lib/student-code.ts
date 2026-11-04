import type { Prisma } from "@/generated/prisma/client";

/** Highest numeric S-code, compared as numbers so S10000 follows S9999. */
export async function nextStudentCodeNumber(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ max: number | null }[]>`SELECT MAX(CAST(SUBSTRING("studentCode" FROM 2) AS INTEGER))::int AS max FROM "Student" WHERE "studentCode" ~ '^S[0-9]+$'`;
  return (Number(rows[0]?.max) || 0) + 1;
}
export function formatStudentCode(n: number) {
  return `S${String(n).padStart(4, "0")}`;
}
