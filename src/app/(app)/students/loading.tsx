import { Skeleton } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto space-y-5 pt-8">
      <div className="space-y-2">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
        <div className="px-5 py-3 border-b border-border">
          <Skeleton className="h-4 w-full" />
        </div>
        <div className="divide-y divide-border">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="px-5 py-4 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
