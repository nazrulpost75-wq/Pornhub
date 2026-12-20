import { useEffect, useMemo, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import type { AdsterraConfig } from '../types/profile';
import {
  buildAdFrameSrcDoc,
  extractHttpsScriptUrl,
  parseNativeBannerSnippet,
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
 * Renders an Adsterra Banner snippet inside a real same-origin dynamic iframe
 * (using contentDocument.write) so each banner keeps an isolated window.atOptions
 * while inheriting the real HTTPS origin, referrer, cookies, and Client Hints.
 */
function AdsterraBannerFrame({
  title,
  code,
  width,
  height,
}: {
  title: string;
  code: string;
  width: number;
  height: number;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const html = useMemo(() => buildAdFrameSrcDoc(code), [code]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (!doc) return;
      doc.open();
      doc.write(html);
      doc.close();
    } catch (err) {
      console.warn(`[FAMOUSVERSE Adsterra] Could not write banner "${title}":`, err);
    }
  }, [html, title]);

  return (
    <div className="w-full max-w-full overflow-x-auto flex justify-center rounded-lg border border-[#00E5FF]/15 bg-[#070B18]/70 px-2 py-2">
      <iframe
        ref={iframeRef}
        title={title}
        width={width}
        height={height}
        scrolling="no"
        frameBorder="0"
        referrerPolicy="no-referrer-when-downgrade"
        allow="autoplay; fullscreen"
        className="border-0 bg-transparent shrink-0"
        style={{
          width: `${width}px`,
          height: `${height}px`,
          border: 0,
        }}
      />
    </div>
  );
}

/**
 * Mounts an Adsterra Native Banner directly in the real page DOM (container div first,
 * then async script tag) so Adsterra receives the full page origin, responsive width,
 * and auto-height layout without sandbox/iframe clipping.
 */
function AdsterraNativeContainer({
  title,
  code,
}: {
  title: string;
  code: string;
}) {
  const parsed = useMemo(() => parseNativeBannerSnippet(code), [code]);
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = mountRef.current;
    if (!host || !parsed) return;

    host.replaceChildren();

    const containerDiv = document.createElement('div');
    containerDiv.id = parsed.containerId;
    host.appendChild(containerDiv);

    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    if (parsed.fetchPriority) {
      script.setAttribute('fetchpriority', parsed.fetchPriority);
    }
    script.referrerPolicy = 'no-referrer-when-downgrade';
    script.src = parsed.scriptSrc;
    host.appendChild(script);

    return () => {
      host.replaceChildren();
    };
  }, [parsed]);

  if (!parsed) {
    return (
      <AdsterraBannerFrame
        title={title}
        code={code}
        width={728}
        height={250}
      />
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full max-w-full min-h-[100px] overflow-x-auto rounded-lg border border-[#00E5FF]/15 bg-[#070B18]/70 px-3 py-3"
    />
  );
}

export function AdsterraFrameAd({
  title,
  code,
  width,
  height,
  variant = 'banner',
}: AdsterraFrameAdProps) {
  const trimmed = code.trim();
  if (!trimmed) return null;

  const isNative = variant === 'native';
  const safeWidth = Math.max(40, Math.min(1200, Math.round(width || 728)));
  const safeHeight = Math.max(40, Math.min(1200, Math.round(height || 90)));

  return (
    <aside
      aria-label={`Sponsored advertisement: ${title}`}
      className="w-full flex flex-col items-center gap-1.5"
    >
      <span className="font-mono text-[10px] tracking-[0.18em] uppercase text-[#94A3B8]/60">
        Sponsored
      </span>
      {isNative ? (
        <AdsterraNativeContainer title={title} code={trimmed} />
      ) : (
        <AdsterraBannerFrame
          title={title}
          code={trimmed}
          width={safeWidth}
          height={safeHeight}
        />
      )}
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
      script.referrerPolicy = 'no-referrer-when-downgrade';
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
