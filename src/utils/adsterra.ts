import {
  BLUEPRINT_LIMITS,
  DEFAULT_ADSTERRA_CONFIG,
  type AdsterraBannerSlot,
  type AdsterraConfig,
  type AdsterraNativeSlot,
} from '../types/profile';

export const ADSTERRA_BANNER_PRESETS = [
  { label: '728 × 90 (Leaderboard)', width: 728, height: 90 },
  { label: '468 × 60 (Banner)', width: 468, height: 60 },
  { label: '320 × 50 (Mobile Banner)', width: 320, height: 50 },
  { label: '300 × 250 (Medium Rectangle)', width: 300, height: 250 },
  { label: '160 × 600 (Skyscraper)', width: 160, height: 600 },
  { label: '160 × 300 (Tall Banner)', width: 160, height: 300 },
] as const;

function clampDimension(raw: unknown, fallback: number, min = 40, max = 1200): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampString(raw: unknown, maxLen: number): string {
  return typeof raw === 'string' ? raw.trim().slice(0, maxLen) : '';
}

/**
 * Extracts a safe https:// script URL from either a bare URL (including protocol-relative "//...")
 * or a pasted HTML <script src="..."></script> snippet from Adsterra.
 * Rejects non-https schemes and inline JavaScript without a valid remote src.
 */
export function extractHttpsScriptUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  let candidate = trimmed;
  if (trimmed.toLowerCase().includes('<script')) {
    const srcMatch = trimmed.match(/<script\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    candidate = (srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || '').trim();
    if (!candidate) return '';
  }

  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Validates an Adsterra Smartlink / Direct Link URL (must be http:// or https://).
 */
export function sanitizeAdUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  let trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function parseBannerSlot(
  raw: unknown,
  fallback: AdsterraBannerSlot
): AdsterraBannerSlot {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const record = raw as Record<string, unknown>;
  return {
    enabled: Boolean(record.enabled),
    width: clampDimension(record.width, fallback.width),
    height: clampDimension(record.height, fallback.height),
    code: clampString(record.code, 2200),
  };
}

function parseNativeSlot(
  raw: unknown,
  fallback: AdsterraNativeSlot
): AdsterraNativeSlot {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const record = raw as Record<string, unknown>;
  return {
    enabled: Boolean(record.enabled),
    code: clampString(record.code, 2200),
  };
}

/**
 * Parses JSON stored in websiteSettings/adsterraConfig safely into a normalized AdsterraConfig.
 */
export function parseAdsterraConfig(raw?: string | null): AdsterraConfig {
  if (!raw || !raw.trim()) {
    return {
      ...DEFAULT_ADSTERRA_CONFIG,
      topBanner: { ...DEFAULT_ADSTERRA_CONFIG.topBanner },
      inFeedNative: { ...DEFAULT_ADSTERRA_CONFIG.inFeedNative },
      footerBanner: { ...DEFAULT_ADSTERRA_CONFIG.footerBanner },
    };
  }

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      enabled: Boolean(parsed.enabled),
      topBanner: parseBannerSlot(parsed.topBanner, DEFAULT_ADSTERRA_CONFIG.topBanner),
      inFeedNative: parseNativeSlot(parsed.inFeedNative, DEFAULT_ADSTERRA_CONFIG.inFeedNative),
      footerBanner: parseBannerSlot(parsed.footerBanner, DEFAULT_ADSTERRA_CONFIG.footerBanner),
      smartlinkUrl: sanitizeAdUrl(typeof parsed.smartlinkUrl === 'string' ? parsed.smartlinkUrl : ''),
      smartlinkLabel:
        clampString(parsed.smartlinkLabel, 60) || DEFAULT_ADSTERRA_CONFIG.smartlinkLabel,
      socialBarScriptUrl: extractHttpsScriptUrl(
        typeof parsed.socialBarScriptUrl === 'string' ? parsed.socialBarScriptUrl : ''
      ),
      popunderScriptUrl: extractHttpsScriptUrl(
        typeof parsed.popunderScriptUrl === 'string' ? parsed.popunderScriptUrl : ''
      ),
    };
  } catch {
    return {
      ...DEFAULT_ADSTERRA_CONFIG,
      topBanner: { ...DEFAULT_ADSTERRA_CONFIG.topBanner },
      inFeedNative: { ...DEFAULT_ADSTERRA_CONFIG.inFeedNative },
      footerBanner: { ...DEFAULT_ADSTERRA_CONFIG.footerBanner },
    };
  }
}

/**
 * Normalizes and serializes AdsterraConfig for storage inside websiteSettings/adsterraConfig.
 * Throws if serialized payload exceeds Firestore blueprint limit.
 */
export function serializeAdsterraConfig(config: AdsterraConfig): string {
  const normalized: AdsterraConfig = {
    enabled: Boolean(config.enabled),
    topBanner: parseBannerSlot(config.topBanner, DEFAULT_ADSTERRA_CONFIG.topBanner),
    inFeedNative: parseNativeSlot(config.inFeedNative, DEFAULT_ADSTERRA_CONFIG.inFeedNative),
    footerBanner: parseBannerSlot(config.footerBanner, DEFAULT_ADSTERRA_CONFIG.footerBanner),
    smartlinkUrl: sanitizeAdUrl(config.smartlinkUrl),
    smartlinkLabel:
      clampString(config.smartlinkLabel, 60) || DEFAULT_ADSTERRA_CONFIG.smartlinkLabel,
    socialBarScriptUrl: extractHttpsScriptUrl(config.socialBarScriptUrl),
    popunderScriptUrl: extractHttpsScriptUrl(config.popunderScriptUrl),
  };

  const json = JSON.stringify(normalized);
  if (json.length > BLUEPRINT_LIMITS.settingValueMax) {
    throw new Error(
      `Adsterra configuration is too large (${json.length} chars). Keep total size under ${BLUEPRINT_LIMITS.settingValueMax} characters.`
    );
  }
  return json;
}

/**
 * Rewrites protocol-relative URLs (//...) to https:// so Adsterra scripts resolve cleanly
 * inside sandboxed iframe srcDoc documents (where base URL is about:srcdoc).
 */
export function normalizeAdSnippetUrls(rawCode: string): string {
  return rawCode
    .replace(/(src\s*=\s*["'])\/\//gi, '$1https://')
    .replace(/(href\s*=\s*["'])\/\//gi, '$1https://');
}

/**
 * Wraps an Adsterra banner or native snippet in a self-contained HTML document
 * intended for a sandboxed iframe (without allow-same-origin).
 */
export function buildAdFrameSrcDoc(rawCode: string): string {
  const safeBody = normalizeAdSnippetUrls(rawCode.trim());
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <base target="_blank" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: transparent;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100%;
      width: 100%;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #94a3b8;
    }
  </style>
</head>
<body>${safeBody}</body>
</html>`;
}

export function countActiveAdSlots(config: AdsterraConfig): number {
  if (!config.enabled) return 0;
  let count = 0;
  if (config.topBanner.enabled && config.topBanner.code.trim()) count += 1;
  if (config.inFeedNative.enabled && config.inFeedNative.code.trim()) count += 1;
  if (config.footerBanner.enabled && config.footerBanner.code.trim()) count += 1;
  if (config.smartlinkUrl.trim()) count += 1;
  if (config.socialBarScriptUrl.trim()) count += 1;
  if (config.popunderScriptUrl.trim()) count += 1;
  return count;
}
