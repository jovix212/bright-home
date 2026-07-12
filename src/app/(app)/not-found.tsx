import Link from "next/link";

export default function NotFound() {
  return (
    <div className="px-4 md:px-10 py-24 max-w-xl mx-auto text-center space-y-4">
      <h2 className="text-xl font-semibold">This record doesn&apos;t exist or was deleted.</h2>
      <p className="text-sm text-[var(--muted)]">
        It may have been removed or the link is broken. You can go back to the main page.
      </p>
      <Link
        href="/"
        className="inline-block px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
      >
        Back to home
      </Link>
    </div>
  );
}
