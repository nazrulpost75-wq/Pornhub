import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Link2, User, X } from 'lucide-react';
import type { GalleryItem, PersonProfile } from '../types/profile';
import { sanitizeExternalLinkUrl, sanitizeUrl } from '../utils/validation';

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

interface ProfileModalProps {
  person: PersonProfile | null;
  onClose: () => void;
}

function renderParagraphs(text: string) {
  return text
    .split(/\n{2,}/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para, idx) => (
      <p key={idx} className="text-sm sm:text-[15px] text-[#CBD5E1] leading-relaxed">
        {para}
      </p>
    ));
}

export function ProfileModal({ person, onClose }: ProfileModalProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<GalleryItem | null>(null);

  useEffect(() => {
    setHeroImgFailed(false);
    setLightboxImage(null);
  }, [person?.id]);

  useEffect(() => {
    if (!person) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [person, lightboxImage, onClose]);

  if (!person) return null;

  const safeHeroPhoto = sanitizeUrl(person.profilePhoto);
  const altNames = (person.alternativeNames ?? []).filter((n) => n.trim().length > 0);
  const achievements = (person.achievements ?? []).filter((a) => a.trim().length > 0);
  const awards = (person.awards ?? []).filter((a) => a.trim().length > 0);
  const quotes = (person.famousQuotes ?? []).filter((q) => q.text.trim().length > 0);
  const timeline = (person.timeline ?? []).filter((t) => t.year.trim() || t.title.trim());
  const gallery = (person.gallery ?? []).filter((g) => sanitizeUrl(g.url));
  const references = (person.references ?? []).filter((r) => r.title.trim() && sanitizeUrl(r.url));
  const links = (person.links ?? [])
    .map((l) => {
      const safeUrl = sanitizeExternalLinkUrl(l.url);
      return {
        label: l.label?.trim() || (safeUrl ? safeHostname(safeUrl) : ''),
        url: safeUrl,
      };
    })
    .filter((l) => l.url.length > 0);

  const facts: Array<{ label: string; value: string }> = [
    { label: 'Profession', value: person.profession },
    { label: 'Country', value: person.country },
    { label: 'Nationality', value: person.nationality ?? '' },
    { label: 'Born', value: person.birthDate ?? '' },
    { label: 'Birthplace', value: person.birthplace ?? '' },
    { label: 'Died', value: person.deathDate ?? '' },
  ].filter((item) => item.value.trim().length > 0);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-6 bg-[#03060E]/90 fv-animate-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] fv-glass-elevated rounded-lg overflow-hidden flex flex-col fv-animate-modal">
        {/* Terminal window titlebar */}
        <div className="fv-terminal-bar flex items-center justify-between gap-4 px-4 sm:px-5 py-2.5 shrink-0 font-mono text-xs text-[#94A3B8]">
          <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/75" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/75" />
          </div>
          <p className="text-[#7DD3FC] truncate">
            ~/famousverse/profiles/{person.id}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile popup"
            className="w-8 h-8 rounded-md border border-[#94A3B8]/25 bg-[#0B1220] hover:bg-[#14233C] hover:border-[#00E5FF]/65 text-[#F8FAFC] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto fv-scroll p-5 sm:p-8 space-y-8">
          {/* Header split: Large portrait + Core identity facts + Clickable Links */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-start">
            <div className="md:col-span-5">
              <div className="aspect-[3/4] w-full max-w-[300px] md:max-w-none mx-auto rounded-md overflow-hidden border border-[#00E5FF]/24 bg-[#070B18]">
                {safeHeroPhoto && !heroImgFailed ? (
                  <img
                    src={safeHeroPhoto}
                    alt={`Portrait of ${person.fullName}`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#070B18] via-[#0F1B33] to-[#1A1332] p-6 text-center">
                    <User className="w-12 h-12 text-[#94A3B8]/70 mb-3" />
                    <span className="font-mono text-sm text-[#94A3B8]">{person.fullName}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="md:col-span-7 space-y-5">
              <div className="space-y-2">
                {person.nickname && (
                  <p className="font-mono text-xs text-[#00E5FF]">
                    &gt; {person.nickname}
                  </p>
                )}
                <h2
                  id="profile-modal-title"
                  className="font-mono text-2xl sm:text-3xl font-bold text-[#F8FAFC] leading-tight tracking-tight"
                >
                  {person.fullName}
                </h2>
                {altNames.length > 0 && (
                  <p className="font-mono text-xs text-[#94A3B8]">
                    Aliases: {altNames.join(', ')}
                  </p>
                )}
              </div>

              {person.shortBio && (
                <p className="text-sm sm:text-[15px] text-[#E2E8F0] leading-relaxed">
                  {person.shortBio}
                </p>
              )}

              {facts.length > 0 && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-4 border-t border-[#00E5FF]/14">
                  {facts.map((fact) => (
                    <div key={fact.label} className="space-y-0.5">
                      <dt className="font-mono text-[11px] text-[#94A3B8]">{fact.label}</dt>
                      <dd className="text-sm text-[#F8FAFC] font-medium leading-snug">
                        {fact.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {/* Clickable External Profile Links */}
              {links.length > 0 && (
                <div className="pt-4 border-t border-[#00E5FF]/14 space-y-2.5">
                  <p className="font-mono text-[11px] text-[#94A3B8] inline-flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#00E5FF]" />
                    Links
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {links.map((link, idx) => (
                      <a
                        key={`${link.url}-${idx}`}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-md border border-[#00E5FF]/35 bg-[#0B1220] hover:bg-[#00E5FF]/12 hover:border-[#00E5FF] px-3.5 py-2 font-mono text-xs font-medium text-[#7DD3FC] hover:text-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <span className="truncate max-w-[200px]">{link.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Biography */}
          {person.biography && (
            <section className="space-y-3 pt-6 border-t border-[#00E5FF]/12">
              <h3 className="font-mono text-base font-semibold text-[#F8FAFC]">
                <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                Biography
              </h3>
              <div className="space-y-3 max-w-3xl">{renderParagraphs(person.biography)}</div>
            </section>
          )}

          {/* Early Life, Education, Career */}
          {(person.earlyLife || person.education || person.career) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7 pt-6 border-t border-[#00E5FF]/12">
              {person.earlyLife && (
                <section className="space-y-2.5">
                  <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                    <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                    Early Life
                  </h3>
                  <div className="space-y-2.5">{renderParagraphs(person.earlyLife)}</div>
                </section>
              )}

              {person.education && (
                <section className="space-y-2.5">
                  <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                    <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                    Education
                  </h3>
                  <div className="space-y-2.5">{renderParagraphs(person.education)}</div>
                </section>
              )}

              {person.career && (
                <section className={`space-y-2.5 ${person.earlyLife && person.education ? 'md:col-span-2' : ''}`}>
                  <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                    <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                    Career
                  </h3>
                  <div className="space-y-2.5 max-w-3xl">{renderParagraphs(person.career)}</div>
                </section>
              )}
            </div>
          )}

          {/* Achievements & Awards */}
          {(achievements.length > 0 || awards.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7 pt-6 border-t border-[#00E5FF]/12">
              {achievements.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                    <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                    Achievements
                  </h3>
                  <ul className="space-y-2">
                    {achievements.map((item, idx) => (
                      <li key={idx} className="text-sm text-[#CBD5E1] leading-relaxed flex gap-2.5">
                        <span aria-hidden="true" className="font-mono text-[#00E5FF] shrink-0">
                          &gt;
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {awards.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                    <span className="text-[#A855F7] mr-2" aria-hidden="true">#</span>
                    Awards & Honors
                  </h3>
                  <ul className="space-y-2">
                    {awards.map((item, idx) => (
                      <li key={idx} className="text-sm text-[#CBD5E1] leading-relaxed flex gap-2.5">
                        <span aria-hidden="true" className="font-mono text-[#C084FC] shrink-0">
                          &gt;
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {/* Family */}
          {person.family && (
            <section className="space-y-2.5 pt-6 border-t border-[#00E5FF]/12">
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                Family
              </h3>
              <div className="space-y-2 max-w-3xl">{renderParagraphs(person.family)}</div>
            </section>
          )}

          {/* Famous Quotes */}
          {quotes.length > 0 && (
            <section className="space-y-4 pt-6 border-t border-[#00E5FF]/12">
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                Famous Quotes
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {quotes.map((quote, idx) => (
                  <blockquote
                    key={idx}
                    className="rounded-md border border-[#94A3B8]/18 bg-[#050914]/75 p-4 space-y-2"
                  >
                    <p className="text-sm text-[#F8FAFC] leading-relaxed italic">
                      “{quote.text}”
                    </p>
                    {quote.context && (
                      <footer className="font-mono text-[11px] text-[#94A3B8]">{quote.context}</footer>
                    )}
                  </blockquote>
                ))}
              </div>
            </section>
          )}

          {/* Timeline */}
          {timeline.length > 0 && (
            <section className="space-y-3 pt-6 border-t border-[#00E5FF]/12">
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                Timeline
              </h3>
              <ol className="divide-y divide-[#94A3B8]/12">
                {timeline.map((event, idx) => (
                  <li key={idx} className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-1.5 sm:gap-4">
                    <span className="sm:col-span-2 font-mono text-xs text-[#00E5FF] tabular-nums">
                      [{event.year}]
                    </span>
                    <div className="sm:col-span-10 space-y-0.5">
                      <p className="font-mono text-xs sm:text-sm font-semibold text-[#F8FAFC]">{event.title}</p>
                      {event.description && (
                        <p className="text-sm text-[#94A3B8] leading-relaxed">
                          {event.description}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Photo Gallery */}
          {gallery.length > 0 && (
            <section className="space-y-4 pt-6 border-t border-[#00E5FF]/12">
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                Photo Gallery
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {gallery.map((item, idx) => {
                  const safeUrl = sanitizeUrl(item.url);
                  if (!safeUrl) return null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxImage(item)}
                      className="group rounded-md overflow-hidden border border-[#94A3B8]/18 hover:border-[#00E5FF]/60 bg-[#050914] text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden">
                        <img
                          src={safeUrl}
                          alt={item.caption || `${person.fullName} gallery photo ${idx + 1}`}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      {(item.caption || item.license) && (
                        <div className="p-2.5 space-y-0.5 border-t border-[#94A3B8]/10">
                          {item.caption && (
                            <p className="text-xs text-[#CBD5E1] line-clamp-2">{item.caption}</p>
                          )}
                          {(item.attribution || item.license) && (
                            <p className="font-mono text-[10px] text-[#94A3B8] line-clamp-1">
                              {[item.attribution, item.license].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Sources & References */}
          {references.length > 0 && (
            <section className="space-y-3 pt-6 border-t border-[#00E5FF]/12">
              <h3 className="font-mono text-sm font-semibold text-[#F8FAFC]">
                <span className="text-[#00E5FF] mr-2" aria-hidden="true">#</span>
                Sources & References
              </h3>
              <ul className="divide-y divide-[#94A3B8]/10">
                {references.map((refItem, idx) => {
                  const safeUrl = sanitizeUrl(refItem.url);
                  if (!safeUrl) return null;
                  return (
                    <li key={idx} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-mono text-xs text-[#7DD3FC] hover:text-[#00E5FF] transition-colors"
                      >
                        <span>{refItem.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      {(refItem.source || refItem.license) && (
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          {[refItem.source, refItem.license].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* Gallery Lightbox Overlay */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[110] bg-[#03060E]/95 flex items-center justify-center p-4 fv-animate-fade"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-3xl w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close gallery image"
                className="w-9 h-9 rounded-md border border-[#00E5FF]/35 bg-[#070B18] text-[#F8FAFC] flex items-center justify-center hover:border-[#00E5FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={sanitizeUrl(lightboxImage.url)}
              alt={lightboxImage.caption || person.fullName}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] w-auto mx-auto rounded-md border border-[#00E5FF]/30 object-contain"
            />
            {(lightboxImage.caption || lightboxImage.attribution || lightboxImage.license) && (
              <div className="text-center space-y-1">
                {lightboxImage.caption && (
                  <p className="text-sm text-[#E2E8F0]">{lightboxImage.caption}</p>
                )}
                {(lightboxImage.attribution || lightboxImage.license) && (
                  <p className="font-mono text-xs text-[#94A3B8]">
                    {[lightboxImage.attribution, lightboxImage.license].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }
  return createPortal(modalContent, document.body);
}
