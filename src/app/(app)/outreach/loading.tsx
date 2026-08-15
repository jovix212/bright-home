import { Skeleton } from "@/components/Skeleton";

export default function OutreachLoading() {
  return (
    <div className="px-4 md:px-10 pt-10 pb-12 max-w-5xl mx-auto">
      <div className="mb-8 space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-8">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}
