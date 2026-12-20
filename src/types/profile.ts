export interface GalleryItem {
  url: string;
  caption?: string;
  attribution?: string;
  license?: string;
}

export interface QuoteItem {
  text: string;
  context?: string;
}

export interface TimelineItem {
  year: string;
  title: string;
  description?: string;
}

export interface ReferenceItem {
  title: string;
  url: string;
  source?: string;
  license?: string;
}

export interface ProfileLink {
  label: string;
  url: string;
}

export interface PersonProfile {
  id: string;
  fullName: string;
  alternativeNames?: string[];
  nickname?: string;
  profilePhoto?: string;
  gallery?: GalleryItem[];
  birthDate?: string;
  deathDate?: string;
  birthplace?: string;
  nationality?: string;
  country: string;
  profession: string;
  shortBio?: string;
  biography?: string;
  earlyLife?: string;
  education?: string;
  career?: string;
  achievements?: string[];
  awards?: string[];
  family?: string;
  famousQuotes?: QuoteItem[];
  timeline?: TimelineItem[];
  references?: ReferenceItem[];
  links?: ProfileLink[];
  isFeatured: boolean;
  isPublished: boolean;
  views: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PersonFormInput = Omit<PersonProfile, 'id' | 'views' | 'createdAt' | 'updatedAt'> & {
  id?: string;
};

export interface AdminRoleRecord {
  userId: string;
  role: 'admin' | 'superadmin';
  createdAt?: unknown;
}

export interface AdsterraBannerSlot {
  enabled: boolean;
  width: number;
  height: number;
  code: string;
}

export interface AdsterraNativeSlot {
  enabled: boolean;
  code: string;
}

export interface AdsterraConfig {
  enabled: boolean;
  topBanner: AdsterraBannerSlot;
  inFeedNative: AdsterraNativeSlot;
  footerBanner: AdsterraBannerSlot;
  smartlinkUrl: string;
  smartlinkLabel: string;
  socialBarScriptUrl: string;
  popunderScriptUrl: string;
}

export type WebsiteSettingKey =
  | 'websiteName'
  | 'logoText'
  | 'tagline'
  | 'footerText'
  | 'aboutSection'
  | 'adsterraConfig';

export interface WebsiteSettings {
  websiteName: string;
  logoText: string;
  tagline: string;
  footerText: string;
  aboutSection: string;
  adsterraConfig: AdsterraConfig;
}

export interface ActivityLogRecord {
  id: string;
  adminId: string;
  action: string;
  details: string;
  createdAt?: unknown;
}

export const DEFAULT_ADSTERRA_CONFIG: AdsterraConfig = {
  enabled: false,
  topBanner: {
    enabled: false,
    width: 728,
    height: 90,
    code: '',
  },
  inFeedNative: {
    enabled: false,
    code: '',
  },
  footerBanner: {
    enabled: false,
    width: 728,
    height: 90,
    code: '',
  },
  smartlinkUrl: '',
  smartlinkLabel: 'Sponsored Partner',
  socialBarScriptUrl: '',
  popunderScriptUrl: '',
};

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  websiteName: 'FAMOUSVERSE',
  logoText: 'FAMOUSVERSE',
  tagline: "Discover the stories behind the world's most remarkable people.",
  footerText: 'FAMOUSVERSE — Curated biographical portraits and historical records.',
  aboutSection:
    'FAMOUSVERSE is a global directory dedicated to preserving and presenting the lives of remarkable scientists, inventors, mathematicians, artists, and thinkers. Every published biography is structured for clarity—bringing together verified dates, formative years, major milestones, primary quotes, archival imagery, and direct references without distraction.\n\nOur editorial workflow draws from established historical scholarship and open public archives including Wikipedia, Wikidata, and Wikimedia Commons. Every imported entry undergoes human review prior to publication to uphold factual accuracy and clear image attribution.',
  adsterraConfig: DEFAULT_ADSTERRA_CONFIG,
};

export const BLUEPRINT_LIMITS = {
  idMax: 128,
  fullNameMax: 160,
  nicknameMax: 120,
  profilePhotoMax: 220000,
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
  galleryMaxItems: 16,
  achievementsMaxItems: 25,
  awardsMaxItems: 25,
  quotesMaxItems: 15,
  timelineMaxItems: 30,
  referencesMaxItems: 25,
  linksMaxItems: 20,
  settingValueMax: 10000,
  actionMax: 120,
  detailsMax: 1000,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
