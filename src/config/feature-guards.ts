import { notFound } from "next/navigation";
import { FEATURES, type ModuleKey } from "./features";

// Route guard for a module's pages: renders the 404 page when the module is
// switched off, so direct URLs can't reach a hidden feature.
export function requireFeature(key: ModuleKey): void {
  if (!FEATURES[key]) notFound();
}

// Same guard for API route handlers, which need a Response instead of a render.
export function featureDisabledResponse(key: ModuleKey): Response | null {
  if (FEATURES[key]) return null;
  return new Response("Not found", { status: 404 });
}
