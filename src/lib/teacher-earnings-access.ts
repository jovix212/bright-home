import { getCurrentUser, hasPermission } from "./auth";
import { prisma } from "./db";
import { FEATURES } from "@/config/features";

export type EarningsEntry = "teachers" | "reports" | "export";
export class EarningsReadError extends Error {
  constructor(message: string, public readonly status: 400 | 401 | 403 | 404) { super(message); }
}

/** Entry is selected by the server route, never by a scope/entry query field. */
export async function earningsAccess(entry: EarningsEntry) {
  if (!FEATURES.teachers) throw new EarningsReadError("Not found", 404);
  const user = await getCurrentUser();
  if (!user) throw new EarningsReadError("Sign in to view earnings.", 401);
  if (user.role === "TEACHER") {
    if (entry === "reports") throw new EarningsReadError("Forbidden", 403);
    const own = await prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } });
    if (!own) throw new EarningsReadError("Teacher profile not found.", 404);
    // Preserve the existing linked-own-report export policy.
    return { ownId: own.id, canProfiles: false, canExport: true };
  }
  const [profiles, reports, exporting] = await Promise.all([
    hasPermission(user, "teacher.view"),
    FEATURES.reports ? hasPermission(user, "report.view") : Promise.resolve(false),
    hasPermission(user, "data.export"),
  ]);
  if (entry === "teachers" && !profiles) throw new EarningsReadError("Forbidden", 403);
  if (entry === "reports" && !FEATURES.reports) throw new EarningsReadError("Not found", 404);
  if (entry === "reports" && !reports) throw new EarningsReadError("Forbidden", 403);
  if (entry === "export" && (!exporting || (!profiles && !reports))) throw new EarningsReadError("Forbidden", 403);
  return { ownId: null, canProfiles: profiles, canExport: exporting };
}
