import { Skeleton } from "@/components/ui/controls";

export default function TierListLoading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-2 h-7 w-48" />
      <div className="mt-5 grid gap-px overflow-hidden rounded-lg border border-border">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-none" />
        ))}
      </div>
    </div>
  );
}
