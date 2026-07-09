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
        className={`px-3 py-2 rounded-lg border border-border transition ${
          page <= 1
            ? "opacity-50 cursor-not-allowed pointer-events-none"
            : "hover:bg-surface-alt"
        }`}
      >
        Prev
      </Link>
      <span className="text-foreground/60">
        {page} of {totalPages}
      </span>
      <Link
        href={makeHref(page + 1)}
        className={`px-3 py-2 rounded-lg border border-border transition ${
          page >= totalPages
            ? "opacity-50 cursor-not-allowed pointer-events-none"
            : "hover:bg-surface-alt"
        }`}
      >
        Next
      </Link>
    </div>
  );
}
