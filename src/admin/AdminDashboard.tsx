import { Database, Eye, FileEdit, Layers, Loader2, Plus, Star } from 'lucide-react';
import type { PersonProfile } from '../types/profile';
import { formatCompactNumber } from '../utils/validation';

interface AdminDashboardProps {
  people: PersonProfile[];
  seeding: boolean;
  onCreateNew: () => void;
  onOpenBatchSearch: () => void;
  onSeedArchive: () => void;
  onOpenProfiles: () => void;
  onPreview: (person: PersonProfile) => void;
}

export function AdminDashboard({
  people,
  seeding,
  onCreateNew,
  onOpenBatchSearch,
  onSeedArchive,
  onOpenProfiles,
  onPreview,
}: AdminDashboardProps) {
  const totalProfiles = people.length;
  const publishedProfiles = people.filter((p) => p.isPublished).length;
  const unpublishedProfiles = totalProfiles - publishedProfiles;
  const featuredProfiles = people.filter((p) => p.isFeatured).length;
  const totalViews = people.reduce((sum, p) => sum + (Number(p.views) || 0), 0);

  const metrics = [
    { label: 'Total Profiles', value: totalProfiles },
    { label: 'Published', value: publishedProfiles },
    { label: 'Unpublished', value: unpublishedProfiles },
    { label: 'Featured', value: featuredProfiles },
    { label: 'Total Views', value: totalViews },
  ];

  const recent = people.slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC]">
            Dashboard Overview
          </h1>
          <p className="text-sm text-[#94A3B8]">
            Monitor published biographies, drafts, and reader engagement.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSeedArchive}
            disabled={seeding}
            className="fv-glass inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-[#E2E8F0] hover:border-[#00E5FF]/50 transition-colors cursor-pointer disabled:opacity-60"
          >
            {seeding ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#00E5FF]" />
            ) : (
              <Database className="w-4 h-4 text-[#7DD3FC]" />
            )}
            {seeding ? 'Seeding Archive…' : 'Seed 5 Iconic Profiles'}
          </button>

          <button
            type="button"
            onClick={onOpenBatchSearch}
            className="fv-glass inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#7DD3FC] hover:bg-[#00E5FF]/20 transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            Batch Search
          </button>

          <button
            type="button"
            onClick={onCreateNew}
            className="fv-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Profile
          </button>
        </div>
      </div>

      {/* KPI Row — Single elevation flat glass cells with hairline dividers */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="fv-glass rounded-lg p-5 flex flex-col justify-between gap-3"
          >
            <span className="text-xs font-medium text-[#94A3B8]">{metric.label}</span>
            <span className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] tabular-nums">
              {formatCompactNumber(metric.value)}
            </span>
          </div>
        ))}
      </div>

      {/* Recent Entries */}
      <section className="fv-glass rounded-lg overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#94A3B8]/12 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
            Recent Profiles
          </h2>
          <button
            type="button"
            onClick={onOpenProfiles}
            className="text-xs font-medium text-[#7DD3FC] hover:text-[#00E5FF] transition-colors cursor-pointer"
          >
            Manage all
          </button>
        </div>

        {recent.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <p className="text-sm text-[#94A3B8]">
              No profiles have been added yet. Create one manually or load the 5 curated historical profiles.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#94A3B8]/10">
            {recent.map((person) => (
              <div
                key={person.id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[#14233C]/35 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#F8FAFC] truncate flex items-center gap-2">
                    <span className="truncate">{person.fullName}</span>
                    {person.isFeatured && (
                      <Star className="w-3.5 h-3.5 text-[#C084FC] shrink-0" aria-label="Featured" />
                    )}
                  </p>
                  <p className="text-xs text-[#94A3B8] truncate">
                    {[person.profession, person.country].filter(Boolean).join(' · ') || 'Details incomplete'}
                  </p>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <span className="hidden sm:inline text-xs text-[#94A3B8] tabular-nums">
                    {formatCompactNumber(person.views || 0)} views
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      person.isPublished ? 'text-[#7DD3FC]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {person.isPublished ? 'Published' : 'Draft'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPreview(person)}
                    aria-label={`Preview ${person.fullName}`}
                    className="w-8 h-8 rounded-lg border border-[#94A3B8]/18 flex items-center justify-center text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#00E5FF]/50 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex items-start gap-3 text-xs text-[#94A3B8] leading-relaxed">
        <FileEdit className="w-4 h-4 text-[#7DD3FC] shrink-0 mt-0.5" />
        <p>
          Profiles imported via Google Web Search are always saved as drafts first so you can review facts, sources, and image licensing before clicking Save &amp; Publish.
        </p>
      </div>
    </div>
  );
}
