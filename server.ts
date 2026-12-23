import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'fs';
import http from 'node:http';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const BOOTSTRAPPED_ADMIN_EMAIL = 'riadkhan75555555@gmail.com';
const MAX_QUERY_LEN = 160;
const MIN_QUERY_LEN = 2;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const SEARCH_CACHE_TTL_MS = 15 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 100;
const AUTH_CACHE_TTL_MS = 2 * 60 * 1000;
const AUTH_CACHE_MAX_ENTRIES = 50;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

interface VerifiedAdmin {
  uid: string;
  email: string;
}

interface GroundingSource {
  url: string;
  title?: string;
}

const LIMITS = {
  fullNameMax: 160,
  nicknameMax: 120,
  birthDateMax: 80,
  deathDateMax: 80,
  birthplaceMax: 180,
  nationalityMax: 120,
  countryMax: 120,
  professionMax: 160,
  shortBioMax: 600,
  biographyMax: 15000,
  earlyLifeMax: 8000,
  educationMax: 5000,
  careerMax: 10000,
  familyMax: 3000,
  altNamesMaxItems: 12,
  achievementsMaxItems: 25,
  awardsMaxItems: 25,
  quotesMaxItems: 15,
  timelineMaxItems: 30,
  referencesMaxItems: 25,
  linksMaxItems: 20,
  urlMax: 1000,
} as const;

const rateLimitBuckets = new Map<string, number[]>();
const searchCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();
const authCache = new Map<string, { expiresAt: number; admin: VerifiedAdmin }>();
let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';
let googleSearchCooldownUntil = 0;
const GOOGLE_SEARCH_COOLDOWN_MS = 10 * 60 * 1000;
const ARCHIVE_UA = 'FAMOUSVERSE/1.0 (https://famousverse.app; public-bio-directory)';

function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(import.meta.dirname, 'firebase-applet-config.json');
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const appletConfig = loadFirebaseAppletConfig();
const firebaseApiKey = (process.env.VITE_FIREBASE_API_KEY || appletConfig.apiKey || '').trim();
const firebaseProjectId = (process.env.VITE_FIREBASE_PROJECT_ID || appletConfig.projectId || '').trim();
const firebaseDatabaseId = (
  process.env.VITE_FIREBASE_DATABASE_ID ||
  appletConfig.firestoreDatabaseId ||
  '(default)'
).trim();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (cachedGeminiClient && cachedGeminiKey === apiKey) {
    return cachedGeminiClient;
  }
  cachedGeminiKey = apiKey;
  cachedGeminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return cachedGeminiClient;
}

function getCachedSearch(key: string): Record<string, unknown> | null {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    searchCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedSearch(key: string, payload: Record<string, unknown>): void {
  if (searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = searchCache.keys().next().value;
    if (oldestKey) searchCache.delete(oldestKey);
  }
  searchCache.set(key, { expiresAt: Date.now() + SEARCH_CACHE_TTL_MS, payload });
}

function hashToken(idToken: string): string {
  return crypto.createHash('sha256').update(idToken).digest('hex');
}

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const previous = (rateLimitBuckets.get(uid) ?? []).filter((ts) => ts > windowStart);
  if (previous.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateLimitBuckets.set(uid, previous);
    return false;
  }
  previous.push(now);
  rateLimitBuckets.set(uid, previous);

  // Opportunistic cleanup of stale buckets
  if (rateLimitBuckets.size > 500) {
    for (const [key, timestamps] of rateLimitBuckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        rateLimitBuckets.delete(key);
      } else {
        rateLimitBuckets.set(key, fresh);
      }
    }
  }
  return true;
}

async function verifyAdminFromRequest(
  req: Request
): Promise<{ ok: true; admin: VerifiedAdmin } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Admin sign-in is required to search and import profiles.' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' };
  }
  if (!firebaseApiKey || !firebaseProjectId) {
    return { ok: false, status: 503, error: 'Firebase verification is not configured on the server.' };
  }

  const tokenHash = hashToken(idToken);
  const cachedAuth = authCache.get(tokenHash);
  if (cachedAuth && Date.now() < cachedAuth.expiresAt) {
    return { ok: true, admin: cachedAuth.admin };
  }
  if (cachedAuth) {
    authCache.delete(tokenHash);
  }

  const storeAuthCache = (admin: VerifiedAdmin) => {
    if (authCache.size >= AUTH_CACHE_MAX_ENTRIES) {
      const oldest = authCache.keys().next().value;
      if (oldest) authCache.delete(oldest);
    }
    authCache.set(tokenHash, { expiresAt: Date.now() + AUTH_CACHE_TTL_MS, admin });
  };

  let lookupRes: globalThis.Response;
  try {
    lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );
  } catch {
    return { ok: false, status: 502, error: 'Could not reach Firebase Auth to verify your session.' };
  }

  if (!lookupRes.ok) {
    return { ok: false, status: 401, error: 'Your admin session expired. Please sign in again.' };
  }

  const lookupData = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };
  const user = lookupData.users?.[0];
  const uid = user?.localId?.trim() || '';
  const email = user?.email?.trim().toLowerCase() || '';
  if (!uid || !user?.emailVerified) {
    return { ok: false, status: 403, error: 'A verified Google admin account is required.' };
  }

  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    const admin = { uid, email };
    storeAuthCache(admin);
    return { ok: true, admin };
  }

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    return { ok: false, status: 403, error: 'Forbidden: account is not authorized as an admin.' };
  }

  try {
    const roleUrl =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}` +
      `/databases/${encodeURIComponent(firebaseDatabaseId)}/documents/adminRoles/${encodeURIComponent(uid)}`;
    const roleRes = await fetch(roleUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!roleRes.ok) {
      return { ok: false, status: 403, error: 'Forbidden: account does not have admin access.' };
    }
    const roleDoc = (await roleRes.json()) as {
      fields?: { role?: { stringValue?: string } };
    };
    const role = roleDoc.fields?.role?.stringValue;
    if (role !== 'admin' && role !== 'superadmin') {
      return { ok: false, status: 403, error: 'Forbidden: account does not have admin access.' };
    }
    const admin = { uid, email };
    storeAuthCache(admin);
    return { ok: true, admin };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify admin role right now.' };
  }
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeHttpUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > LIMITS.urlMax) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, LIMITS.urlMax);
    }
    return '';
  } catch {
    return '';
  }
}

function hostnameLabel(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '');
  } catch {
    return 'Web Source';
  }
}

function parseJsonObjectFromText(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const candidates: string[] = [];
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    candidates.push(fencedMatch[1].trim());
  }
  candidates.push(trimmed);

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function normalizeStringArray(value: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const cleaned = clampString(item, maxItemLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

function buildSearchPrompt(personQuery: string): string {
  return [
    `Search the web via Google Search for "${personQuery}" across mainstream public sources (official sites, news, interviews, Britannica, IMDb, sports/music/science/business profiles, social profiles, Wikipedia — not only Wikipedia).`,
    `Return ONLY one compact valid JSON object (no prose, no extra text):`,
    `{"fullName":"","alternativeNames":[],"nickname":"","birthDate":"","deathDate":"","birthplace":"","nationality":"","country":"","profession":"","shortBio":"max 2 concise sentences","biography":"2-3 crisp paragraphs","earlyLife":"concise","education":"concise","career":"concise","family":"public facts only or empty","achievements":["up to 8"],"awards":["up to 8"],"famousQuotes":[{"text":"","context":""}],"timeline":[{"year":"","title":"","description":""}],"links":[{"label":"","url":"https://..."}],"references":[{"title":"","url":"https://...","source":"","license":"Public Web Reference"}]}`,
    `Rules: Never invent facts, quotes, awards, or URLs; leave unverified fields empty. Prefer diverse non-Wikipedia https:// sources. Keep text crisp and factual.`,
  ].join('\n');
}

function sanitizeDraftAndMergeSources(
  parsed: Record<string, unknown>,
  groundingSources: GroundingSource[],
  fallbackQuery: string
) {
  const fullName = clampString(parsed.fullName, LIMITS.fullNameMax) || clampString(fallbackQuery, LIMITS.fullNameMax);

  const famousQuotes = Array.isArray(parsed.famousQuotes)
    ? parsed.famousQuotes
        .map((q) => {
          const obj = q && typeof q === 'object' ? (q as Record<string, unknown>) : null;
          if (!obj) return null;
          const text = clampString(obj.text, 600);
          if (!text) return null;
          return { text, context: clampString(obj.context, 240) };
        })
        .filter((q): q is { text: string; context: string } => q !== null)
        .slice(0, LIMITS.quotesMaxItems)
    : [];

  const timeline = Array.isArray(parsed.timeline)
    ? parsed.timeline
        .map((item) => {
          const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
          if (!obj) return null;
          const year = clampString(obj.year, 40);
          const title = clampString(obj.title, 180);
          const description = clampString(obj.description, 500);
          if (!year && !title) return null;
          return { year, title, description };
        })
        .filter((item): item is { year: string; title: string; description: string } => item !== null)
        .slice(0, LIMITS.timelineMaxItems)
    : [];

  const linksSeen = new Set<string>();
  const links: Array<{ label: string; url: string }> = [];
  if (Array.isArray(parsed.links)) {
    for (const item of parsed.links) {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
      if (!obj) continue;
      const url = sanitizeHttpUrl(obj.url);
      if (!url) continue;
      const key = url.replace(/\/+$/, '').toLowerCase();
      if (linksSeen.has(key)) continue;
      linksSeen.add(key);
      const label = clampString(obj.label, 120) || hostnameLabel(url);
      links.push({ label, url });
      if (links.length >= LIMITS.linksMaxItems) break;
    }
  }

  // Merge real Google Search grounding citations first (highest trust), then model-listed references.
  const refsSeen = new Set<string>();
  const references: Array<{ title: string; url: string; source: string; license: string }> = [];
  const pushRef = (titleRaw: unknown, urlRaw: unknown, sourceRaw: unknown, licenseRaw: unknown) => {
    if (references.length >= LIMITS.referencesMaxItems) return;
    const url = sanitizeHttpUrl(urlRaw);
    if (!url) return;
    const key = url.replace(/\/+$/, '').toLowerCase();
    if (refsSeen.has(key)) return;
    refsSeen.add(key);
    const domain = hostnameLabel(url);
    const title = clampString(titleRaw, 200) || `${fullName} — ${domain}`;
    const source = clampString(sourceRaw, 120) || domain;
    const license = clampString(licenseRaw, 120) || 'Google Web Search';
    references.push({ title, url, source, license });
  };

  for (const src of groundingSources) {
    pushRef(src.title, src.url, hostnameLabel(src.url), 'Google Search Citation');
  }
  if (Array.isArray(parsed.references)) {
    for (const item of parsed.references) {
      const obj = item && typeof item === 'object' ? (item as Record<string, unknown>) : null;
      if (!obj) continue;
      pushRef(obj.title, obj.url, obj.source, obj.license);
    }
  }

  const distinctDomains = new Set<string>();
  for (const ref of references) {
    distinctDomains.add(hostnameLabel(ref.url));
  }

  return {
    draft: {
      fullName,
      alternativeNames: normalizeStringArray(parsed.alternativeNames, LIMITS.altNamesMaxItems, 120),
      nickname: clampString(parsed.nickname, LIMITS.nicknameMax),
      birthDate: clampString(parsed.birthDate, LIMITS.birthDateMax),
      deathDate: clampString(parsed.deathDate, LIMITS.deathDateMax),
      birthplace: clampString(parsed.birthplace, LIMITS.birthplaceMax),
      nationality: clampString(parsed.nationality, LIMITS.nationalityMax),
      country: clampString(parsed.country, LIMITS.countryMax),
      profession: clampString(parsed.profession, LIMITS.professionMax),
      shortBio: clampString(parsed.shortBio, LIMITS.shortBioMax),
      biography: clampString(parsed.biography, LIMITS.biographyMax),
      earlyLife: clampString(parsed.earlyLife, LIMITS.earlyLifeMax),
      education: clampString(parsed.education, LIMITS.educationMax),
      career: clampString(parsed.career, LIMITS.careerMax),
      family: clampString(parsed.family, LIMITS.familyMax),
      achievements: normalizeStringArray(parsed.achievements, LIMITS.achievementsMaxItems, 400),
      awards: normalizeStringArray(parsed.awards, LIMITS.awardsMaxItems, 300),
      famousQuotes,
      timeline,
      links,
      references,
      isPublished: false,
    },
    sourceCount: references.length,
    domainCount: distinctDomains.size,
  };
}

function extractGroundingSources(steps: unknown): GroundingSource[] {
  const sources: GroundingSource[] = [];
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{
          type?: string;
          url?: string;
          title?: string;
        }>;
      }>;
    };
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url) {
              const safeUrl = sanitizeHttpUrl(ann.url);
              if (safeUrl) {
                sources.push({
                  url: safeUrl,
                  title: clampString(ann.title, 200) || undefined,
                });
              }
            }
          }
        }
      }
    }
  }
  return sources;
}

function formatWikidataDate(raw: string | undefined): string {
  if (!raw) return '';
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

function splitWikiSections(plainExtract: string): {
  intro: string;
  sections: Array<{ heading: string; content: string }>;
} {
  const normalized = plainExtract.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { intro: '', sections: [] };
  const headingRegex = /^==\s*([^=]+?)\s*==\s*$/gm;
  const matches = Array.from(normalized.matchAll(headingRegex));
  if (matches.length === 0) {
    return { intro: normalized, sections: [] };
  }
  const intro = normalized.slice(0, matches[0].index ?? 0).trim();
  const sections: Array<{ heading: string; content: string }> = [];
  for (let i = 0; i < matches.length; i += 1) {
    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? normalized.length) : normalized.length;
    const heading = (matches[i][1] || '').trim().toLowerCase();
    const content = normalized
      .slice(start, end)
      .replace(/^===+\s*(.+?)\s*===+\s*$/gm, '$1:')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (content) {
      sections.push({ heading, content });
    }
  }
  return { intro, sections };
}

function pickSection(
  sections: Array<{ heading: string; content: string }>,
  patterns: RegExp[],
  maxLen: number
): string {
  const matched = sections
    .filter((s) => patterns.some((re) => re.test(s.heading)))
    .map((s) => s.content)
    .join('\n\n')
    .trim();
  return matched.slice(0, maxLen);
}

function extractBulletLines(text: string, maxItems: number, maxItemLen: number): string[] {
  if (!text) return [];
  const rawLines = text
    .split('\n')
    .map((l) => l.replace(/^[•*\-\d.)]+\s*/, '').trim())
    .filter((l) => l.length >= 6 && l.length <= maxItemLen && !l.endsWith(':'));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of rawLines) {
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
    if (out.length >= maxItems) break;
  }
  return out;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5000): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': ARCHIVE_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const NON_PERSON_TITLE_RE =
  /\(disambiguation\)|\blist of\b|\bcareer of\b|\bwealth of\b|\bviews of\b|\brivalry\b|\(song\)|\(album\)|\(film\)|\(tv series\)|\(video game\)|\(single\)|\(novel\)|\(book\)|\(comic\)|\(magazine\)|\(newspaper\)|\(given name\)|\(surname\)|family name|given name|\bdiscography\b|\bfilmography\b|\bbibliography\b/i;

const NON_PERSON_DESC_RE =
  /\b(disambiguation|family name|given name|surname|municipality|comune|commune|city in|town in|village in|district in|province of|county in|state in|region of|album by|song by|single by|film directed by|television series|video game|novel by|book by|wikimedia list article|football club|cricket team|basketball team|musical band|rock band|pop band)\b/i;

const PERSON_DESC_RE =
  /\b(born|cricketer|footballer|soccer|actor|actress|singer|songwriter|musician|rapper|composer|politician|president|prime minister|minister|executive|ceo|entrepreneur|businessman|businesswoman|founder|investor|billionaire|scientist|physicist|chemist|biologist|mathematician|engineer|inventor|author|writer|novelist|poet|journalist|youtuber|influencer|streamer|director|producer|filmmaker|screenwriter|model|athlete|sprinter|swimmer|boxer|wrestler|fighter|tennis|basketball|baseball|golfer|driver|comedian|artist|painter|sculptor|photographer|designer|architect|philosopher|historian|economist|psychologist|physician|doctor|professor|educator|activist|philanthropist|diplomat|monarch|king|queen|prince|princess|emperor|astronaut|pilot|chef|dancer|choreographer|disc jockey|dj|player|coach|manager|umpire|referee|human)\b/i;

function normalizeMatchText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokensOverlapCount(queryNorm: string, candidateNorm: string): number {
  const qTokens = queryNorm.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0) return 0;
  const cTokens = new Set(candidateNorm.split(' ').filter((t) => t.length >= 2));
  let hits = 0;
  for (const tok of qTokens) {
    if (cTokens.has(tok) || candidateNorm.includes(tok)) {
      hits += 1;
    }
  }
  return hits;
}

function titleMatchesName(titleA: string, titleB: string): boolean {
  const a = normalizeMatchText(titleA);
  const b = normalizeMatchText(titleB);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const hits = tokensOverlapCount(a, b);
  const minTokens = Math.min(
    a.split(' ').filter((t) => t.length >= 2).length,
    b.split(' ').filter((t) => t.length >= 2).length
  );
  return minTokens > 0 && hits >= minTokens;
}

function extractTimelineFromText(
  birthDate: string,
  fullName: string,
  intro: string,
  career: string
): Array<{ year: string; title: string; description: string }> {
  const timeline: Array<{ year: string; title: string; description: string }> = [];
  const usedYears = new Set<string>();

  const birthYearMatch = birthDate.match(/\b(\d{4}(?:\s*BCE)?)\b/i);
  if (birthYearMatch?.[1]) {
    const y = birthYearMatch[1].trim();
    usedYears.add(y);
    timeline.push({
      year: y,
      title: 'Born',
      description: clampString(`${fullName} was born on ${birthDate}.`, 240),
    });
  }

  const sourceText = `${career}\n${intro}`.replace(/\n+/g, ' ');
  const sentences = sourceText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && s.length <= 320);

  const parsedEvents: Array<{ yearNum: number; year: string; title: string; description: string }> = [];
  for (const sentence of sentences) {
    const ym = sentence.match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/);
    if (!ym?.[1]) continue;
    const year = ym[1];
    if (usedYears.has(year)) continue;
    usedYears.add(year);
    const cleaned = sentence.replace(/\s+/g, ' ').trim();
    const shortTitle = cleaned
      .replace(/^In\s+\d{4},?\s*/i, '')
      .split(/[,:;—-]/)[0]
      .trim()
      .slice(0, 72);
    if (!shortTitle || shortTitle.length < 8) continue;
    parsedEvents.push({
      yearNum: Number(year),
      year,
      title: shortTitle,
      description: clampString(cleaned, 300),
    });
    if (parsedEvents.length >= 7) break;
  }

  parsedEvents.sort((a, b) => a.yearNum - b.yearNum);
  for (const ev of parsedEvents) {
    timeline.push({ year: ev.year, title: ev.title, description: ev.description });
  }
  return timeline.slice(0, 8);
}

interface WikidataEntityRecord {
  id?: string;
  labels?: { en?: { value?: string } };
  descriptions?: { en?: { value?: string } };
  aliases?: { en?: Array<{ value: string }> };
  sitelinks?: { enwiki?: { title?: string } };
  claims?: Record<
    string,
    Array<{
      mainsnak?: {
        datavalue?: {
          value?: string | { time?: string; id?: string };
        };
      };
    }>
  >;
}

interface CandidateProfile {
  enwikiTitle: string;
  qid: string;
  label: string;
  description: string;
  aliases: string[];
  wikiRank: number;
  wdRank: number;
  entity?: WikidataEntityRecord;
  score: number;
}

function getEntityClaimId(entity: WikidataEntityRecord | undefined, prop: string): string {
  const val = entity?.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
  return val && typeof val === 'object' ? val.id || '' : '';
}

function getEntityClaimTime(entity: WikidataEntityRecord | undefined, prop: string): string {
  const val = entity?.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
  return val && typeof val === 'object' ? val.time || '' : '';
}

function getEntityClaimStr(entity: WikidataEntityRecord | undefined, prop: string): string {
  const val = entity?.claims?.[prop]?.[0]?.mainsnak?.datavalue?.value;
  return typeof val === 'string' ? val.trim() : '';
}

function entityIsHuman(entity: WikidataEntityRecord | undefined): boolean {
  const instances = entity?.claims?.P31 || [];
  return instances.some((claim) => {
    const val = claim?.mainsnak?.datavalue?.value;
    return val && typeof val === 'object' && val.id === 'Q5';
  });
}

function scoreCandidate(query: string, candidate: CandidateProfile): number {
  const qNorm = normalizeMatchText(query);
  const titleText = candidate.enwikiTitle || candidate.label;
  const descText = candidate.description || candidate.entity?.descriptions?.en?.value || '';
  const allNames = [candidate.enwikiTitle, candidate.label, ...candidate.aliases].filter(Boolean);
  const titleNorm = normalizeMatchText(titleText);

  let score = 0;

  // Name/alias matching
  if (allNames.some((n) => normalizeMatchText(n) === qNorm)) {
    score += 75;
  } else if (allNames.some((n) => normalizeMatchText(n).startsWith(qNorm) && qNorm.length >= 2)) {
    score += 42;
  } else if (qNorm.length > 0) {
    const bestOverlap = Math.max(
      ...allNames.map((n) => tokensOverlapCount(qNorm, normalizeMatchText(n))),
      0
    );
    const qTokens = qNorm.split(' ').filter((t) => t.length >= 2).length;
    if (qTokens > 0 && bestOverlap >= qTokens) {
      score += 38;
    } else {
      score += bestOverlap * 12;
    }
  }

  // Human entity verification (strongest signal for famous-person directory)
  const isHuman = entityIsHuman(candidate.entity);
  if (isHuman) {
    score += 95;
  } else if (candidate.entity?.claims?.P31 && candidate.entity.claims.P31.length > 0) {
    // Entity explicitly has instance-of something other than human (city, song, surname, etc.)
    score -= 45;
  }

  // Biographical attributes boost
  if (getEntityClaimTime(candidate.entity, 'P569')) score += 18; // date of birth
  if (getEntityClaimId(candidate.entity, 'P106')) score += 12; // occupation
  if (candidate.enwikiTitle) score += 20;
  if (candidate.entity?.sitelinks?.enwiki?.title) score += 10;

  // Description keyword heuristics
  if (NON_PERSON_TITLE_RE.test(titleText)) score -= 140;
  if (NON_PERSON_DESC_RE.test(descText)) score -= 120;
  if (PERSON_DESC_RE.test(descText)) score += 35;

  // Slight preference for original search rank
  if (candidate.wikiRank >= 0) score += Math.max(0, 22 - candidate.wikiRank * 4);
  if (candidate.wdRank >= 0) score += Math.max(0, 20 - candidate.wdRank * 4);

  // Avoid matching completely unrelated short-string prefixes
  if (titleNorm && qNorm.length >= 4 && !titleNorm.includes(qNorm) && !isHuman && candidate.wdRank < 0) {
    score -= 20;
  }

  return score;
}

async function fetchMultiSourcePublicProfile(query: string): Promise<{
  draft: Record<string, unknown>;
  sourceCount: number;
  domainCount: number;
  summaryNote: string;
} | null> {
  const [wikiSearch, wdSearch, ddgData] = await Promise.all([
    fetchJsonWithTimeout<{
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    }>(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        query
      )}&srlimit=6&format=json`,
      5000
    ),
    fetchJsonWithTimeout<{
      search?: Array<{ id?: string; label?: string; description?: string; aliases?: string[] }>;
    }>(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
        query
      )}&language=en&uselang=en&limit=6&format=json`,
      5000
    ),
    fetchJsonWithTimeout<{
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      AbstractSource?: string;
      Image?: string;
    }>(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(
        query
      )}&format=json&no_redirect=1&no_html=1`,
      4000
    ),
  ]);

  const wikiTitles = (wikiSearch?.query?.search || [])
    .map((item) => item.title?.trim() || '')
    .filter((t) => t.length > 0 && !/\(disambiguation\)/i.test(t))
    .slice(0, 6);

  const wdItems = (wdSearch?.search || [])
    .filter((item) => item.id && /^Q\d+$/.test(item.id))
    .slice(0, 6);

  // Batch fetch lightweight metadata (description + wikibase_item QID) for Wikipedia search hits
  const wikiMetaRes =
    wikiTitles.length > 0
      ? await fetchJsonWithTimeout<{
          query?: {
            pages?: Record<
              string,
              {
                title?: string;
                missing?: boolean;
                description?: string;
                pageprops?: { wikibase_item?: string };
              }
            >;
          };
        }>(
          `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
            wikiTitles.join('|')
          )}&redirects=1&prop=pageprops|description&format=json`,
          5000
        )
      : null;

  const candidateMap = new Map<string, CandidateProfile>();
  const qidSet = new Set<string>();

  const wikiMetaPages = wikiMetaRes?.query?.pages ? Object.values(wikiMetaRes.query.pages) : [];
  for (const p of wikiMetaPages) {
    if (p.missing || !p.title) continue;
    const rankIdx = wikiTitles.findIndex((t) => t.toLowerCase() === p.title!.toLowerCase());
    const qid = p.pageprops?.wikibase_item && /^Q\d+$/.test(p.pageprops.wikibase_item)
      ? p.pageprops.wikibase_item
      : '';
    if (qid) qidSet.add(qid);
    const key = qid || `wiki:${p.title.toLowerCase()}`;
    candidateMap.set(key, {
      enwikiTitle: p.title,
      qid,
      label: p.title,
      description: p.description || '',
      aliases: [],
      wikiRank: rankIdx >= 0 ? rankIdx : 4,
      wdRank: -1,
      score: 0,
    });
  }

  // Ensure any raw wikiTitle that didn't map cleanly in wikiMetaPages still has a candidate
  if (candidateMap.size === 0 && wikiTitles.length > 0) {
    wikiTitles.forEach((title, idx) => {
      candidateMap.set(`wiki:${title.toLowerCase()}`, {
        enwikiTitle: title,
        qid: '',
        label: title,
        description: '',
        aliases: [],
        wikiRank: idx,
        wdRank: -1,
        score: 0,
      });
    });
  }

  wdItems.forEach((item, idx) => {
    const qid = item.id!;
    qidSet.add(qid);
    const existing = candidateMap.get(qid);
    if (existing) {
      existing.wdRank = idx;
      if (!existing.label && item.label) existing.label = item.label;
      if (!existing.description && item.description) existing.description = item.description;
      if (item.aliases?.length) {
        existing.aliases = Array.from(new Set([...existing.aliases, ...item.aliases]));
      }
    } else {
      candidateMap.set(qid, {
        enwikiTitle: '',
        qid,
        label: item.label || '',
        description: item.description || '',
        aliases: item.aliases || [],
        wikiRank: -1,
        wdRank: idx,
        score: 0,
      });
    }
  });

  // Single batched Wikidata call to inspect P31 (human), sitelinks, aliases, and biographical claims
  const allQids = Array.from(qidSet).slice(0, 10);
  const wdBatchData =
    allQids.length > 0
      ? await fetchJsonWithTimeout<{ entities?: Record<string, WikidataEntityRecord> }>(
          `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
            allQids.join('|')
          )}&props=claims|labels|descriptions|aliases|sitelinks&sitefilter=enwiki&languages=en&format=json`,
          5500
        )
      : null;

  const candidates = Array.from(candidateMap.values());
  for (const c of candidates) {
    if (c.qid && wdBatchData?.entities?.[c.qid]) {
      const entity = wdBatchData.entities[c.qid];
      c.entity = entity;
      if (!c.enwikiTitle && entity.sitelinks?.enwiki?.title) {
        c.enwikiTitle = entity.sitelinks.enwiki.title;
      }
      if (!c.label && entity.labels?.en?.value) {
        c.label = entity.labels.en.value;
      }
      if (!c.description && entity.descriptions?.en?.value) {
        c.description = entity.descriptions.en.value;
      }
      if (entity.aliases?.en?.length) {
        c.aliases = Array.from(
          new Set([...c.aliases, ...entity.aliases.en.map((a) => a.value.trim()).filter(Boolean)])
        );
      }
    }
    c.score = scoreCandidate(query, c);
  }

  candidates.sort((a, b) => b.score - a.score);
  const bestCandidate = candidates[0];

  // Fallback to DuckDuckGo heading only if no Wikipedia/Wikidata candidate was found
  const bestTitle =
    bestCandidate?.enwikiTitle?.trim() ||
    (!bestCandidate && ddgData?.Heading?.trim() ? ddgData.Heading.trim() : '');

  if (!bestTitle && !bestCandidate && !ddgData?.AbstractText) {
    return null;
  }

  const pageData = bestTitle
    ? await fetchJsonWithTimeout<{
        query?: {
          pages?: Record<
            string,
            {
              title?: string;
              missing?: boolean;
              fullurl?: string;
              extract?: string;
              description?: string;
              thumbnail?: { source?: string };
              pageprops?: { wikibase_item?: string };
            }
          >;
        };
      }>(
        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
          bestTitle
        )}&redirects=1&prop=extracts|pageprops|info|pageimages|description&explaintext=1&inprop=url&pithumbsize=900&format=json`,
        6000
      )
    : null;

  const pageObj = pageData?.query?.pages ? Object.values(pageData.query.pages)[0] : undefined;
  const page = pageObj && !pageObj.missing ? pageObj : undefined;

  const fullName = clampString(
    page?.title || bestCandidate?.label || ddgData?.Heading || bestTitle || query,
    LIMITS.fullNameMax
  );

  // Only trust DuckDuckGo abstract/image/URL if it refers to the same entity
  const ddgMatchesWinner =
    Boolean(ddgData?.Heading) &&
    (titleMatchesName(ddgData!.Heading!, fullName) || titleMatchesName(ddgData!.Heading!, query));

  const rawExtract =
    page?.extract ||
    (ddgMatchesWinner ? ddgData?.AbstractText : '') ||
    bestCandidate?.description ||
    '';
  const { intro, sections } = splitWikiSections(rawExtract);

  const shortBioSource = intro || (ddgMatchesWinner ? ddgData?.AbstractText : '') || rawExtract;
  const shortBio = clampString(
    shortBioSource.split(/(?<=[.!?])\s+/).slice(0, 2).join(' '),
    LIMITS.shortBioMax
  );
  const biography = clampString(intro || rawExtract, LIMITS.biographyMax);
  const earlyLife = pickSection(
    sections,
    [/early life|childhood|youth|background|origins/],
    LIMITS.earlyLifeMax
  );
  const education = pickSection(
    sections,
    [/education|academic|training|studies/],
    LIMITS.educationMax
  );
  const career = pickSection(
    sections,
    [/career|club career|international career|filmography|work|business|politics|leadership/],
    LIMITS.careerMax
  );
  const family = pickSection(sections, [/personal life|family/], LIMITS.familyMax);
  const awardsText = pickSection(
    sections,
    [/award|honour|honor|recognition|accolade|prize/],
    6000
  );
  const achievementsText = pickSection(
    sections,
    [/achievement|record|legacy|milestone|statistics|career statistics/],
    6000
  );

  const awards = extractBulletLines(awardsText, LIMITS.awardsMaxItems, 280);
  const achievements = extractBulletLines(achievementsText, LIMITS.achievementsMaxItems, 360);

  let profilePhoto = sanitizeHttpUrl(page?.thumbnail?.source);
  if (!profilePhoto && ddgMatchesWinner && ddgData?.Image) {
    const ddgImgCandidate = ddgData.Image.startsWith('/')
      ? `https://duckduckgo.com${ddgData.Image}`
      : ddgData.Image;
    profilePhoto = sanitizeHttpUrl(ddgImgCandidate);
  }

  const rawDesc = page?.description || bestCandidate?.description || '';
  let profession = rawDesc
    ? clampString(rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1), LIMITS.professionMax)
    : '';
  let birthDate = '';
  let deathDate = '';
  let birthplace = '';
  let nationality = '';
  let country = '';
  let alternativeNames: string[] = [];

  const linksSeen = new Set<string>();
  const links: Array<{ label: string; url: string }> = [];
  const pushLink = (label: string, rawUrl: unknown) => {
    if (links.length >= LIMITS.linksMaxItems) return;
    const url = sanitizeHttpUrl(rawUrl);
    if (!url) return;
    const key = url.replace(/\/+$/, '').toLowerCase();
    if (linksSeen.has(key)) return;
    linksSeen.add(key);
    links.push({ label: clampString(label, 120) || hostnameLabel(url), url });
  };

  const refsSeen = new Set<string>();
  const references: Array<{ title: string; url: string; source: string; license: string }> = [];
  const pushRef = (title: string, rawUrl: unknown, source: string, license: string) => {
    if (references.length >= LIMITS.referencesMaxItems) return;
    const url = sanitizeHttpUrl(rawUrl);
    if (!url) return;
    const key = url.replace(/\/+$/, '').toLowerCase();
    if (refsSeen.has(key)) return;
    refsSeen.add(key);
    references.push({
      title: clampString(title, 200) || `${fullName} — ${hostnameLabel(url)}`,
      url,
      source: clampString(source, 120) || hostnameLabel(url),
      license: clampString(license, 120) || 'Public Web Reference',
    });
  };

  if (page?.fullurl) {
    pushLink('Wikipedia', page.fullurl);
    pushRef(`${fullName} — Wikipedia`, page.fullurl, 'Wikipedia', 'CC BY-SA 4.0');
  }
  if (ddgMatchesWinner && ddgData?.AbstractURL) {
    const srcName = ddgData.AbstractSource || hostnameLabel(ddgData.AbstractURL);
    pushLink(srcName, ddgData.AbstractURL);
    pushRef(`${fullName} — ${srcName}`, ddgData.AbstractURL, srcName, 'Public Web Reference');
  }

  const qid =
    (page?.pageprops?.wikibase_item && /^Q\d+$/.test(page.pageprops.wikibase_item)
      ? page.pageprops.wikibase_item
      : '') || bestCandidate?.qid || '';

  let entity =
    bestCandidate?.entity && bestCandidate.qid === qid
      ? bestCandidate.entity
      : qid
        ? wdBatchData?.entities?.[qid]
        : undefined;

  if (qid && /^Q\d+$/.test(qid)) {
    const wdUrl = `https://www.wikidata.org/wiki/${qid}`;
    pushRef(`${fullName} (${qid}) — Wikidata`, wdUrl, 'Wikidata', 'CC0 1.0');

    if (!entity) {
      const wdData = await fetchJsonWithTimeout<{
        entities?: Record<string, WikidataEntityRecord>;
      }>(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          qid
        )}&props=claims|aliases|labels|descriptions&languages=en&format=json`,
        4500
      );
      entity = wdData?.entities?.[qid];
    }

    if (entity?.aliases?.en) {
      alternativeNames = Array.from(
        new Set(entity.aliases.en.map((a) => a.value.trim()).filter(Boolean))
      ).slice(0, LIMITS.altNamesMaxItems);
    }

    birthDate = formatWikidataDate(getEntityClaimTime(entity, 'P569'));
    deathDate = formatWikidataDate(getEntityClaimTime(entity, 'P570'));

    const birthPlaceId = getEntityClaimId(entity, 'P19');
    const citizenshipId = getEntityClaimId(entity, 'P27');
    const occupationId = getEntityClaimId(entity, 'P106');
    const idsToResolve = [birthPlaceId, citizenshipId, occupationId].filter((id) =>
      /^Q\d+$/.test(id)
    );
    if (idsToResolve.length > 0) {
      const labelData = await fetchJsonWithTimeout<{
        entities?: Record<string, { labels?: { en?: { value?: string } } }>;
      }>(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
          idsToResolve.join('|')
        )}&props=labels&languages=en&format=json`,
        4000
      );
      const getLabel = (id: string) => labelData?.entities?.[id]?.labels?.en?.value || '';
      if (birthPlaceId) birthplace = clampString(getLabel(birthPlaceId), LIMITS.birthplaceMax);
      if (citizenshipId) {
        const cLabel = clampString(getLabel(citizenshipId), LIMITS.countryMax);
        nationality = cLabel;
        country = cLabel;
      }
      if (!profession && occupationId) {
        const occ = getLabel(occupationId);
        if (occ)
          profession = clampString(
            occ.charAt(0).toUpperCase() + occ.slice(1),
            LIMITS.professionMax
          );
      }
    }

    // Add diverse non-Wikipedia verified websites & profiles from Wikidata
    const officialSite = getEntityClaimStr(entity, 'P856');
    if (officialSite) {
      pushLink('Official Website', officialSite);
      pushRef(
        `${fullName} — Official Website`,
        officialSite,
        hostnameLabel(officialSite),
        'Official Site'
      );
    }
    const britannicaId = getEntityClaimStr(entity, 'P1417');
    if (britannicaId) {
      const bUrl = `https://www.britannica.com/${britannicaId.replace(/^\/+/, '')}`;
      pushLink('Britannica', bUrl);
      pushRef(
        `${fullName} — Encyclopaedia Britannica`,
        bUrl,
        'britannica.com',
        'Public Web Reference'
      );
    }
    const imdbId = getEntityClaimStr(entity, 'P345');
    if (imdbId) {
      const iUrl = `https://www.imdb.com/name/${imdbId}/`;
      pushLink('IMDb', iUrl);
      pushRef(`${fullName} — IMDb`, iUrl, 'imdb.com', 'Public Web Reference');
    }
    const xHandle = getEntityClaimStr(entity, 'P2002');
    if (xHandle) pushLink('X (Twitter)', `https://x.com/${encodeURIComponent(xHandle)}`);
    const igHandle = getEntityClaimStr(entity, 'P2003');
    if (igHandle) pushLink('Instagram', `https://www.instagram.com/${encodeURIComponent(igHandle)}/`);
    const ytChannel = getEntityClaimStr(entity, 'P2397');
    if (ytChannel)
      pushLink('YouTube', `https://www.youtube.com/channel/${encodeURIComponent(ytChannel)}`);
    const fbHandle = getEntityClaimStr(entity, 'P2013');
    if (fbHandle) pushLink('Facebook', `https://www.facebook.com/${encodeURIComponent(fbHandle)}`);
    const spotifyId = getEntityClaimStr(entity, 'P1902');
    if (spotifyId)
      pushLink('Spotify', `https://open.spotify.com/artist/${encodeURIComponent(spotifyId)}`);
    const ghHandle = getEntityClaimStr(entity, 'P2037');
    if (ghHandle) pushLink('GitHub', `https://github.com/${encodeURIComponent(ghHandle)}`);
  }

  const timeline = extractTimelineFromText(birthDate, fullName, intro, career);

  const distinctDomains = new Set<string>();
  for (const ref of references) {
    distinctDomains.add(hostnameLabel(ref.url));
  }

  if (!biography && !shortBio && references.length === 0) {
    return null;
  }

  return {
    draft: {
      fullName,
      alternativeNames,
      nickname: '',
      profilePhoto,
      birthDate,
      deathDate,
      birthplace,
      nationality,
      country,
      profession,
      shortBio,
      biography,
      earlyLife,
      education,
      career,
      family,
      achievements,
      awards,
      famousQuotes: [],
      timeline,
      links,
      references,
      isPublished: false,
    },
    sourceCount: references.length,
    domainCount: distinctDomains.size,
    summaryNote: `Imported "${fullName}" across ${distinctDomains.size} public source${distinctDomains.size === 1 ? '' : 's'} (${references.length} reference${references.length === 1 ? '' : 's'}, ${links.length} link${links.length === 1 ? '' : 's'}). Review facts before publishing.`,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use('/api', express.json({ limit: '16kb' }));

  app.post('/api/import-person', async (req: Request, res: Response) => {
    const authResult = await verifyAdminFromRequest(req);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    if (!checkRateLimit(authResult.admin.uid)) {
      res.status(429).json({
        error: 'Too many search imports in a short window. Please wait a few minutes and try again.',
      });
      return;
    }

    const rawQuery = (req.body as { query?: unknown } | undefined)?.query;
    if (typeof rawQuery !== 'string') {
      res.status(400).json({ error: 'Please enter a person name to search.' });
      return;
    }
    const query = rawQuery.replace(/\s+/g, ' ').trim();
    if (query.length < MIN_QUERY_LEN || query.length > MAX_QUERY_LEN) {
      res.status(400).json({
        error: `Search name must be between ${MIN_QUERY_LEN} and ${MAX_QUERY_LEN} characters.`,
      });
      return;
    }

    const cacheKey = query.toLowerCase();
    const cachedResult = getCachedSearch(cacheKey);
    if (cachedResult) {
      res.status(200).json({ ...cachedResult, cached: true });
      return;
    }

    let geminiFailureReason = '';
    const ai = getGeminiClient();
    const canTryGoogleGrounding = ai !== null && Date.now() >= googleSearchCooldownUntil;

    if (canTryGoogleGrounding && ai) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const searchPromise = ai.interactions.create({
          model: 'gemini-helium',
          input: buildSearchPrompt(query),
          tools: [{ type: 'google_search' }],
          store: false,
        });
        // Prevent unhandled rejection if timeout wins the race
        void searchPromise.catch(() => {});

        const interaction = await Promise.race([
          searchPromise,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(Object.assign(new Error('Google search request timed out'), { isTimeout: true })),
              6500
            );
          }),
        ]);
        if (timer) clearTimeout(timer);

        const outputText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
        const parsed = parseJsonObjectFromText(outputText);
        const groundingSources = extractGroundingSources(interaction.steps);

        if (parsed) {
          const { draft, sourceCount, domainCount } = sanitizeDraftAndMergeSources(
            parsed,
            groundingSources,
            query
          );
          const responsePayload = {
            draft,
            sourceCount,
            domainCount,
            provider: 'google_search',
            summaryNote:
              sourceCount > 0
                ? `Imported "${draft.fullName}" using Google Web Search across ${domainCount} website${domainCount === 1 ? '' : 's'} (${sourceCount} reference${sourceCount === 1 ? '' : 's'}). Review facts before publishing.`
                : `Imported "${draft.fullName}" using Google Web Search. Please verify details and add sources before publishing.`,
          };
          setCachedSearch(cacheKey, responsePayload);
          res.status(200).json(responsePayload);
          return;
        }
        geminiFailureReason = 'non-json';
      } catch (err) {
        if (timer) clearTimeout(timer);
        const typedErr = err as { status?: number; isTimeout?: boolean };
        const status = typedErr?.status;
        if (status === 429) {
          googleSearchCooldownUntil = Date.now() + GOOGLE_SEARCH_COOLDOWN_MS;
          geminiFailureReason = 'quota';
        } else if (status === 401 || status === 403) {
          googleSearchCooldownUntil = Date.now() + GOOGLE_SEARCH_COOLDOWN_MS;
          geminiFailureReason = 'auth';
        } else if (typedErr?.isTimeout) {
          googleSearchCooldownUntil = Date.now() + GOOGLE_SEARCH_COOLDOWN_MS;
          geminiFailureReason = 'timeout';
        } else {
          geminiFailureReason = 'error';
        }
        console.warn(
          'Google search grounding unavailable, switching to multi-source fallback:',
          status ?? geminiFailureReason
        );
      }
    } else {
      geminiFailureReason = !ai ? 'missing-key' : 'cooldown';
    }

    try {
      const fallback = await fetchMultiSourcePublicProfile(query);
      if (!fallback) {
        res.status(404).json({
          error: `No public biographical profile was found for "${query}". Try checking the spelling or using the person's full name.`,
        });
        return;
      }
      const noteSuffix =
        geminiFailureReason === 'quota' ||
        geminiFailureReason === 'cooldown' ||
        geminiFailureReason === 'timeout'
          ? ' (Fast live multi-source lookup used.)'
          : '';
      const responsePayload = {
        ...fallback,
        provider: 'multi_source',
        summaryNote: `${fallback.summaryNote}${noteSuffix}`,
      };
      setCachedSearch(cacheKey, responsePayload);
      res.status(200).json(responsePayload);
    } catch (fallbackErr) {
      console.error('Multi-source fallback error:', fallbackErr instanceof Error ? fallbackErr.message : 'failed');
      res.status(502).json({
        error: 'Search is temporarily unavailable right now. Please try again in a moment.',
      });
    }
  });

  app.all('/api/import-person', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Send a POST request to /api/import-person.' });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    // HMR WebSocket upgrades are unavailable behind the preview proxy; serve @vite/client
    // with only the WebSocket connect call suppressed so CSS injection and exports stay intact.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* WebSocket HMR disabled in preview proxy */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`FAMOUSVERSE server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
