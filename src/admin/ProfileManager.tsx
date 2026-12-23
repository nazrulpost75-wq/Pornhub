import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Globe,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from '../firebase/config';
import {
  batchImportFromGoogleWebSearch,
  parseMultipleSearchNames,
} from '../services/openArchiveImport';
import type { PersonFormInput, PersonProfile } from '../types/profile';
import { formatCompactNumber, matchesProfileSearch, slugifyPersonId } from '../utils/validation';

interface ProfileManagerProps {
  people: PersonProfile[];
  busyId: string | null;
  onCreateNew: () => void;
  onEdit: (person: PersonProfile) => void;
  onPreview: (person: PersonProfile) => void;
  onTogglePublished: (person: PersonProfile) => void;
  onToggleFeatured: (person: PersonProfile) => void;
  onDelete: (person: PersonProfile) => void;
  onSaveBatchDraft: (draft: PersonFormInput, preferredId: string) => Promise<void>;
  onBatchComplete: (savedCount: number, summary: string) => Promise<void>;
  defaultOpenBatch?: boolean;
}

interface BatchItemRow {
  query: string;
  status: 'queued' | 'searching' | 'saved' | 'skipped' | 'error';
  detail?: string;
}

type StatusTab = 'all' | 'published' | 'drafts' | 'featured';

export function ProfileManager({
  people,
  busyId,
  onCreateNew,
  onEdit,
  onPreview,
  onTogglePublished,
  onToggleFeatured,
  onDelete,
  onSaveBatchDraft,
  onBatchComplete,
  defaultOpenBatch = false,
}: ProfileManagerProps) {
  const [tab, setTab] = useState<StatusTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState<PersonProfile | null>(null);
  const [batchOpen, setBatchOpen] = useState(defaultOpenBatch);

  useEffect(() => {
    if (defaultOpenBatch) {
      setBatchOpen(true);
    }
  }, [defaultOpenBatch]);
  const [batchInput, setBatchInput] = useState('');
  const [skipExisting, setSkipExisting] = useState(true);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchRows, setBatchRows] = useState<BatchItemRow[]>([]);
  const [batchError, setBatchError] = useState<string | null>(null);

  const parsedBatchNames = parseMultipleSearchNames(batchInput, 10);

  const handleRunBatchImport = async () => {
    setBatchError(null);
    const names = parseMultipleSearchNames(batchInput, 10);
    if (names.length === 0) {
      setBatchError('Enter at least 1 person name (separate multiple names by new line or comma).');
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setBatchError('Admin session expired. Please sign in again.');
      return;
    }

    let idToken: string;
    try {
      idToken = await currentUser.getIdToken();
    } catch {
      setBatchError('Could not refresh your sign-in token. Please try again.');
      return;
    }

    const existingNames = new Set(people.map((p) => p.fullName.trim().toLowerCase()));
    const existingIds = new Set(people.map((p) => p.id.toLowerCase()));

    const initialRows: BatchItemRow[] = names.map((query) => {
      const slug = slugifyPersonId(query).toLowerCase();
      if (skipExisting && (existingNames.has(query.toLowerCase()) || existingIds.has(slug))) {
        return { query, status: 'skipped', detail: 'Already exists in directory' };
      }
      return { query, status: 'queued' };
    });

    setBatchRows(initialRows);

    const targets = initialRows
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => row.status === 'queued');

    if (targets.length === 0) {
      return;
    }

    setBatchRunning(true);
    let savedCount = 0;
    const pendingSaves: Array<Promise<void>> = [];

    try {
      await batchImportFromGoogleWebSearch(
        targets.map((t) => t.row.query),
        idToken,
        (event) => {
          const originalIdx = targets[event.index].idx;
          if (event.status === 'searching') {
            setBatchRows((prev) =>
              prev.map((r, i) => (i === originalIdx ? { ...r, status: 'searching' } : r))
            );
            return;
          }
          if (event.status === 'error') {
            setBatchRows((prev) =>
              prev.map((r, i) =>
                i === originalIdx
                  ? { ...r, status: 'error', detail: event.error || 'Search failed.' }
                  : r
              )
            );
            return;
          }
          if (event.status === 'done' && event.result) {
            const d = event.result.draft;
            const fullName = (d.fullName || event.query).trim();
            const preferredId = slugifyPersonId(fullName);

            if (
              skipExisting &&
              (existingNames.has(fullName.toLowerCase()) || existingIds.has(preferredId.toLowerCase()))
            ) {
              setBatchRows((prev) =>
                prev.map((r, i) =>
                  i === originalIdx
                    ? { ...r, status: 'skipped', detail: `"${fullName}" already exists` }
                    : r
                )
              );
              return;
            }

            const payload: PersonFormInput = {
              fullName,
              alternativeNames: d.alternativeNames ?? [],
              nickname: d.nickname ?? '',
              profilePhoto: d.profilePhoto ?? '',
              gallery: d.gallery ?? [],
              birthDate: d.birthDate ?? '',
              deathDate: d.deathDate ?? '',
              birthplace: d.birthplace ?? '',
              nationality: d.nationality ?? '',
              country: d.country ?? '',
              profession: d.profession ?? '',
              shortBio: d.shortBio ?? '',
              biography: d.biography ?? '',
              earlyLife: d.earlyLife ?? '',
              education: d.education ?? '',
              career: d.career ?? '',
              achievements: d.achievements ?? [],
              awards: d.awards ?? [],
              family: d.family ?? '',
              famousQuotes: d.famousQuotes ?? [],
              timeline: d.timeline ?? [],
              references: d.references ?? [],
              links: d.links ?? [],
              isFeatured: false,
              isPublished: false,
            };

            existingNames.add(fullName.toLowerCase());
            existingIds.add(preferredId.toLowerCase());

            const savePromise = onSaveBatchDraft(payload, preferredId)
              .then(() => {
                savedCount += 1;
                const refCount = d.references?.length ?? 0;
                setBatchRows((prev) =>
                  prev.map((r, i) =>
                    i === originalIdx
                      ? {
                          ...r,
                          status: 'saved',
                          detail: `Saved draft: ${fullName} (${refCount} ref${refCount === 1 ? '' : 's'})`,
                        }
                      : r
                  )
                );
              })
              .catch((err) => {
                setBatchRows((prev) =>
                  prev.map((r, i) =>
                    i === originalIdx
                      ? {
                          ...r,
                          status: 'error',
                          detail: err instanceof Error ? err.message : 'Failed to save draft.',
                        }
                      : r
                  )
                );
              });
            pendingSaves.push(savePromise);
          }
        },
        3
      );

      await Promise.allSettled(pendingSaves);
      await onBatchComplete(
        savedCount,
        `Batch Google Web Search imported ${savedCount} draft${savedCount === 1 ? '' : 's'} from ${targets.length} quer${targets.length === 1 ? 'y' : 'ies'}.`
      );
    } finally {
      setBatchRunning(false);
    }
  };

  const filtered = people.filter((person) => {
    if (tab === 'published' && !person.isPublished) return false;
    if (tab === 'drafts' && person.isPublished) return false;
    if (tab === 'featured' && !person.isFeatured) return false;
    if (searchQuery.trim() && !matchesProfileSearch(person, searchQuery)) return false;
    return true;
  });

  const tabs: Array<{ id: StatusTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: people.length },
    { id: 'published', label: 'Published', count: people.filter((p) => p.isPublished).length },
    { id: 'drafts', label: 'Drafts', count: people.filter((p) => !p.isPublished).length },
    { id: 'featured', label: 'Featured', count: people.filter((p) => p.isFeatured).length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
            Profile Manager
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Create, batch-import, edit, preview, publish, feature, or remove biographical profiles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setBatchOpen((prev) => !prev);
              setBatchError(null);
            }}
            className={`fv-glass inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium border transition-colors cursor-pointer ${
              batchOpen
                ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#7DD3FC]'
                : 'border-[#00E5FF]/30 text-[#CBD5E1] hover:border-[#00E5FF]/55 hover:text-[#F8FAFC]'
            }`}
          >
            <Layers className="w-4 h-4" />
            Batch Search
          </button>

          <button
            type="button"
            onClick={onCreateNew}
            className="fv-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Profile
          </button>
        </div>
      </div>

      {/* Collapsible Multiple-Name Batch Google Web Search Importer */}
      {batchOpen && (
        <section className="fv-glass rounded-lg p-5 sm:p-6 space-y-4 border border-[#00E5FF]/30">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                Batch Google Web Search Import (Up to 10 names)
              </h2>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Paste multiple names separated by new lines or commas. Runs 3 searches in parallel across mainstream web sources and saves each profile as an unpublished draft for your review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBatchOpen(false)}
              aria-label="Close batch search"
              className="w-8 h-8 rounded-lg border border-[#94A3B8]/20 text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <textarea
            rows={4}
            value={batchInput}
            onChange={(e) => setBatchInput(e.target.value)}
            disabled={batchRunning}
            placeholder={'Lionel Messi\nRatan Tata\nShakib Al Hasan\nFrida Kahlo'}
            className="fv-input w-full rounded-xl px-4 py-3 text-sm font-mono"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={skipExisting}
                disabled={batchRunning}
                onChange={(e) => setSkipExisting(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#00E5FF]"
              />
              Skip names already in directory ({parsedBatchNames.length} queued, max 10)
            </label>

            <div className="flex items-center gap-2">
              {batchRows.length > 0 && !batchRunning && (
                <button
                  type="button"
                  onClick={() => {
                    setBatchRows([]);
                    setBatchInput('');
                    setBatchError(null);
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs text-[#CBD5E1] border border-[#94A3B8]/20 hover:bg-[#14233C]/60 cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                disabled={batchRunning || parsedBatchNames.length === 0}
                onClick={() => void handleRunBatchImport()}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs sm:text-sm font-semibold border border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#7DD3FC] hover:bg-[#00E5FF]/25 transition-colors cursor-pointer disabled:opacity-50"
              >
                {batchRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {batchRunning
                  ? 'Searching in parallel…'
                  : `Search & Save ${parsedBatchNames.length || ''} Draft${parsedBatchNames.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>

          {batchError && (
            <p className="text-xs text-rose-300" role="alert">
              {batchError}
            </p>
          )}

          {batchRows.length > 0 && (
            <div className="rounded-lg border border-[#94A3B8]/15 bg-[#070B18]/65 divide-y divide-[#94A3B8]/10 overflow-hidden">
              {batchRows.map((row, idx) => (
                <div
                  key={`${row.query}-${idx}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {row.status === 'searching' && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00E5FF] shrink-0" />
                    )}
                    {row.status === 'saved' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    {row.status === 'error' && (
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    )}
                    {(row.status === 'queued' || row.status === 'skipped') && (
                      <span className="w-2 h-2 rounded-full bg-[#94A3B8]/50 shrink-0 ml-0.5 mr-1" />
                    )}
                    <span className="text-[#E2E8F0] truncate">{row.query}</span>
                  </div>
                  <span
                    className={`truncate max-w-[55%] text-right ${
                      row.status === 'saved'
                        ? 'text-emerald-300'
                        : row.status === 'error'
                        ? 'text-rose-300'
                        : row.status === 'searching'
                        ? 'text-[#7DD3FC]'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {row.detail ||
                      (row.status === 'searching'
                        ? 'Searching web…'
                        : row.status === 'queued'
                        ? 'Queued'
                        : row.status === 'skipped'
                        ? 'Skipped'
                        : '')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Segmented status selector + search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0B1220] border border-[#94A3B8]/16">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#14233C] text-[#F8FAFC]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {item.label} <span className="tabular-nums text-[#94A3B8] ml-1">{item.count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            className="w-3.5 h-3.5 text-[#00E5FF]/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            role="searchbox"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by name, country, ID..."
            aria-label="Search profiles in admin manager"
            className="fv-input w-full rounded-lg pl-9 pr-8 py-2 font-mono text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Profiles Table */}
      <div className="fv-glass rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#94A3B8]">
              {searchQuery.trim()
                ? `No profiles match "${searchQuery.trim()}".`
                : 'No profiles match this view.'}
            </p>
            {searchQuery.trim() ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="fv-glass rounded-lg px-4 py-2 text-xs font-medium text-[#7DD3FC] border border-[#00E5FF]/35 hover:border-[#00E5FF] cursor-pointer"
              >
                Clear Search
              </button>
            ) : (
              <button
                type="button"
                onClick={onCreateNew}
                className="fv-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Add First Profile
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#94A3B8]/14 text-xs text-[#94A3B8]">
                  <th className="py-3 px-5 font-medium">Profile</th>
                  <th className="py-3 px-4 font-medium">Profession / Country</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Views</th>
                  <th className="py-3 px-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#94A3B8]/10 text-sm">
                {filtered.map((person) => {
                  const isBusy = busyId === person.id;
                  return (
                    <tr
                      key={person.id}
                      className={`hover:bg-[#14233C]/35 transition-colors ${
                        isBusy ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-12 rounded-lg overflow-hidden bg-[#070B18] border border-[#94A3B8]/14 shrink-0">
                            {person.profilePhoto ? (
                              <img
                                src={person.profilePhoto}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover object-top"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#F8FAFC] truncate max-w-[200px]">
                              {person.fullName}
                            </p>
                            <p className="text-xs text-[#94A3B8] font-mono truncate max-w-[180px]">
                              {person.id}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-xs text-[#CBD5E1]">
                        <p className="truncate max-w-[220px]">{person.profession || '—'}</p>
                        <p className="text-[#94A3B8] truncate max-w-[220px]">
                          {person.country || '—'}
                        </p>
                      </td>

                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onTogglePublished(person)}
                          title={person.isPublished ? 'Click to unpublish (move to draft)' : 'Click to publish publicly on homepage'}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                            person.isPublished
                              ? 'border-[#00E5FF]/40 bg-[#00E5FF]/12 text-[#7DD3FC] hover:bg-[#00E5FF]/20'
                              : 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22'
                          }`}
                        >
                          <Globe className="w-3 h-3 shrink-0" />
                          {person.isPublished ? 'Published' : 'Publish Now'}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                        {formatCompactNumber(person.views || 0)}
                      </td>

                      <td className="py-3 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onToggleFeatured(person)}
                            title={person.isFeatured ? 'Remove featured' : 'Mark featured'}
                            aria-label={person.isFeatured ? `Unfeature ${person.fullName}` : `Feature ${person.fullName}`}
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                              person.isFeatured
                                ? 'border-[#A855F7]/50 bg-[#A855F7]/15 text-[#D8B4FE]'
                                : 'border-[#94A3B8]/18 text-[#94A3B8] hover:text-[#F8FAFC]'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onPreview(person)}
                            title="Preview profile"
                            aria-label={`Preview ${person.fullName}`}
                            className="w-8 h-8 rounded-lg border border-[#94A3B8]/18 text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#00E5FF]/50 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onEdit(person)}
                            title="Edit profile"
                            aria-label={`Edit ${person.fullName}`}
                            className="w-8 h-8 rounded-lg border border-[#94A3B8]/18 text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#00E5FF]/50 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPendingDelete(person)}
                            title="Delete profile"
                            aria-label={`Delete ${person.fullName}`}
                            className="w-8 h-8 rounded-lg border border-[#94A3B8]/18 text-rose-300/80 hover:text-rose-200 hover:border-rose-400/50 flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inline Delete Confirmation Dialog */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-[#03060E]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDelete(null)}
        >
          <div
            className="fv-glass-elevated rounded-lg max-w-md w-full p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#F8FAFC]">
                Delete profile?
              </h2>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                This will permanently remove <strong className="text-[#F8FAFC]">{pendingDelete.fullName}</strong> from Firestore.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl text-sm text-[#CBD5E1] border border-[#94A3B8]/20 hover:bg-[#14233C]/60 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingDelete;
                  setPendingDelete(null);
                  onDelete(target);
                }}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                Delete Profile
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
