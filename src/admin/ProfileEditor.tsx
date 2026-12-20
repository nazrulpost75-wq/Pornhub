import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { uploadPersonImage } from '../firebase/storage';
import { importFromOpenArchives } from '../services/openArchiveImport';
import type {
  GalleryItem,
  PersonFormInput,
  PersonProfile,
  ProfileLink,
  QuoteItem,
  ReferenceItem,
  TimelineItem,
} from '../types/profile';
import { slugifyPersonId } from '../utils/validation';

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

  // Upload state
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
    setImporting(true);
    setImportError(null);
    setImportStatus(null);
    try {
      const result = await importFromOpenArchives(importQuery);
      const d = result.draft;
      setForm((prev) => ({
        ...prev,
        fullName: d.fullName || prev.fullName,
        profilePhoto: d.profilePhoto || prev.profilePhoto,
        birthDate: d.birthDate || prev.birthDate,
        deathDate: d.deathDate || prev.deathDate,
        birthplace: d.birthplace || prev.birthplace,
        nationality: d.nationality || prev.nationality,
        country: d.country || prev.country,
        profession: d.profession || prev.profession,
        shortBio: d.shortBio || prev.shortBio,
        biography: d.biography || prev.biography,
        gallery: d.gallery && d.gallery.length > 0 ? [...(prev.gallery ?? []), ...d.gallery].slice(0, 16) : prev.gallery,
        references:
          d.references && d.references.length > 0
            ? [...(prev.references ?? []), ...d.references].slice(0, 25)
            : prev.references,
        links:
          d.links && d.links.length > 0
            ? [...(prev.links ?? []), ...d.links].slice(0, 20)
            : prev.links,
        isPublished: false, // Never auto-publish imported data
      }));
      if (d.alternativeNames && d.alternativeNames.length > 0) {
        setAltNamesText(d.alternativeNames.join('\n'));
      }
      setImportStatus(result.summaryNote);
      onRecordImportLog(`Imported draft metadata for "${d.fullName || importQuery}".`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handlePortraitUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setFormError(null);
    try {
      const targetId = initialProfile?.id || slugifyPersonId(form.fullName || 'draft');
      const url = await uploadPersonImage(targetId, file, 'portrait');
      updateField('profilePhoto', url);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? `${err.message} (You can also paste a verified image URL directly.)`
          : 'Upload failed. Ensure Firebase Storage is enabled in your console.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleGalleryUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingGallery(true);
    setFormError(null);
    try {
      const targetId = initialProfile?.id || slugifyPersonId(form.fullName || 'draft');
      const url = await uploadPersonImage(targetId, file, 'gallery');
      updateField('gallery', [
        ...(form.gallery ?? []),
        { url, caption: '', attribution: '', license: '' },
      ]);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? `${err.message} (You can also add a gallery URL directly.)`
          : 'Gallery upload failed.'
      );
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const payload = buildCurrentPayload();
    if (!payload.fullName.trim()) {
      setFormError('Full Name is required.');
      return;
    }
    try {
      await onSave(payload, initialProfile?.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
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

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handlePreviewClick}
            className="fv-glass inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium text-[#E2E8F0] hover:border-[#00E5FF]/50 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            Preview
          </button>
          <button
            type="submit"
            disabled={saving}
            className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving…' : 'Save Profile'}
          </button>
        </div>
      </div>

      {formError && (
        <div role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {formError}
        </div>
      )}

      {/* Optional Open Archive Draft Importer (Wikipedia + Wikidata + Wikimedia Commons) */}
      <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-3">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Import Draft from Wikipedia, Wikidata & Commons
          </h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            Pulls publicly available biographical details, references, and licensed images for your review. Imported drafts remain unpublished until you approve and publish them.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={importQuery}
            onChange={(e) => setImportQuery(e.target.value)}
            placeholder="Exact Wikipedia title (e.g. Katherine Johnson, Alan Turing, Frida Kahlo)"
            className="fv-input flex-1 rounded-xl px-4 py-2.5 text-sm"
          />
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={importing || !importQuery.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#7DD3FC] hover:bg-[#00E5FF]/20 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {importing ? 'Fetching…' : 'Fetch Draft'}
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
            {form.profilePhoto ? (
              <img
                src={form.profilePhoto}
                alt="Profile preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs text-[#94A3B8] p-2 text-center">
                No photo
              </div>
            )}
          </div>
          <div className="flex-1 w-full space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs text-[#94A3B8]">Photo URL or uploaded Storage link</span>
              <input
                type="text"
                value={form.profilePhoto ?? ''}
                onChange={(e) => updateField('profilePhoto', e.target.value)}
                placeholder="https://... or /src/assets/images/..."
                className="fv-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </label>
            <label className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium border border-[#94A3B8]/25 bg-[#070B18]/60 hover:border-[#00E5FF]/50 text-[#E2E8F0] cursor-pointer transition-colors">
              {uploadingPhoto ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00E5FF]" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#7DD3FC]" />
              )}
              {uploadingPhoto ? 'Compressing & Uploading…' : 'Upload Portrait to Storage'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(e) => void handlePortraitUpload(e)}
                className="hidden"
                disabled={uploadingPhoto}
              />
            </label>
            <p className="text-[11px] text-[#94A3B8]">
              Images are automatically compressed to WebP before upload (max 5 MB).
            </p>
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
              Upload Photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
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
              <Plus className="w-3.5 h-3.5" /> Add URL
            </button>
          </div>
        </div>

        {(form.gallery ?? []).map((item, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-3 border-t border-[#94A3B8]/10">
            <input
              type="text"
              value={item.url}
              onChange={(e) => updateGalleryItem(idx, { url: e.target.value })}
              placeholder="Image URL"
              className="fv-input sm:col-span-4 rounded-xl px-3 py-2 text-xs"
            />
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
          type="submit"
          disabled={saving}
          className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? 'Saving…' : 'Save Profile'}
        </button>
      </div>
    </form>
  );
}
