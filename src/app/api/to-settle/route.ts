import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { FEATURES } from "@/config/features";
import { studentsToSettle, teachersToSettle } from "@/lib/to-settle";
import { currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { cachedMenuCounts, rememberMenuCounts } from "@/lib/menu-counts";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (user.role === "TEACHER") return NextResponse.json({ students: 0, teachers: 0 });
  const hit = cachedMenuCounts(user.id);
  if (hit) return NextResponse.json(hit);
  const month = currentMonth();
  const [students, teachers] = await Promise.all([
    FEATURES.students ? studentsToSettle(user, month).then(d => d.items.length) : 0,
    FEATURES.teachers && await hasPermission(user, "teacher.view") ? teachersToSettle(user, shiftMonth(month, -1), month).then(d => d.items.length) : 0,
  ]);
  const value = { students, teachers };
  rememberMenuCounts(user.id, value);
  return NextResponse.json(value, { headers: { "Cache-Control": "private, no-store" } });
}
