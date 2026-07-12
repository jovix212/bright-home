export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border px-4 py-3 text-sm"
      style={{ color: "var(--danger)", borderColor: "rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.06)" }}
    >
      {message}
    </div>
  );
}
