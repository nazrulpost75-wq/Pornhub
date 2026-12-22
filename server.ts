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

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Google Web Search import is not configured yet. Add GEMINI_API_KEY in AI Studio Settings > Secrets and try again.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: buildSearchPrompt(query),
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const outputText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
      const parsed = parseJsonObjectFromText(outputText);
      const groundingSources = extractGroundingSources(interaction.steps);

      if (!parsed) {
        console.error('Google search import returned non-JSON payload for query length:', query.length);
        res.status(502).json({
          error: 'Web search completed, but could not structure the biography details. Please try a clearer full name.',
        });
        return;
      }

      const { draft, sourceCount, domainCount } = sanitizeDraftAndMergeSources(
        parsed,
        groundingSources,
        query
      );

      const responsePayload = {
        draft,
        sourceCount,
        domainCount,
        summaryNote:
          sourceCount > 0
            ? `Imported "${draft.fullName}" using Google Web Search across ${domainCount} website${domainCount === 1 ? '' : 's'} (${sourceCount} reference${sourceCount === 1 ? '' : 's'}). Review facts before publishing.`
            : `Imported "${draft.fullName}" using Google Web Search. Please verify details and add sources before publishing.`,
      };
      setCachedSearch(cacheKey, responsePayload);
      res.status(200).json(responsePayload);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      console.error('Google search import error:', status ?? 'unknown', err instanceof Error ? err.message : 'failed');
      if (status === 429) {
        res.status(429).json({
          error: 'Search quota reached temporarily. Please wait a minute and try again.',
        });
        return;
      }
      if (status === 401 || status === 403) {
        res.status(503).json({
          error: 'Server search credentials were rejected. Check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({
        error: 'Google Web Search import failed right now. Please try again shortly.',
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
