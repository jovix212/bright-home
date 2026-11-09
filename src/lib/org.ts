import { prisma } from "./db";

// Self-healing upsert: ensures an orgSettings row exists.
//
// The created row is deliberately BLANK. This is per-instance data — the owner
// fills it in via Settings → Organisation. Do not reintroduce a real client's
// name, address, email or bank account here: every fresh deployment (demo
// instances included) would come up wearing that client's identity.
export async function getOrgSettings() {
  return prisma.orgSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

/**
 * The same settings without the logo. The logo is stored inline and can be a few MB, so pages that never
 * print it (the app frame on every page, exports, the Counter) skip reading it.
 */
export async function getOrgSettingsWithoutLogo() {
  return prisma.orgSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
    omit: { logoUrl: true },
  });
}

/**
 * Branding for the app chrome (sidebar), as opposed to the branding that prints
 * on documents.
 *
 * Both fields fall back to the business name so an instance that has only ever
 * filled in "Business name" still gets a correctly branded sidebar — existing
 * instances need no data entry after this column was added.
 */
export function appIdentity(org: { name: string; appName: string; appInitials: string }) {
  const name = org.appName.trim() || org.name.trim() || "Your Business";
  const initials = org.appInitials.trim() || deriveInitials(name);
  return { appName: name, appInitials: initials };
}

// "Bright Home" → "BH", "Sunrise" → "SU". Capped at 2 characters so it fits
// the fixed-size sidebar badge.
function deriveInitials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
