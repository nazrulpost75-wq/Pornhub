import type { GalleryItem, PersonFormInput, ProfileLink, ReferenceItem } from '../types/profile';
import { sanitizeUrl } from '../utils/validation';

interface WikiSummaryResponse {
  title?: string;
  description?: string;
  extract?: string;
  wikibase_item?: string;
  content_urls?: {
    desktop?: {
      page?: string;
    };
  };
  thumbnail?: {
    source?: string;
  };
  originalimage?: {
    source?: string;
  };
}

interface WikidataEntityResponse {
  entities?: Record<
    string,
    {
      aliases?: {
        en?: Array<{ value: string }>;
      };
      claims?: Record<
        string,
        Array<{
          mainsnak?: {
            datavalue?: {
              value?: {
                time?: string;
                id?: string;
              };
            };
          };
        }>
      >;
    }
  >;
}

interface CommonsImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          url?: string;
          thumburl?: string;
          descriptionurl?: string;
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

export interface ArchiveImportResult {
  draft: Partial<PersonFormInput>;
  summaryNote: string;
}

function stripHtml(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatWikidataTime(raw: string | undefined): string {
  if (!raw) return '';
  // Format like "+1867-11-07T00:00:00Z"
  const match = raw.match(/^([+-])(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  const sign = match[1];
  const yearNum = Number(match[2]);
  const monthNum = Number(match[3]);
  const dayNum = Number(match[4]);
  const yearLabel = sign === '-' ? `${yearNum} BCE` : `${yearNum}`;
  if (monthNum === 0 || dayNum === 0) return yearLabel;
  try {
    const dt = new Date(Date.UTC(yearNum, monthNum - 1, dayNum));
    const formatted = new Intl.DateTimeFormat('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
    return sign === '-' ? formatted.replace(String(yearNum), yearLabel) : formatted;
  } catch {
    return `${yearLabel}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
  }
}

async function fetchWikidataLabels(entityIds: string[]): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(entityIds.filter((id) => /^Q\d+$/.test(id)))).slice(0, 10);
  if (uniqueIds.length === 0) return {};
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
    uniqueIds.join('|')
  )}&props=labels&languages=en&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) return {};
  const data = (await res.json()) as {
    entities?: Record<string, { labels?: { en?: { value?: string } } }>;
  };
  const map: Record<string, string> = {};
  if (data.entities) {
    for (const [key, val] of Object.entries(data.entities)) {
      if (val.labels?.en?.value) {
        map[key] = val.labels.en.value;
      }
    }
  }
  return map;
}

async function fetchCommonsImages(queryTitle: string): Promise<GalleryItem[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrlimit=4&gsrsearch=${encodeURIComponent(
    queryTitle
  )}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1000&format=json&origin=*`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = (await res.json()) as CommonsImageInfoResponse;
  const pages = data.query?.pages ? Object.values(data.query.pages) : [];
  const items: GalleryItem[] = [];
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    const safeUrl = sanitizeUrl(info?.thumburl || info?.url);
    if (!safeUrl || safeUrl.toLowerCase().endsWith('.svg')) continue;
    items.push({
      url: safeUrl,
      caption: stripHtml(info?.extmetadata?.ImageDescription?.value).slice(0, 200) || (page.title?.replace(/^File:/, '') ?? ''),
      attribution: stripHtml(info?.extmetadata?.Artist?.value).slice(0, 160),
      license: stripHtml(info?.extmetadata?.LicenseShortName?.value).slice(0, 120),
    });
  }
  return items.slice(0, 3);
}

/**
 * Fetches publicly documented profile metadata from Wikipedia REST API, Wikidata API,
 * and Wikimedia Commons API for admin review. Never auto-publishes.
 */
export async function importFromOpenArchives(rawQuery: string): Promise<ArchiveImportResult> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    throw new Error('Enter a Wikipedia article title or person name to import.');
  }

  const encodedTitle = encodeURIComponent(trimmed.replace(/\s+/g, '_'));
  const summaryRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodedTitle}`);
  if (!summaryRes.ok) {
    throw new Error(`Could not find a Wikipedia article for "${trimmed}". Check the exact spelling.`);
  }
  const summary = (await summaryRes.json()) as WikiSummaryResponse;

  const fullName = summary.title || trimmed;
  let profession = summary.description
    ? summary.description.charAt(0).toUpperCase() + summary.description.slice(1)
    : '';
  const wikiUrl = sanitizeUrl(summary.content_urls?.desktop?.page);
  const profilePhoto = sanitizeUrl(summary.thumbnail?.source || summary.originalimage?.source);

  const references: ReferenceItem[] = [];
  const links: ProfileLink[] = [];
  if (wikiUrl) {
    references.push({
      title: `${fullName} — Wikipedia`,
      url: wikiUrl,
      source: 'Wikipedia REST API',
      license: 'CC BY-SA 4.0',
    });
    links.push({ label: 'Wikipedia', url: wikiUrl });
  }

  let birthDate = '';
  let deathDate = '';
  let birthplace = '';
  let nationality = '';
  let country = '';
  let alternativeNames: string[] = [];

  if (summary.wikibase_item && /^Q\d+$/.test(summary.wikibase_item)) {
    const qid = summary.wikibase_item;
    references.push({
      title: `${fullName} (${qid}) — Wikidata`,
      url: `https://www.wikidata.org/wiki/${qid}`,
      source: 'Wikidata API',
      license: 'CC0 1.0',
    });
    links.push({ label: 'Wikidata', url: `https://www.wikidata.org/wiki/${qid}` });

    try {
      const wdRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          qid
        )}&props=claims|aliases&languages=en&format=json&origin=*`
      );
      if (wdRes.ok) {
        const wdData = (await wdRes.json()) as WikidataEntityResponse;
        const entity = wdData.entities?.[qid];
        if (entity?.aliases?.en) {
          alternativeNames = entity.aliases.en.map((a) => a.value).filter(Boolean).slice(0, 6);
        }
        const claims = entity?.claims || {};
        birthDate = formatWikidataTime(claims.P569?.[0]?.mainsnak?.datavalue?.value?.time);
        deathDate = formatWikidataTime(claims.P570?.[0]?.mainsnak?.datavalue?.value?.time);

        const birthPlaceId = claims.P19?.[0]?.mainsnak?.datavalue?.value?.id;
        const citizenshipId = claims.P27?.[0]?.mainsnak?.datavalue?.value?.id;
        const occupationId = claims.P106?.[0]?.mainsnak?.datavalue?.value?.id;

        const labels = await fetchWikidataLabels(
          [birthPlaceId, citizenshipId, occupationId].filter((v): v is string => Boolean(v))
        );
        if (birthPlaceId && labels[birthPlaceId]) birthplace = labels[birthPlaceId];
        if (citizenshipId && labels[citizenshipId]) {
          nationality = labels[citizenshipId];
          country = labels[citizenshipId];
        }
        if (!profession && occupationId && labels[occupationId]) {
          profession =
            labels[occupationId].charAt(0).toUpperCase() + labels[occupationId].slice(1);
        }
      }
    } catch {
      // Keep Wikipedia data even if Wikidata fails
    }
  }

  let gallery: GalleryItem[] = [];
  try {
    gallery = await fetchCommonsImages(fullName);
    if (gallery.length > 0) {
      references.push({
        title: `${fullName} media — Wikimedia Commons`,
        url: `https://commons.wikimedia.org/wiki/Special:Search?search=${encodeURIComponent(fullName)}`,
        source: 'Wikimedia Commons API',
        license: 'See individual image attribution',
      });
    }
  } catch {
    // Non-blocking
  }

  const draft: Partial<PersonFormInput> = {
    fullName,
    alternativeNames,
    profilePhoto,
    gallery,
    birthDate,
    deathDate,
    birthplace,
    nationality,
    country,
    profession,
    shortBio: (summary.extract || '').slice(0, 420),
    biography: summary.extract || '',
    references,
    links,
    isPublished: false, // Always require explicit admin review before publishing
  };

  return {
    draft,
    summaryNote: `Imported draft for "${fullName}" from Wikipedia, Wikidata, and Wikimedia Commons. Review all facts, licensing, and country/profession details before publishing.`,
  };
}
