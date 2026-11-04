"use client";

import { useEffect } from "react";
import { markStudentRemarksRead } from "@/app/actions/students";

/** Marks the shown remarks as read once the tab is on screen. The "New" tags
 *  stay for this visit so the reader can still see what was new. */
export function MarkRemarksRead({ studentId, seenAt }: { studentId: string; seenAt: string }) {
  useEffect(() => { markStudentRemarksRead(studentId, seenAt).catch(() => {}); }, [studentId, seenAt]);
  return null;
}
