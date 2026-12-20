import { useState } from 'react';
import { User } from 'lucide-react';
import type { PersonProfile } from '../types/profile';
import { sanitizeUrl } from '../utils/validation';

interface ProfileCardProps {
  person: PersonProfile;
  onSelect: (person: PersonProfile) => void;
}

export function ProfileCard({ person, onSelect }: ProfileCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const safePhoto = sanitizeUrl(person.profilePhoto);
  const showFallback = !safePhoto || imgFailed;

  const initials = person.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <article className="h-full">
      <button
        type="button"
        onClick={() => onSelect(person)}
        className="group fv-card w-full h-full flex flex-col text-left rounded-lg overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
        aria-label={`View profile for ${person.fullName}`}
      >
        {/* Terminal card header line */}
        <div className="fv-terminal-bar px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono text-[#94A3B8]">
          <span className="truncate text-[#7DD3FC]/90">{person.id}</span>
          <span className="shrink-0 text-[#94A3B8]/60" aria-hidden="true">
            {person.links && person.links.length > 0 ? '[link]' : '[doc]'}
          </span>
        </div>

        <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#070B18]">
          {showFallback ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#070B18] via-[#0F1B33] to-[#1A1332] p-4 text-center">
              <div className="w-14 h-14 rounded-md border border-[#00E5FF]/35 bg-[#070B18]/80 flex items-center justify-center mb-3">
                {initials ? (
                  <span className="font-mono text-base font-semibold text-[#00E5FF]">
                    {initials}
                  </span>
                ) : (
                  <User className="w-6 h-6 text-[#94A3B8]" />
                )}
              </div>
              <span className="font-mono text-xs text-[#94A3B8] line-clamp-2 max-w-[14ch]">
                {person.fullName}
              </span>
            </div>
          ) : (
            <img
              src={safePhoto}
              alt={`Portrait of ${person.fullName}`}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
            />
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B1220]/95 via-[#0B1220]/30 to-transparent"
          />
        </div>

        <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-1.5 border-t border-[#94A3B8]/12">
          <h3 className="font-mono text-xs sm:text-sm font-semibold text-[#F8FAFC] leading-snug group-hover:text-[#00E5FF] transition-colors line-clamp-2">
            {person.fullName}
          </h3>

          <p className="font-mono text-[11px] sm:text-xs text-[#94A3B8] leading-relaxed line-clamp-2">
            {person.profession && <span>{person.profession}</span>}
            {person.profession && person.country && (
              <span aria-hidden="true" className="mx-1.5 text-[#00E5FF]/50">
                /
              </span>
            )}
            {person.country && <span className="text-[#CBD5E1]">{person.country}</span>}
          </p>
        </div>
      </button>
    </article>
  );
}
