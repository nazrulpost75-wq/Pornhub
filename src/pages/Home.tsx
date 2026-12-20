import { useState } from 'react';
import { ProfileGrid } from '../components/ProfileGrid';
import { ProfileModal } from '../components/ProfileModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { usePeople } from '../hooks/usePeople';
import type { PersonProfile, WebsiteSettings } from '../types/profile';

const HERO_BACKDROP = '/src/assets/images/hero_glass_horizon_1797757164608.jpg';

interface HomeProps {
  settings: WebsiteSettings;
}

export function Home({ settings }: HomeProps) {
  const { people, loading, loadingMore, hasMore, error, loadMore, reload, registerView } =
    usePeople();
  const [selectedPerson, setSelectedPerson] = useState<PersonProfile | null>(null);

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

      {/* Published Profiles Directory — no search, no categories */}
      <section aria-labelledby="directory-heading" className="space-y-5">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#00E5FF]/18 pb-3">
          <h2
            id="directory-heading"
            className="font-mono text-base sm:text-lg font-semibold text-[#F8FAFC]"
          >
            <span className="text-[#00E5FF] mr-2" aria-hidden="true">&gt;</span>
            Published Profiles
          </h2>
          {!loading && people.length > 0 && (
            <p className="font-mono text-xs text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0">
              {people.length} {people.length === 1 ? 'record' : 'records'}
            </p>
          )}
        </div>

        <ProfileGrid
          people={people}
          loading={loading}
          loadingMore={loadingMore}
          hasMore={hasMore}
          error={error}
          onSelect={handleSelectProfile}
          onLoadMore={() => void loadMore()}
          onRetry={() => void reload()}
        />
      </section>

      <ProfileModal person={selectedPerson} onClose={() => setSelectedPerson(null)} />
    </main>
  );
}
