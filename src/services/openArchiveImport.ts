import type {
  GalleryItem,
  PersonFormInput,
  ProfileLink,
  ReferenceItem,
} from '../types/profile';
import { sanitizeUrl } from '../utils/validation';

interface CommonsImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          extmetadata?: {
            Artist?: { value?: string };
            LicenseShortName?: { value?: string };
            ImageDescription?: { value?: string };
          };
        }>;
      }
    >;
  };
}

interface WikiSummaryImageResponse {
  thumbnail?: { source?: string };
  originalimage?: { source?: string };
}

interface ServerImportResponse {
  draft?: Partial<PersonFormInput>;
  sourceCount?: number;
  domainCount?: number;
  summaryNote?: string;
  error?: string;
}

export interface ArchiveImportResult {
  draft: Partial<PersonFormInput>;
  summaryNote: string;
}

function stripHtml(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchOptionalPortrait(fullName: string): Promise<string> {
  try {
    const encoded = encodeURIComponent(fullName.trim().replace(/\s+/g, '_'));
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return '';
    const data = (await res.json()) as WikiSummaryImageResponse;
    return sanitizeUrl(data.thumbnail?.source || data.originalimage?.source);
  } catch {
    return '';
  }
}

async function fetchOptionalCommonsImages(queryTitle: string): Promise<GalleryItem[]> {
  try {
    const tokens = queryTitle
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    if (tokens.length === 0) return [];

    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=${encodeURIComponent(
      queryTitle
    )}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1000&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return [];
    const data = (await res.json()) as CommonsImageInfoResponse;
    const pages = data.query?.pages ? Object.values(data.query.pages) : [];
    const items: GalleryItem[] = [];
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      const safeUrl = sanitizeUrl(info?.thumburl || info?.url);
      if (!safeUrl || safeUrl.toLowerCase().endsWith('.svg')) continue;
      const titleClean = (page.title?.replace(/^File:/, '') ?? '').toLowerCase();
      const descClean = stripHtml(info?.extmetadata?.ImageDescription?.value).toLowerCase();
      const haystack = `${titleClean} ${descClean}`;
      const matchCount = tokens.filter((t) => haystack.includes(t)).length;
      const requiredMatches = tokens.length >= 2 ? 2 : 1;
      if (matchCount < requiredMatches) continue;
      items.push({
        url: safeUrl,
        caption:
          stripHtml(info?.extmetadata?.ImageDescription?.value).slice(0, 200) ||
          (page.title?.replace(/^File:/, '') ?? ''),
        attribution: stripHtml(info?.extmetadata?.Artist?.value).slice(0, 160),
        license: stripHtml(info?.extmetadata?.LicenseShortName?.value).slice(0, 120),
      });
    }
    return items.slice(0, 3);
  } catch {
    return [];
  }
}

/**
 * Deduplicates references by normalized URL while preserving insertion order.
 */
export function mergeUniqueReferences(
  existing: ReferenceItem[],
  incoming: ReferenceItem[],
  maxItems = 25
): ReferenceItem[] {
  const seen = new Set<string>();
  const merged: ReferenceItem[] = [];
  for (const item of [...existing, ...incoming]) {
    const safeUrl = sanitizeUrl(item.url);
    if (!safeUrl) continue;
    const key = safeUrl.replace(/\/+$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ ...item, url: safeUrl });
    if (merged.length >= maxItems) break;
  }
  return merged;
}

/**
 * Deduplicates profile links by normalized URL while preserving insertion order.
 */
export function mergeUniqueLinks(
  existing: ProfileLink[],
  incoming: ProfileLink[],
  maxItems = 20
): ProfileLink[] {
  const seen = new Set<string>();
  const merged: ProfileLink[] = [];
  for (const item of [...existing, ...incoming]) {
    const safeUrl = sanitizeUrl(item.url);
    if (!safeUrl) continue;
    const key = safeUrl.replace(/\/+$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ ...item, url: safeUrl });
    if (merged.length >= maxItems) break;
  }
  return merged;
}

/**
 * Deduplicates gallery items by URL while preserving insertion order.
 */
export function mergeUniqueGallery(
  existing: GalleryItem[],
  incoming: GalleryItem[],
  maxItems = 16
): GalleryItem[] {
  const seen = new Set<string>();
  const merged: GalleryItem[] = [];
  for (const item of [...existing, ...incoming]) {
    const safeUrl = sanitizeUrl(item.url);
    if (!safeUrl) continue;
    const key = safeUrl.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ ...item, url: safeUrl });
    if (merged.length >= maxItems) break;
  }
  return merged;
}

/**
 * Searches the entire web via the server-side Google Search grounded endpoint
 * (official websites, news, interviews, Britannica, IMDb, sports/science/business
 * profiles, Wikipedia, etc.) and enriches optional openly licensed portrait/gallery
 * imagery from Wikimedia Commons when available. Never auto-publishes.
 */
export async function importFromGoogleWebSearch(
  rawQuery: string,
  idToken: string
): Promise<ArchiveImportResult> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) {
    throw new Error('Enter at least 2 characters for the person name to search.');
  }
  if (!idToken) {
    throw new Error('Please sign in with your admin account to use Google Web Search import.');
  }

  let response: Response;
  try {
    response = await fetch('/api/import-person', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ query: trimmed }),
    });
  } catch {
    throw new Error('Could not reach the search server. Please check your connection and try again.');
  }

  let payload: ServerImportResponse = {};
  try {
    payload = (await response.json()) as ServerImportResponse;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (!payload.error && (response.status === 404 || response.status === 405)) {
      throw new Error(
        `The search API route (/api/import-person) is unavailable on this deployment (HTTP ${response.status}). Redeploy the latest build with GEMINI_API_KEY configured in your hosting environment.`
      );
    }
    throw new Error(
      payload.error ||
        `Google Web Search import failed (HTTP ${response.status}). Please try again.`
    );
  }

  if (!payload.draft || !payload.draft.fullName) {
    throw new Error('No biographical details were found for that name. Try a more specific full name.');
  }

  const baseDraft = payload.draft;
  const searchName = baseDraft.fullName || trimmed;

  // Non-blocking enrichment for portrait & licensed gallery images (never blocks web details)
  const [portraitUrl, commonsGallery] = await Promise.all([
    baseDraft.profilePhoto ? Promise.resolve(baseDraft.profilePhoto) : fetchOptionalPortrait(searchName),
    fetchOptionalCommonsImages(searchName),
  ]);

  const draft: Partial<PersonFormInput> = {
    ...baseDraft,
    profilePhoto: portraitUrl || baseDraft.profilePhoto || '',
    gallery: commonsGallery.length > 0 ? commonsGallery : baseDraft.gallery ?? [],
    isPublished: false,
  };

  const photoSuffix =
    portraitUrl || commonsGallery.length > 0
      ? ' Added licensed imagery where available.'
      : ' Upload a photo or paste an image URL if needed.';

  return {
    draft,
    summaryNote: `${payload.summaryNote || `Imported draft for "${searchName}" from Google Web Search.`}${photoSuffix}`,
  };
}

export function parseMultipleSearchNames(raw: string, maxNames = 10): string[] {
  const parts = raw
    .split(/[\n,;]+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 2);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of parts) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= maxNames) break;
  }
  return out;
}

export interface BatchImportProgress {
  index: number;
  query: string;
  status: 'searching' | 'done' | 'error';
  result?: ArchiveImportResult;
  error?: string;
}

/**
 * Runs multiple Google Web Search profile imports concurrently with a small worker pool
 * so batch searches complete quickly without overwhelming API quotas.
 */
export async function batchImportFromGoogleWebSearch(
  names: string[],
  idToken: string,
  onProgress: (event: BatchImportProgress) => void,
  concurrency = 3
): Promise<void> {
  if (names.length === 0) return;
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(1, concurrency), names.length);

  const worker = async () => {
    while (nextIndex < names.length) {
      const idx = nextIndex++;
      const query = names[idx];
      onProgress({ index: idx, query, status: 'searching' });
      try {
        const result = await importFromGoogleWebSearch(query, idToken);
        onProgress({ index: idx, query, status: 'done', result });
      } catch (err) {
        onProgress({
          index: idx,
          query,
          status: 'error',
          error: err instanceof Error ? err.message : 'Search failed.',
        });
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
}
