import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { auth, db } from './config';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_WEBSITE_SETTINGS,
  type ActivityLogRecord,
  type PersonFormInput,
  type PersonProfile,
  type WebsiteSettingKey,
  type WebsiteSettings,
} from '../types/profile';
import { ensureValidId, sanitizePersonPayload, slugifyPersonId } from '../utils/validation';
import { parseAdsterraConfig, serializeAdsterraConfig } from '../utils/adsterra';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function parseFriendlyError(error: unknown, fallback = 'An unexpected error occurred.'): string {
  if (!(error instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(error.message) as FirestoreErrorInfo;
    if (parsed?.error) {
      if (parsed.error.toLowerCase().includes('quota exceeded')) {
        return 'Daily database quota has been reached. Please try again after midnight Pacific.';
      }
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Permission denied. Make sure you are signed in with an authorized administrator account.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return error.message || fallback;
}

function mapPersonDoc(snap: QueryDocumentSnapshot<DocumentData>): PersonProfile {
  const data = snap.data() as Record<string, unknown>;
  return {
    id: (data.id as string) || snap.id,
    fullName: (data.fullName as string) || '',
    alternativeNames: Array.isArray(data.alternativeNames) ? (data.alternativeNames as string[]) : [],
    nickname: (data.nickname as string) || '',
    profilePhoto: (data.profilePhoto as string) || '',
    gallery: Array.isArray(data.gallery) ? (data.gallery as PersonProfile['gallery']) : [],
    birthDate: (data.birthDate as string) || '',
    deathDate: (data.deathDate as string) || '',
    birthplace: (data.birthplace as string) || '',
    nationality: (data.nationality as string) || '',
    country: (data.country as string) || '',
    profession: (data.profession as string) || '',
    shortBio: (data.shortBio as string) || '',
    biography: (data.biography as string) || '',
    earlyLife: (data.earlyLife as string) || '',
    education: (data.education as string) || '',
    career: (data.career as string) || '',
    achievements: Array.isArray(data.achievements) ? (data.achievements as string[]) : [],
    awards: Array.isArray(data.awards) ? (data.awards as string[]) : [],
    family: (data.family as string) || '',
    famousQuotes: Array.isArray(data.famousQuotes) ? (data.famousQuotes as PersonProfile['famousQuotes']) : [],
    timeline: Array.isArray(data.timeline) ? (data.timeline as PersonProfile['timeline']) : [],
    references: Array.isArray(data.references) ? (data.references as PersonProfile['references']) : [],
    links: Array.isArray(data.links) ? (data.links as PersonProfile['links']) : [],
    isFeatured: Boolean(data.isFeatured),
    isPublished: Boolean(data.isPublished),
    views: typeof data.views === 'number' ? data.views : 0,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

// ==========================================
// Public Queries
// ==========================================

export interface PaginatedPeopleResult {
  people: PersonProfile[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

export async function fetchPublishedPeoplePage(
  pageSize = 8,
  cursorDoc?: QueryDocumentSnapshot<DocumentData> | null
): Promise<PaginatedPeopleResult> {
  const path = 'people';
  try {
    const constraints = [
      where('isPublished', '==', true),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      ...(cursorDoc ? [startAfter(cursorDoc)] : []),
      limit(pageSize + 1),
    ];
    const q = query(collection(db, path), ...constraints);
    const snap = await getDocs(q);
    const docs = snap.docs;
    const hasMore = docs.length > pageSize;
    const slice = hasMore ? docs.slice(0, pageSize) : docs;
    return {
      people: slice.map(mapPersonDoc),
      lastDoc: slice.length > 0 ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    // Fallback if composite index is still building: simple published filter ordered client-side
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('index')) {
      try {
        const fallbackQ = query(
          collection(db, path),
          where('isPublished', '==', true),
          limit(60)
        );
        const snap = await getDocs(fallbackQ);
        const all = snap.docs.map(mapPersonDoc);
        all.sort((a, b) => {
          const at =
            a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
              ? Number((a.createdAt as { seconds: number }).seconds)
              : 0;
          const bt =
            b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
              ? Number((b.createdAt as { seconds: number }).seconds)
              : 0;
          return bt - at;
        });
        return {
          people: all,
          lastDoc: null,
          hasMore: false,
        };
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPublishedPeople(maxItems = 150): Promise<PersonProfile[]> {
  const path = 'people';
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapPersonDoc);
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('index') || msg.includes('createdat')) {
      try {
        const fallbackQ = query(
          collection(db, path),
          where('isPublished', '==', true),
          limit(maxItems)
        );
        const snap = await getDocs(fallbackQ);
        const all = snap.docs.map(mapPersonDoc);
        all.sort((a, b) => {
          const at =
            a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
              ? Number((a.createdAt as { seconds: number }).seconds)
              : 0;
          const bt =
            b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
              ? Number((b.createdAt as { seconds: number }).seconds)
              : 0;
          return bt - at;
        });
        return all;
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function incrementProfileView(personId: string): Promise<boolean> {
  const safeId = ensureValidId(personId);
  const sessionKey = `fv_viewed_${safeId}`;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage.getItem(sessionKey) === '1') {
      return false;
    }
    await updateDoc(doc(db, 'people', safeId), {
      views: increment(1),
    });
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(sessionKey, '1');
    }
    return true;
  } catch (error) {
    // Do not interrupt visitor reading experience if view counter write fails (e.g. offline/quota)
    console.warn('View counter update skipped:', error instanceof Error ? error.message : String(error));
    return false;
  }
}

// ==========================================
// Website Settings
// ==========================================

const SETTING_KEYS: WebsiteSettingKey[] = [
  'websiteName',
  'logoText',
  'tagline',
  'footerText',
  'aboutSection',
  'adsterraConfig',
];

export async function fetchWebsiteSettings(): Promise<WebsiteSettings> {
  const path = 'websiteSettings';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('settingKey', 'in', SETTING_KEYS), limit(12))
    );
    const merged: WebsiteSettings = {
      ...DEFAULT_WEBSITE_SETTINGS,
      adsterraConfig: parseAdsterraConfig(null),
    };
    snap.docs.forEach((d) => {
      const data = d.data() as { settingKey?: WebsiteSettingKey; settingValue?: string };
      if (data.settingKey && SETTING_KEYS.includes(data.settingKey) && typeof data.settingValue === 'string') {
        if (data.settingKey === 'adsterraConfig') {
          merged.adsterraConfig = parseAdsterraConfig(data.settingValue);
        } else if (data.settingValue.trim().length > 0) {
          merged[data.settingKey] = data.settingValue;
        }
      }
    });
    return merged;
  } catch {
    return {
      ...DEFAULT_WEBSITE_SETTINGS,
      adsterraConfig: parseAdsterraConfig(null),
    };
  }
}

export async function saveWebsiteSetting(key: WebsiteSettingKey, value: string): Promise<void> {
  const path = `websiteSettings/${key}`;
  try {
    await setDoc(doc(db, 'websiteSettings', key), {
      settingKey: key,
      settingValue: value.trim().slice(0, BLUEPRINT_LIMITS.settingValueMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAllWebsiteSettings(settings: WebsiteSettings, adminId: string): Promise<void> {
  const serializedAds = serializeAdsterraConfig(settings.adsterraConfig);
  await Promise.all([
    saveWebsiteSetting('websiteName', settings.websiteName ?? DEFAULT_WEBSITE_SETTINGS.websiteName),
    saveWebsiteSetting('logoText', settings.logoText ?? DEFAULT_WEBSITE_SETTINGS.logoText),
    saveWebsiteSetting('tagline', settings.tagline ?? DEFAULT_WEBSITE_SETTINGS.tagline),
    saveWebsiteSetting('footerText', settings.footerText ?? DEFAULT_WEBSITE_SETTINGS.footerText),
    saveWebsiteSetting('aboutSection', settings.aboutSection ?? DEFAULT_WEBSITE_SETTINGS.aboutSection),
    saveWebsiteSetting('adsterraConfig', serializedAds),
  ]);
  await recordActivityLog(
    adminId,
    'Updated Website Settings',
    `Saved site branding, about copy, and Adsterra settings (${settings.adsterraConfig.enabled ? 'ads enabled' : 'ads off'}).`
  );
}

// ==========================================
// Admin Role Verification & Management
// ==========================================

export async function checkAdminRoleDoc(uid: string): Promise<boolean> {
  const safeUid = ensureValidId(uid);
  const path = `adminRoles/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'adminRoles', safeUid));
    if (!snap.exists()) return false;
    const role = snap.data()?.role;
    return role === 'admin' || role === 'superadmin';
  } catch (error) {
    console.warn(`Admin role check failed for ${path}:`, error);
    return false;
  }
}

export async function ensureAdminRoleDoc(uid: string, role: 'admin' | 'superadmin' = 'superadmin'): Promise<void> {
  const safeUid = ensureValidId(uid);
  const path = `adminRoles/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'adminRoles', safeUid));
    if (!snap.exists()) {
      await setDoc(doc(db, 'adminRoles', safeUid), {
        userId: safeUid,
        role,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn(`Could not register adminRoles doc at ${path}:`, error);
  }
}

// ==========================================
// Admin People CRUD
// ==========================================

export async function fetchAllPeopleAdmin(maxItems = 150): Promise<PersonProfile[]> {
  const path = 'people';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map(mapPersonDoc);
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('index') || msg.includes('createdat')) {
      try {
        const fallbackSnap = await getDocs(query(collection(db, path), limit(maxItems)));
        const list = fallbackSnap.docs.map(mapPersonDoc);
        list.sort((a, b) => {
          const at =
            a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
              ? Number((a.createdAt as { seconds: number }).seconds)
              : 0;
          const bt =
            b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
              ? Number((b.createdAt as { seconds: number }).seconds)
              : 0;
          return bt - at;
        });
        return list;
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublishedCount(): Promise<number> {
  try {
    const snap = await getCountFromServer(
      query(collection(db, 'people'), where('isPublished', '==', true))
    );
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function createPersonProfile(
  input: PersonFormInput,
  adminId: string,
  customId?: string
): Promise<PersonProfile> {
  const baseSlug = customId ? ensureValidId(customId) : slugifyPersonId(input.fullName);
  let targetId = baseSlug;

  // Ensure uniqueness without overwriting an existing entry unexpectedly
  const existingSnap = await getDoc(doc(db, 'people', targetId));
  if (existingSnap.exists()) {
    targetId = ensureValidId(`${baseSlug}-${Date.now().toString(36)}`);
  }

  const sanitized = sanitizePersonPayload(input, targetId);
  const path = `people/${targetId}`;
  try {
    await setDoc(doc(db, 'people', targetId), {
      ...sanitized,
      views: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(
      adminId,
      'Created Profile',
      `Added "${sanitized.fullName}" (${sanitized.isPublished ? 'Published' : 'Draft'}).`
    );
    return {
      ...sanitized,
      views: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePersonProfile(
  personId: string,
  input: PersonFormInput,
  adminId: string
): Promise<void> {
  const safeId = ensureValidId(personId);
  const sanitized = sanitizePersonPayload(input, safeId);
  const path = `people/${safeId}`;
  try {
    await updateDoc(doc(db, 'people', safeId), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(
      adminId,
      'Updated Profile',
      `Updated "${sanitized.fullName}" (${sanitized.isPublished ? 'Published' : 'Draft'}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePersonPublished(
  person: PersonProfile,
  nextPublished: boolean,
  adminId: string
): Promise<void> {
  const safeId = ensureValidId(person.id);
  const path = `people/${safeId}`;
  try {
    await updateDoc(doc(db, 'people', safeId), {
      isPublished: nextPublished,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(
      adminId,
      nextPublished ? 'Published Profile' : 'Unpublished Profile',
      `${nextPublished ? 'Published' : 'Moved to drafts'} "${person.fullName}".`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePersonFeatured(
  person: PersonProfile,
  nextFeatured: boolean,
  adminId: string
): Promise<void> {
  const safeId = ensureValidId(person.id);
  const path = `people/${safeId}`;
  try {
    await updateDoc(doc(db, 'people', safeId), {
      isFeatured: nextFeatured,
      updatedAt: serverTimestamp(),
    });
    await recordActivityLog(
      adminId,
      nextFeatured ? 'Featured Profile' : 'Unfeatured Profile',
      `${nextFeatured ? 'Marked as featured' : 'Removed featured mark from'} "${person.fullName}".`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePersonProfile(person: PersonProfile, adminId: string): Promise<void> {
  const safeId = ensureValidId(person.id);
  const path = `people/${safeId}`;
  try {
    await deleteDoc(doc(db, 'people', safeId));
    await recordActivityLog(adminId, 'Deleted Profile', `Deleted "${person.fullName}".`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// Activity Logs
// ==========================================

export async function recordActivityLog(
  adminId: string,
  action: string,
  details: string
): Promise<void> {
  const safeAdminId = ensureValidId(adminId);
  const logId = ensureValidId(`log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const path = `activityLogs/${logId}`;
  try {
    await setDoc(doc(db, 'activityLogs', logId), {
      adminId: safeAdminId,
      action: action.trim().slice(0, BLUEPRINT_LIMITS.actionMax),
      details: details.trim().slice(0, BLUEPRINT_LIMITS.detailsMax),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchActivityLogs(maxItems = 50): Promise<ActivityLogRecord[]> {
  const path = 'activityLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        adminId: (data.adminId as string) || '',
        action: (data.action as string) || '',
        details: (data.details as string) || '',
        createdAt: data.createdAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
