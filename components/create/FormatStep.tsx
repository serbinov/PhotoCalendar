'use client';

import { ArrowRight, Check } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { InteriorPhoto } from '@/components/marketing/InteriorPhoto';
import { paperName } from '@/core/print/formats';
import { LANDING_PHOTOS, type LandingPhoto } from '@/lib/landingPhotos';
import { cn } from '@/lib/utils';
import type { PrintFamily, PrintProfile, SizeMm } from '@/types/print';

const TYPE_PHOTOS: Record<PrintFamily, LandingPhoto> = {
  flip: LANDING_PHOTOS.flipSizes,
  desk: LANDING_PHOTOS.deskSizes,
  poster: LANDING_PHOTOS.posterSizes,
};

export interface FormatStepProps {
  categories: PrintFamily[];
  profilesByCategory: Record<PrintFamily, PrintProfile[]>;
  category: PrintFamily | null;
  profile: PrintProfile | null;
  onCategory: (category: PrintFamily) => void;
  onProfile: (profile: PrintProfile) => void;
  onNext: () => void;
}

export function FormatStep({
  categories,
  profilesByCategory,
  category,
  profile,
  onCategory,
  onProfile,
  onNext,
}: FormatStepProps) {
  const { t } = useT();
  const mm = (size: SizeMm) => `${size.w} × ${size.h} ${t('common.mm')}`;
  const offered = categories.some((id) =>
    profilesByCategory[id].some((item) => item.id === profile?.id),
  );

  return (
    <section aria-labelledby="create-type-size">
      <h2 id="create-type-size" className="pcs-display pcs-h3">
        {t('create.typeSizeTitle')}
      </h2>

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {categories.map((id) => {
          const selected = category === id;
          return (
            <div
              key={id}
              role="group"
              aria-labelledby={`format-type-${id}`}
              className={cn(
                'pcs-choice flex min-w-0 flex-col rounded-[var(--radius-card)] p-2.5',
                selected && 'pcs-choice--on',
              )}
            >
              <button
                type="button"
                aria-pressed={selected}
                data-testid={`format-category-${id}`}
                onClick={() => {
                  if (!selected) onCategory(id);
                }}
                className="block w-full rounded-[var(--radius-lg)] text-left"
              >
                <span className="relative block aspect-[3/2] w-full overflow-hidden rounded-[var(--radius-lg)]">
                  <InteriorPhoto
                    photo={TYPE_PHOTOS[id]}
                    sizes="(min-width: 1328px) 440px, (min-width: 768px) 33vw, 100vw"
                    decorative
                    eager
                  />
                  {selected ? (
                    <span
                      aria-hidden
                      className="absolute right-2.5 top-2.5 grid size-6 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-contrast)]"
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                  ) : null}
                </span>
                <span
                  id={`format-type-${id}`}
                  className="mt-3 block px-1 font-semibold leading-tight"
                >
                  {t(`typeName.${id}`)}
                </span>
                <span className="mt-1 block px-1 text-sm leading-snug text-[var(--muted)]">
                  {t(`typeBlurb.${id}`)}
                </span>
              </button>
              <div className="mt-auto grid grid-cols-3 gap-2 pt-3 md:grid-cols-1 lg:grid-cols-3">
                {profilesByCategory[id].map((item) => {
                  const on = profile?.id === item.id;
                  const paper = paperName(item.pageTrimMm);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={on}
                      data-testid={`format-size-${item.id}`}
                      onClick={() => onProfile(item)}
                      className={cn(
                        'pcs-choice flex min-h-14 min-w-0 flex-col items-center justify-center rounded-[var(--radius)] px-0.5 py-2 text-center lining-nums',
                        on && 'pcs-choice--on text-[var(--primary)]',
                      )}
                    >
                      {paper ? <span className="font-semibold leading-tight">{paper}</span> : null}
                      <span
                        className={cn(
                          'whitespace-nowrap leading-tight',
                          paper ? 'mt-0.5 text-xs' : 'text-[0.8125rem] font-semibold',
                          paper && !on && 'text-[var(--muted)]',
                        )}
                      >
                        {mm(item.pageTrimMm)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {profile && !offered ? (
        <p data-testid="format-other-size" className="mt-4 text-sm text-[var(--muted)]">
          {t('format.otherSize', { size: mm(profile.pageTrimMm) })}
        </p>
      ) : null}

      <div className="mt-8 flex justify-end border-t border-[var(--hairline)] pt-6">
        <button
          type="button"
          className="pcs-btn pcs-btn--primary pcs-btn--pill pcs-btn--hero max-sm:w-full"
          onClick={onNext}
          disabled={!profile}
        >
          {t('create.next')} <ArrowRight size={15} />
        </button>
      </div>
    </section>
  );
}
