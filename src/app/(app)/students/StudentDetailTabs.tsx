"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { safeReturnLocation } from "@/lib/return-location";
import { validMonth } from "@/lib/tuition-calculation";

/** Keep older receipt/account bookmarks usable after moving Account to a tab. */
export function StudentAccountAnchor({ studentId, tab }: { studentId: string; tab: string }) {
  const router = useRouter();
  const restored = useRef<string | null>(null);
  useEffect(() => {
    if (window.location.hash !== "#student-account" || tab === "account" || restored.current === studentId) return;
    const existing = new URLSearchParams(window.location.search);
    const query = new URLSearchParams({ tab: "account" });
    const month = existing.get("month");
    if (month && validMonth(month)) query.set("month", month);
    if (existing.get("activity") === "payments") query.set("activity", "payments");
    const destination = safeReturnLocation(`/students/${encodeURIComponent(studentId)}?${query}`);
    if (destination) {
      restored.current = studentId;
      router.replace(destination);
    }
  }, [studentId, tab, router]);
  return null;
}
