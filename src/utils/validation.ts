import { BLUEPRINT_LIMITS, ID_PATTERN, type PersonFormInput } from '../types/profile';

const SAFE_RASTER_DATA_URL_PATTERN =
  /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/i;

/**
 * Allows only safe http/https URLs, root-relative local asset paths (/src/assets/...),
 * or compressed base64 raster image data URLs (webp, jpeg, png — never svg/html).
 * Rejects javascript:, vbscript:, arbitrary data:, and unknown protocols.
 */
export function sanitizeUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (trimmed.startsWith('data:image/')) {
    if (trimmed.length <= 220000 && SAFE_RASTER_DATA_URL_PATTERN.test(trimmed)) {
      return trimmed;
    }
    return '';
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

/**
 * Normalizes a user-provided external link URL.
 * Auto-prefixes https:// when a bare domain is entered (e.g., "example.com"),
 * and strictly permits only http: and https: protocols.
 */
export function sanitizeExternalLinkUrl(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function slugifyPersonId(name: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `profile-${Date.now()}`;
}

export function ensureValidId(rawId: string): string {
  const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, BLUEPRINT_LIMITS.idMax);
  if (!cleaned || !ID_PATTERN.test(cleaned)) {
    return `id-${Date.now()}`;
  }
  return cleaned;
}

function clampString(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

/**
 * Sanitizes and bounds a Person payload so writes always match firebase-blueprint.json
 * and Firestore Security Rules volumetric limits.
 */
export function sanitizePersonPayload(input: PersonFormInput, id: string) {
  const safeId = ensureValidId(id);
  const fullName = clampString(input.fullName, BLUEPRINT_LIMITS.fullNameMax);
  const profession = clampString(input.profession, BLUEPRINT_LIMITS.professionMax);
  const country = clampString(input.country, BLUEPRINT_LIMITS.countryMax);

  const alternativeNames = (input.alternativeNames ?? [])
    .map((s) => s.trim().slice(0, 120))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.altNamesMaxItems);

  const achievements = (input.achievements ?? [])
    .map((s) => s.trim().slice(0, 400))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.achievementsMaxItems);

  const awards = (input.awards ?? [])
    .map((s) => s.trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.awardsMaxItems);

  const gallery = (input.gallery ?? [])
    .map((item) => {
      const cleanedUrl = sanitizeUrl(item.url);
      const maxUrlLen = cleanedUrl.startsWith('data:image/') ? 160000 : 1000;
      return {
        url: cleanedUrl.length <= maxUrlLen ? cleanedUrl : '',
        caption: clampString(item.caption, 280),
        attribution: clampString(item.attribution, 200),
        license: clampString(item.license, 140),
      };
    })
    .filter((item) => item.url.length > 0)
    .slice(0, BLUEPRINT_LIMITS.galleryMaxItems);

  const famousQuotes = (input.famousQuotes ?? [])
    .map((q) => ({
      text: clampString(q.text, 600),
      context: clampString(q.context, 240),
    }))
    .filter((q) => q.text.length > 0)
    .slice(0, BLUEPRINT_LIMITS.quotesMaxItems);

  const timeline = (input.timeline ?? [])
    .map((t) => ({
      year: clampString(t.year, 40),
      title: clampString(t.title, 180),
      description: clampString(t.description, 500),
    }))
    .filter((t) => t.year.length > 0 || t.title.length > 0)
    .slice(0, BLUEPRINT_LIMITS.timelineMaxItems);

  const references = (input.references ?? [])
    .map((r) => ({
      title: clampString(r.title, 200),
      url: sanitizeUrl(r.url).slice(0, 1000),
      source: clampString(r.source, 120),
      license: clampString(r.license, 120),
    }))
    .filter((r) => r.title.length > 0 && r.url.length > 0)
    .slice(0, BLUEPRINT_LIMITS.referencesMaxItems);

  const links = (input.links ?? [])
    .map((l) => {
      const url = sanitizeExternalLinkUrl(l.url).slice(0, 1000);
      const label = clampString(l.label, 120) || (url ? new URL(url).hostname.replace(/^www\./, '') : '');
      return { label, url };
    })
    .filter((l) => l.url.length > 0)
    .slice(0, BLUEPRINT_LIMITS.linksMaxItems);

  return {
    id: safeId,
    fullName,
    alternativeNames,
    nickname: clampString(input.nickname, BLUEPRINT_LIMITS.nicknameMax),
    profilePhoto: sanitizeUrl(input.profilePhoto).slice(0, BLUEPRINT_LIMITS.profilePhotoMax),
    gallery,
    birthDate: clampString(input.birthDate, BLUEPRINT_LIMITS.birthDateMax),
    deathDate: clampString(input.deathDate, BLUEPRINT_LIMITS.deathDateMax),
    birthplace: clampString(input.birthplace, BLUEPRINT_LIMITS.birthplaceMax),
    nationality: clampString(input.nationality, BLUEPRINT_LIMITS.nationalityMax),
    country,
    profession,
    shortBio: clampString(input.shortBio, BLUEPRINT_LIMITS.shortBioMax),
    biography: clampString(input.biography, BLUEPRINT_LIMITS.biographyMax),
    earlyLife: clampString(input.earlyLife, BLUEPRINT_LIMITS.earlyLifeMax),
    education: clampString(input.education, BLUEPRINT_LIMITS.educationMax),
    career: clampString(input.career, BLUEPRINT_LIMITS.careerMax),
    achievements,
    awards,
    family: clampString(input.family, BLUEPRINT_LIMITS.familyMax),
    famousQuotes,
    timeline,
    references,
    links,
    isFeatured: Boolean(input.isFeatured),
    isPublished: Boolean(input.isPublished),
  };
}

export function formatDateValue(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    const date = (value as { toDate: () => Date }).toDate();
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  if (value instanceof Date) {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(value);
  }
  return '';
}

export function formatCompactNumber(num: number): string {
  return new Intl.NumberFormat('en-US').format(num);
}

/**
 * Case-insensitive multi-token search matcher across core biographical fields.
 * Every whitespace-separated token must match at least one searchable field.
 */
export function matchesProfileSearch(
  profile: {
    id?: string;
    fullName?: string;
    alternativeNames?: string[];
    nickname?: string;
    profession?: string;
    country?: string;
    nationality?: string;
    birthplace?: string;
    shortBio?: string;
  },
  rawQuery: string
): boolean {
  const tokens = rawQuery
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = [
    profile.fullName,
    profile.nickname,
    profile.profession,
    profile.country,
    profile.nationality,
    profile.birthplace,
    profile.shortBio,
    profile.id,
    ...(profile.alternativeNames ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

