import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Lock, X } from 'lucide-react';
import type { WebsiteSettings } from '../types/profile';

// SHA-256 digest of the UI navigation lock passcode (real admin access stays protected by Google Auth + Firestore Rules).
const ADMIN_GATE_HASH = '7850e83feab6c3ccfc3d38abc3e58b0a70c7630a88f0c6436650bf27e8cf61d7';

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface AboutProps {
  settings: WebsiteSettings;
  onNavigate: (path: string) => void;
}

export function About({ settings, onNavigate }: AboutProps) {
  const [lockOpen, setLockOpen] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [lockError, setLockError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const paragraphs = settings.aboutSection
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  useEffect(() => {
    if (!lockOpen) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLockOpen(false);
        setPasscode('');
        setLockError(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [lockOpen]);

  const handleOpenLock = () => {
    setPasscode('');
    setLockError(null);
    setLockOpen(true);
  };

  const handleCloseLock = () => {
    setLockOpen(false);
    setPasscode('');
    setLockError(null);
  };

  const handleUnlock = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = passcode.trim();
    if (!cleaned) {
      setLockError('Enter passcode to continue.');
      return;
    }
    setChecking(true);
    setLockError(null);
    try {
      const hashed = await sha256Hex(cleaned);
      if (hashed !== ADMIN_GATE_HASH) {
        setLockError('Incorrect passcode.');
        setPasscode('');
        inputRef.current?.focus();
        return;
      }
      setLockOpen(false);
      setPasscode('');
      onNavigate('/adminriad');
    } catch {
      setLockError('Could not verify passcode in this browser.');
    } finally {
      setChecking(false);
    }
  };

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

      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="fv-btn-primary rounded-md px-6 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          Explore Directory
        </button>

        <button
          type="button"
          onClick={handleOpenLock}
          aria-label="Open locked admin panel"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#94A3B8]/20 bg-[#0B1220]/70 px-3 py-1.5 font-mono text-[11px] text-[#94A3B8] hover:border-[#00E5FF]/45 hover:text-[#7DD3FC] transition-colors cursor-pointer"
        >
          <Lock className="w-3 h-3" aria-hidden="true" />
          Admin Panel
        </button>
      </div>

      {lockOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#03060E]/90 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-lock-title"
            onClick={handleCloseLock}
          >
            <form
              onSubmit={(e) => void handleUnlock(e)}
              onClick={(e) => e.stopPropagation()}
              className="fv-glass-elevated w-full max-w-xs rounded-lg border border-[#00E5FF]/35 bg-[#070B18] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#7DD3FC]" aria-hidden="true" />
                  <h2 id="admin-lock-title" className="font-mono text-sm font-semibold text-[#F8FAFC]">
                    Admin Panel Locked
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleCloseLock}
                  aria-label="Close passcode prompt"
                  className="w-7 h-7 rounded-md border border-[#94A3B8]/20 text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-gate-passcode" className="block font-mono text-[11px] text-[#94A3B8]">
                  Enter passcode
                </label>
                <input
                  ref={inputRef}
                  id="admin-gate-passcode"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (lockError) setLockError(null);
                  }}
                  placeholder="••••"
                  className="fv-input w-full rounded-md px-3.5 py-2 font-mono text-sm tracking-[0.25em] text-center"
                />
                {lockError && (
                  <p className="font-mono text-[11px] text-rose-300" role="alert">
                    {lockError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCloseLock}
                  className="rounded-md border border-[#94A3B8]/20 px-3 py-1.5 font-mono text-xs text-[#CBD5E1] hover:bg-[#14233C]/60 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={checking || !passcode.trim()}
                  className="fv-btn-primary rounded-md px-4 py-1.5 font-mono text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {checking ? 'Checking…' : 'Unlock'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </main>
  );
}
