import { z } from "zod";

export type ActionState =
  | { status: "idle" }
  | { status: "error"; message: string; fieldErrors?: Record<string, string> };

export const idleState: ActionState = { status: "idle" };

/** Convert a zod error into per-field messages (first issue per field wins). */
export function toFieldErrors(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
}

export function actionError(message: string): ActionState {
  return { status: "error", message };
}
