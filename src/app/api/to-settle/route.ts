import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { studentsToSettle, teachersToSettle } from "@/lib/to-settle";
import { currentMonth, shiftMonth } from "@/lib/teacher-calculation";

// Counts for the menu badges. Recomputed at most every 30 seconds per user so
// moving between pages does not re-run the month's billing preview each time.
const cache = new Map<string, { at: number; value: { students: number; teachers: number } }>();

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (user.role === "TEACHER") return NextResponse.json({ students: 0, teachers: 0 });
  const hit = cache.get(user.id);
  if (hit && Date.now() - hit.at < 30_000) return NextResponse.json(hit.value);
  const month = currentMonth();
  const [students, teachers] = await Promise.all([
    FEATURES.students ? studentsToSettle(user, month).then(d => d.items.length) : 0,
    FEATURES.teachers && await hasPermission(user, "teacher.view") ? teachersToSettle(user, shiftMonth(month, -1), month).then(d => d.items.length) : 0,
  ]);
  const value = { students, teachers };
  cache.set(user.id, { at: Date.now(), value });
  return NextResponse.json(value, { headers: { "Cache-Control": "private, no-store" } });
}
