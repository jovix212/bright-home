// Cookie-based flash messaging for toast notifications.
//
// Flow:
//   Server action calls setFlash() before redirect/revalidate.
//   The 'flash' cookie is sent in the response.
//   On the next render, layout reads it via readFlash() and passes to <Toast />.
//   Cookie auto-expires after 10s; client uses the unique id to suppress duplicates.

import { cookies } from "next/headers";

export interface Flash {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

export async function setFlash(
  message: string,
  type: Flash["type"] = "success",
): Promise<void> {
  const c = await cookies();
  const id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  c.set("flash", JSON.stringify({ id, message, type }), {
    maxAge: 10,
    path: "/",
    sameSite: "lax",
  });
}

export async function readFlash(): Promise<Flash | null> {
  const c = await cookies();
  const raw = c.get("flash")?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.id && parsed?.message && parsed?.type) return parsed as Flash;
  } catch {
    /* fall through */
  }
  return null;
}
