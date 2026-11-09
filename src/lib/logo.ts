/** Logo rules shared by the settings form (checks on pick) and the save action (checks again on the server). */
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/svg+xml"] as const;
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export function logoProblem(file: { type: string; size: number }): string | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return "The logo must be a PNG, JPG or SVG image.";
  if (file.size > MAX_LOGO_BYTES) return `The logo is ${(file.size / 1024 / 1024).toFixed(1)} MB. Use one under 2 MB (resize or export it smaller).`;
  return null;
}
