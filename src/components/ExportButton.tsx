import Link from "next/link";

/**
 * Download link for an Excel export.
 *
 * The caller builds `href` including whatever filters are active — an export
 * that returns different rows than the table above it is a trust problem, so
 * the query the user can see should always be carried through.
 */
export function ExportButton({
  href,
  label = "Export Excel",
  disabled = false,
}: {
  href: string;
  label?: string;
  disabled?: boolean;
}) {
  // h-10 keeps this level with the search box and any filter controls beside it.
  const base =
    "inline-flex items-center gap-1.5 h-10 px-4 text-sm font-medium rounded-xl ring-1 ring-[var(--border)] transition shrink-0";

  const icon = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );

  if (disabled) {
    return (
      <span
        aria-disabled="true"
        title="Nothing to export"
        className={`${base} bg-[var(--surface)] text-[var(--muted-soft)] opacity-60 cursor-not-allowed`}
      >
        {icon}
        {label}
      </span>
    );
  }

  return (
    <Link
      href={href}
      prefetch={false}
      download
      className={`${base} bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[var(--foreground)]`}
    >
      {icon}
      {label}
    </Link>
  );
}
