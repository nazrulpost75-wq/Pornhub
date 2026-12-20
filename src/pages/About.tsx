import type { WebsiteSettings } from '../types/profile';

interface AboutProps {
  settings: WebsiteSettings;
  onNavigate: (path: string) => void;
}

export function About({ settings, onNavigate }: AboutProps) {
  const paragraphs = settings.aboutSection
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <main className="mx-auto max-w-[920px] px-4 sm:px-6 lg:px-8 pt-8 sm:pt-14 pb-12 space-y-10">
      <div className="fv-glass rounded-lg overflow-hidden">
        <div className="fv-terminal-bar px-4 py-2.5 flex items-center justify-between gap-4 font-mono text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/75" />
          </div>
          <span className="truncate text-[#7DD3FC]">~/famousverse/about.md</span>
          <span className="shrink-0 text-[#94A3B8]/60">read-only</span>
        </div>

        <div className="p-6 sm:p-10 space-y-6">
          <header className="space-y-3 border-b border-[#00E5FF]/14 pb-6">
            <h1 className="font-mono text-2xl sm:text-4xl font-bold tracking-tight fv-gradient-text">
              About {settings.websiteName || 'FAMOUSVERSE'}
              <span className="fv-cursor" aria-hidden="true" />
            </h1>
            <p className="font-mono text-xs sm:text-sm text-[#CBD5E1] leading-relaxed max-w-2xl">
              {settings.tagline}
            </p>
          </header>

          <section className="space-y-4">
            {paragraphs.map((text, idx) => (
              <p key={idx} className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
                {text}
              </p>
            ))}
          </section>
        </div>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-2 border-t border-[#00E5FF]/22 pt-4">
          <h2 className="font-mono text-sm font-semibold text-[#F8FAFC]">
            01. Focused Discovery
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Every published portrait appears directly on the homepage—free from algorithmic clutter,
            distracting popups, or fragmented feeds.
          </p>
        </div>
        <div className="space-y-2 border-t border-[#00E5FF]/22 pt-4">
          <h2 className="font-mono text-sm font-semibold text-[#F8FAFC]">
            02. Structured Records
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Biographies organize early life, education, career milestones, links, achievements,
            awards, quotes, and timelines in a consistent popup reader.
          </p>
        </div>
        <div className="space-y-2 border-t border-[#00E5FF]/22 pt-4">
          <h2 className="font-mono text-sm font-semibold text-[#F8FAFC]">
            03. Verified Attribution
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            External source references and image licensing credits are preserved alongside every
            reviewed profile drawn from open public archives.
          </p>
        </div>
      </section>

      <div>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="fv-btn-primary rounded-md px-6 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          Explore Directory
        </button>
      </div>
    </main>
  );
}
