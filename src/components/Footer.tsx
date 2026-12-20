interface FooterProps {
  logoText: string;
  footerText: string;
  onNavigate: (path: string) => void;
}

export function Footer({ logoText, footerText, onNavigate }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[#00E5FF]/14 bg-[#070B18]/92 mt-20">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-9 sm:py-11 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-2 max-w-lg">
          <p className="font-mono text-xs sm:text-sm font-bold tracking-[0.14em] text-[#00E5FF]">
            {logoText || 'FAMOUSVERSE'}
          </p>
          <p className="font-mono text-xs text-[#94A3B8] leading-relaxed">
            {footerText}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 font-mono text-xs sm:text-sm text-[#94A3B8]">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
            className="hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0"
          >
            Home
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/about');
            }}
            className="hover:text-[#00E5FF] transition-colors whitespace-nowrap shrink-0"
          >
            About
          </a>
          <span className="text-xs text-[#94A3B8]/70 tabular-nums whitespace-nowrap shrink-0">
            © {year} {logoText || 'FAMOUSVERSE'}
          </span>
        </div>
      </div>
    </footer>
  );
}
