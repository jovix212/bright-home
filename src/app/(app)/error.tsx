"use client";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="px-4 md:px-10 py-24 max-w-xl mx-auto text-center space-y-4">
      <h2 className="text-xl font-semibold">Something went wrong</h2>
      <p className="text-sm text-[var(--muted)]">
        The action could not be completed. Your data has not been changed.
        {error.digest ? ` (ref: ${error.digest})` : ""}
      </p>
      <button
        onClick={reset}
        className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
      >
        Try again
      </button>
    </div>
  );
}
