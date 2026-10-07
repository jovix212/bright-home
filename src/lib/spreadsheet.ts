/** Prevent spreadsheet applications from evaluating exported user text as a formula. */
export function spreadsheetText(value: string | null | undefined): string {
  const text = value ?? "";
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}
