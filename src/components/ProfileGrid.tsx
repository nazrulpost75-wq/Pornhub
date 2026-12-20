import { Loader2, SearchX, Users } from 'lucide-react';
import type { PersonProfile } from '../types/profile';
import { ProfileCard } from './ProfileCard';
import { LoadingSkeleton } from './LoadingSkeleton';

interface ProfileGridProps {
  people: PersonProfile[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  searchQuery?: string;
  onClearSearch?: () => void;
  onSelect: (person: PersonProfile) => void;
  onLoadMore: () => void;
  onRetry: () => void;
}

export function ProfileGrid({
  people,
  loading,
  loadingMore,
  hasMore,
  error,
  searchQuery = '',
  onClearSearch,
  onSelect,
  onLoadMore,
  onRetry,
}: ProfileGridProps) {
  const isSearching = searchQuery.trim().length > 0;

  if (loading) {
    return <LoadingSkeleton count={8} />;
  }

  if (error && people.length === 0) {
    return (
      <div className="fv-glass rounded-lg p-8 sm:p-12 text-center max-w-xl mx-auto">
        <h3 className="font-mono text-base font-semibold text-[#F8FAFC] mb-2">
          Could not load directory
        </h3>
        <p className="font-mono text-xs sm:text-sm text-[#94A3B8] mb-6 leading-relaxed">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="fv-btn-primary rounded-md px-5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (people.length === 0) {
    if (isSearching) {
      return (
        <div className="fv-glass rounded-lg p-10 sm:p-14 text-center max-w-xl mx-auto">
          <div className="w-11 h-11 rounded-md border border-[#00E5FF]/30 bg-[#070B18] flex items-center justify-center mx-auto mb-4">
            <SearchX className="w-5 h-5 text-[#00E5FF]" />
          </div>
          <h3 className="font-mono text-base sm:text-lg font-semibold text-[#F8FAFC] mb-2">
            No matching profiles
          </h3>
          <p className="font-mono text-xs text-[#94A3B8] leading-relaxed mb-5 break-words">
            No published record matched <span className="text-[#7DD3FC]">&ldquo;{searchQuery.trim()}&rdquo;</span>.
          </p>
          {onClearSearch && (
            <button
              type="button"
              onClick={onClearSearch}
              className="fv-glass rounded-md px-5 py-2 font-mono text-xs font-medium text-[#7DD3FC] border border-[#00E5FF]/35 hover:border-[#00E5FF] hover:text-[#F8FAFC] hover:bg-[#00E5FF]/10 transition-colors cursor-pointer"
            >
              Clear Search
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="fv-glass rounded-lg p-10 sm:p-14 text-center max-w-xl mx-auto">
        <div className="w-11 h-11 rounded-md border border-[#00E5FF]/30 bg-[#070B18] flex items-center justify-center mx-auto mb-4">
          <Users className="w-5 h-5 text-[#00E5FF]" />
        </div>
        <h3 className="font-mono text-base sm:text-lg font-semibold text-[#F8FAFC] mb-2">
          No published records found
        </h3>
        <p className="font-mono text-xs text-[#94A3B8] leading-relaxed">
          Published profiles will appear here as soon as they are curated and released.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6">
        {people.map((person) => (
          <ProfileCard key={person.id} person={person} onSelect={onSelect} />
        ))}
      </div>

      {error && (
        <p className="text-center font-mono text-xs text-rose-300" role="alert">
          {error}
        </p>
      )}

      {hasMore && !isSearching && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="fv-glass inline-flex items-center justify-center gap-2.5 rounded-md px-7 py-3 font-mono text-xs sm:text-sm font-medium text-[#7DD3FC] border border-[#00E5FF]/35 hover:border-[#00E5FF] hover:text-[#F8FAFC] hover:bg-[#00E5FF]/10 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed min-h-[44px]"
          >
            {loadingMore && <Loader2 className="w-4 h-4 animate-spin text-[#00E5FF]" />}
            {loadingMore ? 'Loading more profiles…' : 'Load More Profiles'}
          </button>
        </div>
      )}
    </div>
  );
}
