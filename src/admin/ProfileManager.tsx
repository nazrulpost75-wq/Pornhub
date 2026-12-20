import { useState } from 'react';
import { Eye, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import type { PersonProfile } from '../types/profile';
import { formatCompactNumber } from '../utils/validation';

interface ProfileManagerProps {
  people: PersonProfile[];
  busyId: string | null;
  onCreateNew: () => void;
  onEdit: (person: PersonProfile) => void;
  onPreview: (person: PersonProfile) => void;
  onTogglePublished: (person: PersonProfile) => void;
  onToggleFeatured: (person: PersonProfile) => void;
  onDelete: (person: PersonProfile) => void;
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
}: ProfileManagerProps) {
  const [tab, setTab] = useState<StatusTab>('all');
  const [pendingDelete, setPendingDelete] = useState<PersonProfile | null>(null);

  const filtered = people.filter((person) => {
    if (tab === 'published') return person.isPublished;
    if (tab === 'drafts') return !person.isPublished;
    if (tab === 'featured') return person.isFeatured;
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
            Create, edit, preview, publish, feature, or remove biographical profiles.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="fv-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Profile
        </button>
      </div>

      {/* Segmented status selector */}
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

      {/* Profiles Table */}
      <div className="fv-glass rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#94A3B8]">
              No profiles match this view.
            </p>
            <button
              type="button"
              onClick={onCreateNew}
              className="fv-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Add First Profile
            </button>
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
                          className={`font-medium cursor-pointer hover:underline ${
                            person.isPublished ? 'text-[#7DD3FC]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {person.isPublished ? 'Published' : 'Unpublished'}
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
