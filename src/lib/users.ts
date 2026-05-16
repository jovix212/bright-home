import { prisma } from "./db";
import type { CreatorBadge } from "@/components/CreatorChip";
export type { CreatorBadge } from "@/components/CreatorChip";

export async function loadCreators(ids: (string | null | undefined)[]): Promise<Map<string, CreatorBadge>> {
  const unique = Array.from(new Set(ids.filter((v): v is string => Boolean(v))));
  if (unique.length === 0) return new Map();
  const users = await prisma.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, email: true, name: true, active: true },
  });
  return new Map(users.map((u) => [u.id, u]));
}
