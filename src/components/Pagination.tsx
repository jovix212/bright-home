import Link from "next/link";

export function Pagination({
  page,
  totalPages,
  makeHref,
}: {
  page: number;
  totalPages: number;
  makeHref: (p: number) => string;
}) {
  if (totalPages <= 1) {
    return null;
  }

  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <Link
        href={makeHref(page - 1)}
        aria-disabled={page <= 1}
        className={`px-3 py-2 rounded-lg border border-border transition ${
          page <= 1
            ? "opacity-50 cursor-not-allowed pointer-events-none"
            : "hover:bg-[var(--surface-soft)]"
        }`}
      >
        Prev
      </Link>
      <span className="text-[var(--muted)]">
        {page} of {totalPages}
      </span>
      <Link
        href={makeHref(page + 1)}
        aria-disabled={page >= totalPages}
        className={`px-3 py-2 rounded-lg border border-border transition ${
          page >= totalPages
            ? "opacity-50 cursor-not-allowed pointer-events-none"
            : "hover:bg-[var(--surface-soft)]"
        }`}
      >
        Next
      </Link>
    </div>
  );
}
