interface LoadingSkeletonProps {
  count?: number;
}

export function LoadingSkeleton({ count = 8 }: LoadingSkeletonProps) {
  return (
    <div
      className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6"
      aria-busy="true"
      aria-label="Loading profiles"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-lg overflow-hidden border border-[#00E5FF]/14 bg-[#0B1220]/80"
        >
          <div className="h-7 fv-terminal-bar" />
          <div className="aspect-[3/4] w-full fv-skeleton" />
          <div className="p-3 sm:p-3.5 space-y-2 border-t border-[#94A3B8]/10">
            <div className="h-3.5 w-3/4 rounded-sm fv-skeleton" />
            <div className="h-3 w-1/2 rounded-sm fv-skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}
