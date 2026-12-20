import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { ProfileGrid } from '../components/ProfileGrid';
import { ProfileModal } from '../components/ProfileModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AdsterraFrameAd } from '../components/AdsterraAds';
import { usePeople } from '../hooks/usePeople';
import type { PersonProfile, WebsiteSettings } from '../types/profile';
import { matchesProfileSearch } from '../utils/validation';

const HERO_BACKDROP = '/src/assets/images/hero_glass_horizon_1797757164608.jpg';

interface HomeProps {
  settings: WebsiteSettings;
}

export function Home({ settings }: HomeProps) {
  const {
    people,
    loading,
    loadingMore,
    loadingSearchIndex,
    hasMore,
    error,
    loadMore,
    ensureAllLoaded,
    reload,
    registerView,
  } = usePeople();
  const [selectedPerson, setSelectedPerson] = useState<PersonProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isSearching = searchQuery.trim().length > 0;

  useEffect(() => {
    if (isSearching && hasMore) {
      void ensureAllLoaded();
    }
  }, [ensureAllLoaded, hasMore, isSearching]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (selectedPerson) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPerson]);

  const filteredPeople = useMemo(() => {
    if (!isSearching) return people;
    return people.filter((person) => matchesProfileSearch(person, searchQuery));
  }, [isSearching, people, searchQuery]);

  const handleSelectProfile = (person: PersonProfile) => {
    setSelectedPerson(person);
    void registerView(person.id);
  };

  return (
    <main className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 pt-6 sm:pt-9 pb-8 space-y-9 sm:space-y-12">
      {/* Terminal window hero */}
      <section className="relative rounded-lg overflow-hidden border border-[#00E5FF]/28 bg-[#070B18] shadow-[0_24px_60px_-24px_rgba(0,0,0,0.9)]">
        {/* Authentic terminal titlebar */}
        <div className="relative z-10 fv-terminal-bar px-4 py-2.5 flex items-center justify-between gap-4 font-mono text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/75" />
          </div>
          <span className="truncate text-[#7DD3FC]">~/famousverse/directory</span>
          <span className="hidden sm:inline text-[#94A3B8]/60 tabular-nums shrink-0">
            {loading ? 'loading' : `${people.length} loaded`}
          </span>
        </div>

        <div className="relative">
          <img
            src={HERO_BACKDROP}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover opacity-40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#070B18]/94 via-[#070B18]/80 to-[#070B18]/55"
          />

          <div className="relative px-5 py-9 sm:px-10 sm:py-14 lg:py-16 max-w-3xl space-y-4">
            <p className="font-mono text-xs sm:text-sm text-[#00E5FF]">
              $ cat mission.txt
            </p>
            <h1 className="font-mono text-3xl sm:text-5xl lg:text-[3.25rem] font-bold tracking-tight leading-[1.08] fv-gradient-text">
              {settings.websiteName || 'FAMOUSVERSE'}
              <span className="fv-cursor" aria-hidden="true" />
            </h1>
            <p className="font-mono text-xs sm:text-base text-[#CBD5E1] leading-relaxed max-w-xl">
              {settings.tagline}
            </p>
            <div className="pt-1">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </section>

      {settings.adsterraConfig.enabled &&
        settings.adsterraConfig.topBanner.enabled &&
        settings.adsterraConfig.topBanner.code.trim().length > 0 && (
          <AdsterraFrameAd
            title="Top Banner"
            code={settings.adsterraConfig.topBanner.code}
            width={settings.adsterraConfig.topBanner.width}
            height={settings.adsterraConfig.topBanner.height}
            variant="banner"
          />
        )}

      {/* Published Profiles Directory */}
      <section aria-labelledby="directory-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#00E5FF]/18 pb-4">
          <div className="flex items-baseline justify-between sm:justify-start gap-4">
            <h2
              id="directory-heading"
              className="font-mono text-base sm:text-lg font-semibold text-[#F8FAFC]"
            >
              <span className="text-[#00E5FF] mr-2" aria-hidden="true">&gt;</span>
              Published Profiles
            </h2>
            {!loading && people.length > 0 && (
              <p className="font-mono text-xs text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
                {isSearching
                  ? `${filteredPeople.length} ${filteredPeople.length === 1 ? 'match' : 'matches'}`
                  : `${people.length} ${people.length === 1 ? 'record' : 'records'}`}
              </p>
            )}
          </div>

          <div className="relative w-full sm:w-80 md:w-96">
            <Search
              className="w-4 h-4 text-[#00E5FF]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              role="searchbox"
              inputMode="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (searchQuery) {
                    setSearchQuery('');
                  } else {
                    searchInputRef.current?.blur();
                  }
                }
              }}
              placeholder="Search name, profession, country..."
              aria-label="Search published profiles"
              className="fv-input w-full rounded-md pl-10 pr-10 py-2.5 font-mono text-xs sm:text-sm placeholder:text-[#94A3B8]/65"
            />
            {loadingSearchIndex ? (
              <Loader2
                className="w-4 h-4 text-[#00E5FF] animate-spin absolute right-3 top-1/2 -translate-y-1/2"
                aria-label="Searching full directory"
              />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#00E5FF]/15 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded border border-[#94A3B8]/25 bg-[#070B18]/70 font-mono text-[10px] text-[#94A3B8]/70"
              >
                /
              </kbd>
            )}
          </div>
        </div>

        <ProfileGrid
          people={filteredPeople}
          loading={loading}
          loadingMore={loadingMore}
          hasMore={hasMore}
          error={error}
          searchQuery={searchQuery}
          onClearSearch={() => setSearchQuery('')}
          onSelect={handleSelectProfile}
          onLoadMore={() => void loadMore()}
          onRetry={() => void reload()}
        />
      </section>

      {settings.adsterraConfig.enabled &&
        settings.adsterraConfig.inFeedNative.enabled &&
        settings.adsterraConfig.inFeedNative.code.trim().length > 0 && (
          <AdsterraFrameAd
            title="Native Banner"
            code={settings.adsterraConfig.inFeedNative.code}
            variant="native"
          />
        )}

      <ProfileModal person={selectedPerson} onClose={() => setSelectedPerson(null)} />
    </main>
  );
}
