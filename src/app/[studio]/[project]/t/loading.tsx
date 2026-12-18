import { Skeleton } from "@/components/ui/controls";

export default function TierListsLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-2 h-7 w-32" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-56 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
