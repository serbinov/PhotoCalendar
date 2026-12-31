'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { InteriorPhoto } from '@/components/marketing/InteriorPhoto';
import { useT } from '@/components/ui/I18nProvider';
import { FORMAT_FAMILIES } from '@/core/print/formatCatalog';
import { LANDING_PHOTOS, type LandingPhoto } from '@/lib/landingPhotos';
import { cn } from '@/lib/utils';
import type { PrintFamily } from '@/types/print';

const FAMILY_PHOTOS: Record<PrintFamily, LandingPhoto> = {
  flip: LANDING_PHOTOS.wallA4Portrait,
  desk: LANDING_PHOTOS.desk210x148,
  poster: LANDING_PHOTOS.yearPoster,
};

const POINTS = ['point1', 'point2', 'point3'] as const;

function CreateLink({ className }: { className: string }) {
  const { t } = useT();
  return (
    <Link
      prefetch={false}
      href="/gallery"
      className={cn('pcs-btn pcs-btn--pill pcs-btn--hero max-md:w-full', className)}
    >
      {t('landing.start')} <ArrowRight size={18} className="pcs-arrow" aria-hidden="true" />
    </Link>
  );
}

function Hero() {
  const { t } = useT();
  const frame = 'overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline)]';
  return (
    <section className="bg-[var(--inverse-surface)] py-9 text-[var(--inverse-text)] md:py-12 lg:py-24">
      <div className="pcs-wrap">
        <div className="mx-auto max-w-xl text-center lg:max-w-3xl">
          <h1 className="pcs-display text-[2rem] leading-[1.19] lg:text-[3.5rem] lg:leading-[1.11]">
            {t('landing.heroTitle')}
          </h1>
          <div className="mt-6 lg:mt-8">
            <CreateLink className="pcs-btn--on-primary" />
          </div>
        </div>
        <div
          data-testid="landing-hero-photos"
          className="mt-7 grid grid-cols-2 gap-3 md:mt-9 md:gap-4 lg:mt-12 lg:grid-cols-12"
        >
          <div
            className={cn(
              frame,
              'col-span-2 aspect-[4/3] md:aspect-video lg:col-span-6 lg:aspect-[4/3]',
            )}
          >
            <InteriorPhoto
              photo={LANDING_PHOTOS.collection}
              sizes="(min-width: 1328px) 632px, (min-width: 1024px) 50vw, 100vw"
              eager
            />
          </div>
          <div className={cn(frame, 'relative aspect-[4/3] lg:col-span-3 lg:aspect-auto')}>
            <InteriorPhoto
              photo={LANDING_PHOTOS.wallA3Portrait}
              sizes="(min-width: 1024px) 640px, 50vw"
              className="lg:absolute lg:inset-0"
              eager
            />
          </div>
          <div className={cn(frame, 'relative aspect-[4/3] lg:col-span-3 lg:aspect-auto')}>
            <InteriorPhoto
              photo={LANDING_PHOTOS.desk115}
              sizes="(min-width: 1024px) 640px, 50vw"
              className="lg:absolute lg:inset-0 lg:object-[28%_50%]"
              eager
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function TypeCard({ family, flipped }: { family: PrintFamily; flipped: boolean }) {
  const { t } = useT();
  return (
    <article
      data-testid={`landing-category-${family}`}
      className="grid items-center gap-5 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-12 md:p-5 lg:gap-6 lg:p-6"
    >
      <div
        className={cn(
          'aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] md:col-span-5',
          flipped && 'md:order-2',
        )}
      >
        <InteriorPhoto
          photo={FAMILY_PHOTOS[family]}
          sizes="(min-width: 1328px) 500px, (min-width: 768px) 40vw, 100vw"
        />
      </div>
      <div className={cn('md:col-span-7', flipped ? 'lg:pr-6' : 'lg:pl-6')}>
        <p className="text-sm font-semibold text-[var(--primary)]">
          {t(`landing.type.${family}.kind`)}
        </p>
        <h3 className="pcs-display mt-2 text-[1.375rem] leading-tight md:text-[1.75rem] lg:mt-3">
          {t(`landing.type.${family}.title`)}
        </h3>
        <ul className="mt-3 space-y-1.5 text-[0.9375rem] leading-relaxed text-[var(--muted)] lg:mt-4">
          {POINTS.map((point) => (
            <li key={point} className="flex gap-2.5">
              <span
                aria-hidden="true"
                className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-[var(--primary)]"
              />
              <span>{t(`landing.type.${family}.${point}`)}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function LandingPage() {
  const { t } = useT();
  return (
    <div className="lining-nums">
      <Hero />
      <section id="formats" className="pcs-wrap scroll-mt-16 py-9 md:py-12 lg:py-24">
        <h2 className="pcs-display text-[1.75rem] leading-[1.21] lg:text-[2.5rem] lg:leading-[1.15]">
          {t('landing.typesTitle')}
        </h2>
        <div className="mt-6 space-y-5 md:mt-7 md:space-y-6 lg:mt-8 lg:space-y-8">
          {FORMAT_FAMILIES.map((family, index) => (
            <TypeCard key={family} family={family} flipped={index % 2 === 1} />
          ))}
        </div>
        <div className="mt-8 flex justify-center md:mt-10 lg:mt-12">
          <CreateLink className="pcs-btn--primary" />
        </div>
      </section>
    </div>
  );
}
