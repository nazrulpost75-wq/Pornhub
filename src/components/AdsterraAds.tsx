import { useEffect, useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import type { AdsterraConfig } from '../types/profile';
import {
  buildAdFrameSrcDoc,
  extractHttpsScriptUrl,
  sanitizeAdUrl,
} from '../utils/adsterra';

interface AdsterraFrameAdProps {
  title: string;
  code: string;
  width?: number;
  height?: number;
  variant?: 'banner' | 'native';
}

/**
 * Renders an Adsterra Banner or Native Banner snippet inside a sandboxed iframe
 * (without allow-same-origin) so document.write() invoke.js ads work reliably in React
 * while remaining isolated from the app DOM and Firebase Auth storage.
 */
export function AdsterraFrameAd({
  title,
  code,
  width,
  height,
  variant = 'banner',
}: AdsterraFrameAdProps) {
  const trimmed = code.trim();
  const srcDoc = useMemo(() => (trimmed ? buildAdFrameSrcDoc(trimmed) : ''), [trimmed]);

  if (!trimmed || !srcDoc) return null;

  const isNative = variant === 'native';
  const frameWidth = isNative ? '100%' : `${Math.max(40, width || 728)}px`;
  const frameHeight = isNative ? 260 : Math.max(40, height || 90);

  return (
    <aside
      aria-label={`Sponsored advertisement: ${title}`}
      className="w-full flex flex-col items-center gap-1.5"
    >
      <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#94A3B8]/60">
        Sponsored
      </span>
      <div className="w-full max-w-full overflow-x-auto flex justify-center rounded-lg border border-[#00E5FF]/15 bg-[#070B18]/70 px-2 py-2">
        <iframe
          title={title}
          srcDoc={srcDoc}
          width={frameWidth}
          height={frameHeight}
          loading="lazy"
          scrolling="no"
          referrerPolicy="no-referrer-when-downgrade"
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
          className="border-0 bg-transparent shrink-0"
          style={{
            width: isNative ? '100%' : `${Math.max(40, width || 728)}px`,
            maxWidth: isNative ? '960px' : '100%',
            height: `${frameHeight}px`,
          }}
        />
      </div>
    </aside>
  );
}

interface AdsterraSmartlinkProps {
  url: string;
  label: string;
}

/**
 * Optional terminal-styled sponsored Direct Link / Smartlink chip.
 */
export function AdsterraSmartlink({ url, label }: AdsterraSmartlinkProps) {
  const safeUrl = sanitizeAdUrl(url);
  if (!safeUrl) return null;

  return (
    <div className="flex justify-center">
      <a
        href={safeUrl}
        target="_blank"
        rel="noopener noreferrer nofollow sponsored"
        className="fv-glass inline-flex items-center gap-2 rounded-md border border-[#A855F7]/35 bg-[#A855F7]/10 px-4 py-2 font-mono text-xs text-[#E9D5FF] hover:border-[#00E5FF]/60 hover:bg-[#00E5FF]/10 hover:text-[#F8FAFC] transition-colors"
      >
        <span className="text-[10px] uppercase tracking-wider text-[#94A3B8]">Ad</span>
        <span className="h-3 w-px bg-[#94A3B8]/30" aria-hidden="true" />
        <span>{label.trim() || 'Sponsored Partner'}</span>
        <ExternalLink className="w-3.5 h-3.5 text-[#7DD3FC]" />
      </a>
    </div>
  );
}

interface AdsterraGlobalScriptsProps {
  config: AdsterraConfig;
}

/**
 * Injects verified https:// Adsterra Social Bar and Popunder external scripts
 * strictly on public pages (never mounted on /adminriad).
 */
export function AdsterraGlobalScripts({ config }: AdsterraGlobalScriptsProps) {
  const socialUrl = config.enabled ? extractHttpsScriptUrl(config.socialBarScriptUrl) : '';
  const popunderUrl = config.enabled ? extractHttpsScriptUrl(config.popunderScriptUrl) : '';

  useEffect(() => {
    const scriptsToMount: Array<{ id: string; src: string }> = [];
    if (socialUrl) scriptsToMount.push({ id: 'fv-adsterra-social-bar', src: socialUrl });
    if (popunderUrl) scriptsToMount.push({ id: 'fv-adsterra-popunder', src: popunderUrl });

    const created: HTMLScriptElement[] = [];

    for (const item of scriptsToMount) {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[data-fv-ad-slot="${item.id}"]`
      );
      if (existing) {
        if (existing.getAttribute('src') === item.src) continue;
        existing.remove();
      }
      const script = document.createElement('script');
      script.async = true;
      script.setAttribute('data-cfasync', 'false');
      script.setAttribute('data-fv-ad-slot', item.id);
      script.src = item.src;
      document.body.appendChild(script);
      created.push(script);
    }

    return () => {
      created.forEach((script) => script.remove());
    };
  }, [socialUrl, popunderUrl]);

  return null;
}
