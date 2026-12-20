import { Terminal } from 'lucide-react';

interface NavbarProps {
  logoText: string;
  currentPath: string;
  onNavigate: (path: string) => void;
}

export function Navbar({ logoText, currentPath, onNavigate }: NavbarProps) {
  const isHome = currentPath === '/';
  const isAbout = currentPath === '/about';

  return (
    <header className="sticky top-0 z-40 fv-glass-nav">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2 font-mono text-base sm:text-lg font-bold tracking-[0.12em] fv-gradient-text whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]/60 rounded"
        >
          <Terminal className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
          <span>{logoText || 'FAMOUSVERSE'}</span>
        </a>

        <nav className="flex items-center gap-5 sm:gap-8 font-mono" aria-label="Primary">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className={`relative py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]/60 rounded ${
              isHome ? 'text-[#00E5FF]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            Home
            {isHome && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#00E5FF]"
              />
            )}
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/about');
            }}
            className={`relative py-2 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]/60 rounded ${
              isAbout ? 'text-[#00E5FF]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            About
            {isAbout && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#00E5FF]"
              />
            )}
          </a>
        </nav>
      </div>
    </header>
  );
}
