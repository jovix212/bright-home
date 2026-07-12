import { Skeleton } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto space-y-6 pt-8">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-20" />
          </div>
        ))}
      </div>
      <Skeleton className="h-10 w-full max-w-md" />
      <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
        <div className="divide-y divide-border">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="px-5 py-4">
              <Skeleton className="h-5 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
