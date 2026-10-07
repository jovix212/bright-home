/**
 * Parse `from`/`to` query params (YYYY-MM-DD) into a Prisma date filter.
 *
 * Why this exists rather than `new Date(from)`:
 *
 * `new Date("2026-08-01")` is parsed as **UTC** midnight. Dates stored by this
 * app are local-time instants, so in UTC+8 a record dated 1 Aug sits at
 * 2026-07-31T16:00Z — earlier than a `gte` of 2026-08-01T00:00Z, and therefore
 * silently excluded from its own month. The dashboard counted such a record and
 * the filtered list did not.
 *
 * Splitting the string and building a local Date fixes both ends: `from` starts
 * at local 00:00:00.000 and `to` ends at local 23:59:59.999, so a range is
 * inclusive of both days as a human would read it.
 *
 * Used by the expenses page and its export route — they must agree, or the
 * spreadsheet stops matching the screen.
 */
export function parseDateRange(
  from?: string | null,
  to?: string | null,
): { gte?: Date; lte?: Date } | undefined {
  const gte = startOfLocalDay(from);
  const lte = endOfLocalDay(to);
  if (!gte && !lte) return undefined;
  return { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
}

export function isValidDateInput(value: string): boolean {
  return parts(value) !== null;
}

export function pageNumber(value?: string): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 1_000_000 ? page : 1;
}

function parts(value?: string | null): [number, number, number] | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const result: [number, number, number] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const date = new Date(result[0], result[1], result[2]);
  return date.getFullYear() === result[0] && date.getMonth() === result[1] && date.getDate() === result[2]
    ? result
    : null;
}

function startOfLocalDay(value?: string | null): Date | undefined {
  const p = parts(value);
  return p ? new Date(p[0], p[1], p[2], 0, 0, 0, 0) : undefined;
}

function endOfLocalDay(value?: string | null): Date | undefined {
  const p = parts(value);
  return p ? new Date(p[0], p[1], p[2], 23, 59, 59, 999) : undefined;
}
