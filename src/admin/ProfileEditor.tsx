import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth, firebaseConfig } from '../firebase/config';
import {
  checkStorageBucketHealth,
  uploadPersonImage,
  type StorageBucketHealth,
} from '../firebase/storage';
import {
  importFromGoogleWebSearch,
  mergeUniqueGallery,
  mergeUniqueLinks,
  mergeUniqueReferences,
} from '../services/openArchiveImport';
import type {
  GalleryItem,
  PersonFormInput,
  PersonProfile,
  ProfileLink,
  QuoteItem,
  ReferenceItem,
  TimelineItem,
} from '../types/profile';
import { sanitizeUrl, slugifyPersonId } from '../utils/validation';

interface ProfileEditorProps {
  initialProfile: PersonProfile | null;
  saving: boolean;
  onSave: (form: PersonFormInput, existingId?: string) => Promise<void>;
  onCancel: () => void;
  onPreview: (previewProfile: PersonProfile) => void;
  onRecordImportLog: (summary: string) => void;
}

function emptyForm(): PersonFormInput {
  return {
    fullName: '',
    alternativeNames: [],
    nickname: '',
    profilePhoto: '',
    gallery: [],
    birthDate: '',
    deathDate: '',
    birthplace: '',
    nationality: '',
    country: '',
    profession: '',
    shortBio: '',
    biography: '',
    earlyLife: '',
    education: '',
    career: '',
    achievements: [],
    awards: [],
    family: '',
    famousQuotes: [],
    timeline: [],
    references: [],
    links: [],
    isFeatured: false,
    isPublished: false,
  };
}

function linesToArray(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function ProfileEditor({
  initialProfile,
  saving,
  onSave,
  onCancel,
  onPreview,
  onRecordImportLog,
}: ProfileEditorProps) {
  const [form, setForm] = useState<PersonFormInput>(() => {
    if (!initialProfile) return emptyForm();
    return {
      id: initialProfile.id,
      fullName: initialProfile.fullName,
      alternativeNames: initialProfile.alternativeNames ?? [],
      nickname: initialProfile.nickname ?? '',
      profilePhoto: initialProfile.profilePhoto ?? '',
      gallery: initialProfile.gallery ?? [],
      birthDate: initialProfile.birthDate ?? '',
      deathDate: initialProfile.deathDate ?? '',
      birthplace: initialProfile.birthplace ?? '',
      nationality: initialProfile.nationality ?? '',
      country: initialProfile.country ?? '',
      profession: initialProfile.profession ?? '',
      shortBio: initialProfile.shortBio ?? '',
      biography: initialProfile.biography ?? '',
      earlyLife: initialProfile.earlyLife ?? '',
      education: initialProfile.education ?? '',
      career: initialProfile.career ?? '',
      achievements: initialProfile.achievements ?? [],
      awards: initialProfile.awards ?? [],
      family: initialProfile.family ?? '',
      famousQuotes: initialProfile.famousQuotes ?? [],
      timeline: initialProfile.timeline ?? [],
      references: initialProfile.references ?? [],
      links: initialProfile.links ?? [],
      isFeatured: initialProfile.isFeatured,
      isPublished: initialProfile.isPublished,
    };
  });

  const [altNamesText, setAltNamesText] = useState(
    (initialProfile?.alternativeNames ?? []).join('\n')
  );
  const [achievementsText, setAchievementsText] = useState(
    (initialProfile?.achievements ?? []).join('\n')
  );
  const [awardsText, setAwardsText] = useState(
    (initialProfile?.awards ?? []).join('\n')
  );

  // Importer state
  const [importQuery, setImportQuery] = useState('');
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Upload & media URL state
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [galleryNotice, setGalleryNotice] = useState<string | null>(null);
  const [previewBroken, setPreviewBroken] = useState(false);
  const [bucketHealth, setBucketHealth] = useState<StorageBucketHealth | null>(null);
  const [newGalleryUrl, setNewGalleryUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void checkStorageBucketHealth().then((health) => {
      if (!cancelled) {
        setBucketHealth(health);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setPreviewBroken(false);
  }, [form.profilePhoto]);

  const updateField = <K extends keyof PersonFormInput>(key: K, value: PersonFormInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const buildCurrentPayload = (): PersonFormInput => ({
    ...form,
    alternativeNames: linesToArray(altNamesText),
    achievements: linesToArray(achievementsText),
    awards: linesToArray(awardsText),
  });

  const handleImport = async () => {
    const query = importQuery.trim();
    if (!query) return;
    setImporting(true);
    setImportError(null);
    setImportStatus(null);
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Your admin session is missing. Please sign in again.');
      }
      const idToken = await currentUser.getIdToken();
      const result = await importFromGoogleWebSearch(query, idToken);
      const d = result.draft;
      const incomingName = (d.fullName || '').trim().toLowerCase();
      const currentName = form.fullName.trim().toLowerCase();
      const isDifferentPerson = !currentName || (incomingName.length > 0 && currentName !== incomingName);

      setPreviewBroken(false);
      setForm((prev) => {
        if (isDifferentPerson) {
          return {
            ...prev,
            fullName: d.fullName || query,
            nickname: d.nickname || '',
            profilePhoto: d.profilePhoto || '',
            birthDate: d.birthDate || '',
            deathDate: d.deathDate || '',
            birthplace: d.birthplace || '',
            nationality: d.nationality || '',
            country: d.country || '',
            profession: d.profession || '',
            shortBio: d.shortBio || '',
            biography: d.biography || '',
            earlyLife: d.earlyLife || '',
            education: d.education || '',
            career: d.career || '',
            family: d.family || '',
            famousQuotes: d.famousQuotes ?? [],
            timeline: d.timeline ?? [],
            gallery: d.gallery ?? [],
            references: d.references ?? [],
            links: d.links ?? [],
            isPublished: false, // Never auto-publish imported data
          };
        }
        return {
          ...prev,
          fullName: d.fullName || prev.fullName,
          nickname: d.nickname || prev.nickname,
          profilePhoto: prev.profilePhoto || d.profilePhoto || '',
          birthDate: d.birthDate || prev.birthDate,
          deathDate: d.deathDate || prev.deathDate,
          birthplace: d.birthplace || prev.birthplace,
          nationality: d.nationality || prev.nationality,
          country: d.country || prev.country,
          profession: d.profession || prev.profession,
          shortBio: d.shortBio || prev.shortBio,
          biography: d.biography || prev.biography,
          earlyLife: d.earlyLife || prev.earlyLife,
          education: d.education || prev.education,
          career: d.career || prev.career,
          family: d.family || prev.family,
          famousQuotes:
            d.famousQuotes && d.famousQuotes.length > 0 ? d.famousQuotes : prev.famousQuotes,
          timeline: d.timeline && d.timeline.length > 0 ? d.timeline : prev.timeline,
          gallery:
            d.gallery && d.gallery.length > 0
              ? mergeUniqueGallery(prev.gallery ?? [], d.gallery, 16)
              : prev.gallery,
          references:
            d.references && d.references.length > 0
              ? mergeUniqueReferences(prev.references ?? [], d.references, 25)
              : prev.references,
          links:
            d.links && d.links.length > 0
              ? mergeUniqueLinks(prev.links ?? [], d.links, 20)
              : prev.links,
          isPublished: false, // Never auto-publish imported data
        };
      });
      if (isDifferentPerson) {
        setAltNamesText((d.alternativeNames ?? []).join('\n'));
        setAchievementsText((d.achievements ?? []).join('\n'));
        setAwardsText((d.awards ?? []).join('\n'));
      } else {
        if (d.alternativeNames && d.alternativeNames.length > 0) {
          setAltNamesText(d.alternativeNames.join('\n'));
        }
        if (d.achievements && d.achievements.length > 0) {
          setAchievementsText(d.achievements.join('\n'));
        }
        if (d.awards && d.awards.length > 0) {
          setAwardsText(d.awards.join('\n'));
        }
      }
      setImportStatus(result.summaryNote);
      onRecordImportLog(
        `Google Web Search imported draft for "${d.fullName || query}" (${d.references?.length ?? 0} references).`
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Google Web Search import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handlePortraitUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setPhotoError(null);
    setPhotoNotice(null);
    setFormError(null);
    try {
      const targetId = initialProfile?.id || slugifyPersonId(form.fullName || 'draft');
      const result = await uploadPersonImage(targetId, file, 'portrait');
      updateField('profilePhoto', result.url);
      setPreviewBroken(false);
      const kb = Math.max(1, Math.round(result.sizeBytes / 1024));
      setPhotoNotice(
        result.mode === 'storage'
          ? `Uploaded to Firebase Storage (${kb} KB).`
          : `Photo ready (${kb} KB optimized WebP) — click Save Profile to store it.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Upload failed. Please try another JPG, PNG, or WEBP image or paste an image URL.';
      setPhotoError(message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleGalleryUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingGallery(true);
    setGalleryError(null);
    setGalleryNotice(null);
    setFormError(null);
    try {
      const targetId = initialProfile?.id || slugifyPersonId(form.fullName || 'draft');
      const result = await uploadPersonImage(targetId, file, 'gallery');

      if (result.mode === 'embedded') {
        const existingEmbeddedBytes = (form.gallery ?? []).reduce(
          (sum, item) => sum + (item.url.startsWith('data:image/') ? item.url.length : 0),
          form.profilePhoto?.startsWith('data:image/') ? form.profilePhoto.length : 0
        );
        if (existingEmbeddedBytes + result.url.length > 680000) {
          setGalleryError(
            'Profile image storage budget is full for direct embeds. Remove an embedded gallery image, paste an external image URL, or enable Firebase Storage.'
          );
          return;
        }
      }

      updateField('gallery', [
        ...(form.gallery ?? []),
        { url: result.url, caption: '', attribution: '', license: '' },
      ]);
      const kb = Math.max(1, Math.round(result.sizeBytes / 1024));
      setGalleryNotice(
        result.mode === 'storage'
          ? `Added gallery photo via Firebase Storage (${kb} KB).`
          : `Added gallery photo (${kb} KB optimized WebP) — click Save Profile to save.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gallery upload failed. You can add a direct image URL instead.';
      setGalleryError(message);
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleAddGalleryUrl = () => {
    const cleaned = sanitizeUrl(newGalleryUrl);
    if (!cleaned) {
      setGalleryError('Enter a valid http:// or https:// image URL (or /src/assets/... path).');
      return;
    }
    setGalleryError(null);
    updateField('gallery', [
      ...(form.gallery ?? []),
      { url: cleaned, caption: '', attribution: '', license: '' },
    ]);
    setNewGalleryUrl('');
  };

  const submitWithPublished = async (forcePublished?: boolean) => {
    setFormError(null);
    const base = buildCurrentPayload();
    const payload =
      typeof forcePublished === 'boolean' ? { ...base, isPublished: forcePublished } : base;
    if (!payload.fullName.trim()) {
      setFormError('Full Name is required.');
      return;
    }
    if (typeof forcePublished === 'boolean') {
      updateField('isPublished', forcePublished);
    }
    try {
      await onSave(payload, initialProfile?.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submitWithPublished();
  };

  const handlePreviewClick = () => {
    const payload = buildCurrentPayload();
    onPreview({
      ...payload,
      id: initialProfile?.id || slugifyPersonId(payload.fullName || 'preview'),
      views: initialProfile?.views ?? 0,
    });
  };

  const updateGalleryItem = (index: number, patch: Partial<GalleryItem>) => {
    const next = [...(form.gallery ?? [])];
    next[index] = { ...next[index], ...patch };
    updateField('gallery', next);
  };

  const updateQuoteItem = (index: number, patch: Partial<QuoteItem>) => {
    const next = [...(form.famousQuotes ?? [])];
    next[index] = { ...next[index], ...patch };
    updateField('famousQuotes', next);
  };

  const updateTimelineItem = (index: number, patch: Partial<TimelineItem>) => {
    const next = [...(form.timeline ?? [])];
    next[index] = { ...next[index], ...patch };
    updateField('timeline', next);
  };

  const updateReferenceItem = (index: number, patch: Partial<ReferenceItem>) => {
    const next = [...(form.references ?? [])];
    next[index] = { ...next[index], ...patch };
    updateField('references', next);
  };

  const updateLinkItem = (index: number, patch: Partial<ProfileLink>) => {
    const next = [...(form.links ?? [])];
    next[index] = { ...next[index], ...patch };
    updateField('links', next);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Back to profile manager"
            className="w-9 h-9 rounded-xl border border-[#94A3B8]/20 flex items-center justify-center text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#F8FAFC]">
              {initialProfile ? `Edit ${initialProfile.fullName}` : 'Add New Profile'}
            </h1>
            <p className="text-xs text-[#94A3B8]">
              Empty fields are hidden automatically inside the public popup.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePreviewClick}
            className="fv-glass inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium text-[#E2E8F0] hover:border-[#00E5FF]/50 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitWithPublished(false)}
            className="fv-glass inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium text-[#CBD5E1] border border-[#94A3B8]/25 hover:border-[#00E5FF]/45 hover:text-[#F8FAFC] cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {form.isPublished ? 'Save as Draft' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitWithPublished(true)}
            className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            {saving ? 'Saving…' : form.isPublished ? 'Save & Keep Public' : 'Save & Publish'}
          </button>
        </div>
      </div>

      {formError && (
        <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {formError}
        </div>
      )}

      {/* Google Web Search Full-Profile Draft Importer */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-3">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Import Draft via Google Web Search
          </h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Searches across mainstream web sources—official sites, news, interviews, Britannica, IMDb, sports &amp; business profiles, and encyclopedias—not just Wikipedia. Want multiple names at once? Use <strong className="text-[#CBD5E1]">Batch Search</strong> inside Profiles. Imported drafts stay unpublished until you click Save &amp; Publish.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={importQuery}
            onChange={(e) => setImportQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (!importing && importQuery.trim()) {
                  void handleImport();
                }
              }
            }}
            placeholder="Search any person name (e.g. Lionel Messi, Ratan Tata, Shakib Al Hasan, Frida Kahlo)"
            className="fv-input flex-1 rounded-xl px-4 py-2.5 text-sm"
          />
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={importing || !importQuery.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#7DD3FC] hover:bg-[#00E5FF]/20 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {importing ? 'Searching Web…' : 'Search & Import'}
          </button>
        </div>

        {importStatus && (
          <p className="text-xs text-[#7DD3FC]">{importStatus}</p>
        )}
        {importError && (
          <p className="text-xs text-rose-300" role="alert">
            {importError}
          </p>
        )}
      </section>

      {/* Core Identity */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-5">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Identity & Publishing</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Full Name *</span>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Nickname / Epithet</span>
            <input
              type="text"
              value={form.nickname ?? ''}
              onChange={(e) => updateField('nickname', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Profession *</span>
            <input
              type="text"
              value={form.profession}
              onChange={(e) => updateField('profession', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Country *</span>
            <input
              type="text"
              value={form.country}
              onChange={(e) => updateField('country', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Nationality</span>
            <input
              type="text"
              value={form.nationality ?? ''}
              onChange={(e) => updateField('nationality', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Birthplace</span>
            <input
              type="text"
              value={form.birthplace ?? ''}
              onChange={(e) => updateField('birthplace', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Birth Date</span>
            <input
              type="text"
              value={form.birthDate ?? ''}
              onChange={(e) => updateField('birthDate', e.target.value)}
              placeholder="e.g. November 7, 1867"
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Death Date (leave empty if living)</span>
            <input
              type="text"
              value={form.deathDate ?? ''}
              onChange={(e) => updateField('deathDate', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs text-[#94A3B8]">Alternative Names (one per line)</span>
          <textarea
            rows={2}
            value={altNamesText}
            onChange={(e) => setAltNamesText(e.target.value)}
            className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </label>

        <div className="flex flex-wrap gap-6 pt-2 border-t border-[#94A3B8]/12">
          <label className="inline-flex items-center gap-2.5 cursor-pointer text-sm text-[#E2E8F0]">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => updateField('isPublished', e.target.checked)}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            Publish publicly on homepage
          </label>
          <label className="inline-flex items-center gap-2.5 cursor-pointer text-sm text-[#E2E8F0]">
            <input
              type="checkbox"
              checked={form.isFeatured}
              onChange={(e) => updateField('isFeatured', e.target.checked)}
              className="w-4 h-4 accent-[#A855F7]"
            />
            Mark as featured
          </label>
        </div>
      </section>

      {/* Clickable External Profile Links */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-mono text-base font-semibold text-[#F8FAFC]">
              Profile Links
            </h2>
            <p className="font-mono text-[11px] text-[#94A3B8]">
              External links shown as clickable buttons inside the profile popup (e.g. Official Website, X, YouTube, Wikipedia).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              updateField('links', [...(form.links ?? []), { label: '', url: '' }])
            }
            className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Link
          </button>
        </div>

        {(form.links ?? []).length === 0 ? (
          <p className="font-mono text-xs text-[#94A3B8]/80">
            No links added yet. Click &ldquo;Add Link&rdquo; to attach a website or social URL.
          </p>
        ) : (
          (form.links ?? []).map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-3 border-t border-[#94A3B8]/10"
            >
              <input
                type="text"
                value={item.label}
                onChange={(e) => updateLinkItem(idx, { label: e.target.value })}
                placeholder="Label (e.g. Official Website)"
                className="fv-input sm:col-span-4 rounded-md px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={item.url}
                onChange={(e) => updateLinkItem(idx, { url: e.target.value })}
                placeholder="https://example.com"
                className="fv-input sm:col-span-7 rounded-md px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  updateField(
                    'links',
                    (form.links ?? []).filter((_, i) => i !== idx)
                  )
                }
                aria-label="Remove link"
                className="sm:col-span-1 h-9 rounded-md border border-[#94A3B8]/18 text-rose-300/80 hover:border-rose-400/50 flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </section>

      {/* Portrait Upload & URL */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Profile Photo</h2>
        <div className="flex flex-col sm:flex-row gap-5 items-start">
          <div className="w-28 aspect-[3/4] rounded-xl overflow-hidden border border-[#94A3B8]/18 bg-[#070B18] shrink-0">
            {form.profilePhoto && !previewBroken && sanitizeUrl(form.profilePhoto) ? (
              <img
                src={sanitizeUrl(form.profilePhoto)}
                alt="Profile preview"
                referrerPolicy="no-referrer"
                onLoad={() => setPreviewBroken(false)}
                onError={() => setPreviewBroken(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#94A3B8] p-2 text-center">
                {form.profilePhoto && previewBroken ? 'Image failed to load' : 'No photo'}
              </div>
            )}
          </div>
          <div className="flex-1 w-full space-y-3">
            <div className="space-y-1.5">
              <span className="text-xs text-[#94A3B8]">Photo URL or uploaded image</span>
              {form.profilePhoto?.startsWith('data:image/') ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#070B18]/70 px-3.5 py-2.5 text-xs font-mono text-[#7DD3FC]">
                  <span>
                    Direct uploaded photo (~{Math.max(1, Math.round((form.profilePhoto.length * 3) / 4 / 1024))} KB WebP)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      updateField('profilePhoto', '');
                      setPhotoNotice(null);
                      setPreviewBroken(false);
                    }}
                    className="text-rose-300 hover:text-rose-200 underline underline-offset-2 cursor-pointer"
                  >
                    Remove / Use URL
                  </button>
                </div>
              ) : (
                <input
                  type="text"
                  value={form.profilePhoto ?? ''}
                  onChange={(e) => {
                    setPhotoError(null);
                    setPhotoNotice(null);
                    updateField('profilePhoto', e.target.value);
                  }}
                  placeholder="https://... or /src/assets/images/..."
                  className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
              )}
            </div>
            {form.profilePhoto && form.profilePhoto.trim().length > 0 && !sanitizeUrl(form.profilePhoto) && (
              <p className="text-xs text-amber-300" role="alert">
                Use a valid http://, https://, or /src/assets/... image URL.
              </p>
            )}
            {form.profilePhoto && previewBroken && (
              <p className="text-xs text-amber-300" role="alert">
                Could not load preview from this URL. Verify the link points directly to an image file.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium border border-[#00E5FF]/40 bg-[#00E5FF]/10 hover:bg-[#00E5FF]/20 hover:border-[#00E5FF] text-[#E2E8F0] cursor-pointer transition-colors">
                {uploadingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00E5FF]" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#7DD3FC]" />
                )}
                {uploadingPhoto ? 'Optimizing & Uploading…' : 'Upload Photo from Device'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => void handlePortraitUpload(e)}
                  className="hidden"
                  disabled={uploadingPhoto}
                />
              </label>
            </div>
            <p className="text-[11px] text-[#94A3B8]">
              Supports JPG, JPEG, PNG, and WEBP (automatically compressed). Direct URLs also work above.
            </p>
            {photoNotice && (
              <div className="rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-2 text-xs text-[#7DD3FC]">
                {photoNotice}
              </div>
            )}
            {photoError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-400/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
              >
                {photoError}
              </div>
            )}
            {bucketHealth && !bucketHealth.ok && !photoError && !photoNotice && (
              <div className="flex items-start gap-2 rounded-lg border border-[#00E5FF]/20 bg-[#070B18]/50 px-3.5 py-2.5 text-[11px] text-[#94A3B8] leading-relaxed">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#7DD3FC]" />
                <div className="space-y-1">
                  <p>{bucketHealth.message}</p>
                  {firebaseConfig.projectId && (
                    <a
                      href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/storage`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#7DD3FC] hover:text-[#00E5FF] underline underline-offset-2"
                    >
                      Optional: Enable Firebase Storage for larger files
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Biographical Narrative */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Biographical Sections</h2>
        <label className="block space-y-1.5">
          <span className="text-xs text-[#94A3B8]">Short Bio (summary lead)</span>
          <textarea
            rows={2}
            value={form.shortBio ?? ''}
            onChange={(e) => updateField('shortBio', e.target.value)}
            className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs text-[#94A3B8]">Biography</span>
          <textarea
            rows={5}
            value={form.biography ?? ''}
            onChange={(e) => updateField('biography', e.target.value)}
            className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
          />
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Early Life</span>
            <textarea
              rows={3}
              value={form.earlyLife ?? ''}
              onChange={(e) => updateField('earlyLife', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Education</span>
            <textarea
              rows={3}
              value={form.education ?? ''}
              onChange={(e) => updateField('education', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Career</span>
            <textarea
              rows={3}
              value={form.career ?? ''}
              onChange={(e) => updateField('career', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Family (publicly documented)</span>
            <textarea
              rows={3}
              value={form.family ?? ''}
              onChange={(e) => updateField('family', e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Achievements (one per line)</span>
            <textarea
              rows={4}
              value={achievementsText}
              onChange={(e) => setAchievementsText(e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-[#94A3B8]">Awards & Honors (one per line)</span>
            <textarea
              rows={4}
              value={awardsText}
              onChange={(e) => setAwardsText(e.target.value)}
              className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>
      </section>

      {/* Quotes */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Famous Quotes</h2>
          <button
            type="button"
            onClick={() =>
              updateField('famousQuotes', [...(form.famousQuotes ?? []), { text: '', context: '' }])
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Quote
          </button>
        </div>
        {(form.famousQuotes ?? []).map((q, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-3 border-t border-[#94A3B8]/10">
            <input
              type="text"
              value={q.text}
              onChange={(e) => updateQuoteItem(idx, { text: e.target.value })}
              placeholder="Quote text"
              className="fv-input sm:col-span-7 rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={q.context ?? ''}
              onChange={(e) => updateQuoteItem(idx, { context: e.target.value })}
              placeholder="Context / source"
              className="fv-input sm:col-span-4 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() =>
                updateField(
                  'famousQuotes',
                  (form.famousQuotes ?? []).filter((_, i) => i !== idx)
                )
              }
              aria-label="Remove quote"
              className="sm:col-span-1 h-9 rounded-xl border border-[#94A3B8]/18 text-rose-300/80 hover:border-rose-400/50 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </section>

      {/* Timeline */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Timeline</h2>
          <button
            type="button"
            onClick={() =>
              updateField('timeline', [
                ...(form.timeline ?? []),
                { year: '', title: '', description: '' },
              ])
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Milestone
          </button>
        </div>
        {(form.timeline ?? []).map((item, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-3 border-t border-[#94A3B8]/10">
            <input
              type="text"
              value={item.year}
              onChange={(e) => updateTimelineItem(idx, { year: e.target.value })}
              placeholder="Year"
              className="fv-input sm:col-span-2 rounded-xl px-3 py-2 text-sm font-mono"
            />
            <input
              type="text"
              value={item.title}
              onChange={(e) => updateTimelineItem(idx, { title: e.target.value })}
              placeholder="Milestone title"
              className="fv-input sm:col-span-4 rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={item.description ?? ''}
              onChange={(e) => updateTimelineItem(idx, { description: e.target.value })}
              placeholder="Short description"
              className="fv-input sm:col-span-5 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() =>
                updateField(
                  'timeline',
                  (form.timeline ?? []).filter((_, i) => i !== idx)
                )
              }
              aria-label="Remove milestone"
              className="sm:col-span-1 h-9 rounded-xl border border-[#94A3B8]/18 text-rose-300/80 hover:border-rose-400/50 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </section>

      {/* Gallery */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">Photo Gallery</h2>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] cursor-pointer">
              {uploadingGallery ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {uploadingGallery ? 'Uploading…' : 'Upload Photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => void handleGalleryUpload(e)}
                className="hidden"
                disabled={uploadingGallery}
              />
            </label>
            <button
              type="button"
              onClick={() =>
                updateField('gallery', [
                  ...(form.gallery ?? []),
                  { url: '', caption: '', attribution: '', license: '' },
                ])
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newGalleryUrl}
            onChange={(e) => {
              setNewGalleryUrl(e.target.value);
              if (galleryError) setGalleryError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddGalleryUrl();
              }
            }}
            placeholder="Paste direct image URL (https://...) as an alternative to upload"
            className="fv-input flex-1 rounded-xl px-3.5 py-2 text-xs"
          />
          <button
            type="button"
            onClick={handleAddGalleryUrl}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#7DD3FC] hover:bg-[#00E5FF]/20 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Image URL
          </button>
        </div>
        <p className="text-[11px] text-[#94A3B8]">
          Uploads support JPG, JPEG, PNG, and WEBP (max 5 MB). Pasting a direct image URL works without Firebase Storage.
        </p>

        {galleryNotice && (
          <div className="rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-2 text-xs text-[#7DD3FC]">
            {galleryNotice}
          </div>
        )}

        {galleryError && (
          <div
            role="alert"
            className="rounded-lg border border-rose-400/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
          >
            {galleryError}
          </div>
        )}

        {(form.gallery ?? []).map((item, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-3 border-t border-[#94A3B8]/10">
            {item.url.startsWith('data:image/') ? (
              <div className="sm:col-span-4 flex items-center gap-2 rounded-xl border border-[#00E5FF]/30 bg-[#070B18]/70 px-2.5 py-1.5 text-[11px] font-mono text-[#7DD3FC]">
                <img
                  src={sanitizeUrl(item.url)}
                  alt={item.caption || 'Gallery preview'}
                  className="w-7 h-7 rounded object-cover shrink-0"
                />
                <span className="truncate">
                  Embedded (~{Math.max(1, Math.round((item.url.length * 3) / 4 / 1024))} KB)
                </span>
              </div>
            ) : (
              <input
                type="text"
                value={item.url}
                onChange={(e) => updateGalleryItem(idx, { url: e.target.value })}
                placeholder="Image URL"
                className="fv-input sm:col-span-4 rounded-xl px-3 py-2 text-xs"
              />
            )}
            <input
              type="text"
              value={item.caption ?? ''}
              onChange={(e) => updateGalleryItem(idx, { caption: e.target.value })}
              placeholder="Caption"
              className="fv-input sm:col-span-3 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={item.attribution ?? ''}
              onChange={(e) => updateGalleryItem(idx, { attribution: e.target.value })}
              placeholder="Attribution"
              className="fv-input sm:col-span-2 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={item.license ?? ''}
              onChange={(e) => updateGalleryItem(idx, { license: e.target.value })}
              placeholder="License"
              className="fv-input sm:col-span-2 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                updateField(
                  'gallery',
                  (form.gallery ?? []).filter((_, i) => i !== idx)
                )
              }
              aria-label="Remove gallery photo"
              className="sm:col-span-1 h-9 rounded-xl border border-[#94A3B8]/18 text-rose-300/80 hover:border-rose-400/50 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </section>

      {/* Sources & References */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
            Sources & References
          </h2>
          <button
            type="button"
            onClick={() =>
              updateField('references', [
                ...(form.references ?? []),
                { title: '', url: '', source: '', license: '' },
              ])
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Reference
          </button>
        </div>

        {(form.references ?? []).map((item, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-3 border-t border-[#94A3B8]/10">
            <input
              type="text"
              value={item.title}
              onChange={(e) => updateReferenceItem(idx, { title: e.target.value })}
              placeholder="Title"
              className="fv-input sm:col-span-3 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={item.url}
              onChange={(e) => updateReferenceItem(idx, { url: e.target.value })}
              placeholder="https://..."
              className="fv-input sm:col-span-4 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={item.source ?? ''}
              onChange={(e) => updateReferenceItem(idx, { source: e.target.value })}
              placeholder="Source"
              className="fv-input sm:col-span-2 rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={item.license ?? ''}
              onChange={(e) => updateReferenceItem(idx, { license: e.target.value })}
              placeholder="License"
              className="fv-input sm:col-span-2 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                updateField(
                  'references',
                  (form.references ?? []).filter((_, i) => i !== idx)
                )
              }
              aria-label="Remove reference"
              className="sm:col-span-1 h-9 rounded-xl border border-[#94A3B8]/18 text-rose-300/80 hover:border-rose-400/50 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </section>

      {/* Bottom Save Bar */}
      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl text-sm text-[#CBD5E1] border border-[#94A3B8]/20 hover:bg-[#14233C]/60 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void submitWithPublished(false)}
          className="fv-glass inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium text-[#CBD5E1] border border-[#94A3B8]/25 hover:border-[#00E5FF]/45 hover:text-[#F8FAFC] cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {form.isPublished ? 'Save as Draft' : 'Save Draft'}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void submitWithPublished(true)}
          className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
          {saving ? 'Saving…' : form.isPublished ? 'Save & Keep Public' : 'Save & Publish'}
        </button>
      </div>
    </form>
  );
}
