import Link from "next/link";

// Unknown addresses outside the signed-in app (the app has its own version).
export default function NotFound() {
  return <main className="min-h-screen grid place-items-center bg-[var(--background)] px-4 text-[var(--foreground)]">
    <div className="max-w-md text-center space-y-4">
      <h1 className="text-xl font-semibold">This page isn&apos;t available</h1>
      <p className="text-sm text-[var(--muted)]">The link may be wrong or the page may have moved.</p>
      <Link href="/" className="inline-block px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium">Go to the home page</Link>
    </div>
  </main>;
}
