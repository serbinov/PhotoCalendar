'use client';

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { AssetImage } from '@/components/marketing/AssetImage';
import { ThemeCalendarPreview } from '@/components/marketing/ThemeCalendarPreview';
import { CustomSizeBanner } from './CustomSizeBanner';
import { FormatScene } from '@/components/marketing/FormatMockup';
import { FORMAT_CATALOG, FORMAT_FAMILIES } from '@/core/print/formatCatalog';
import { getProfile } from '@/core/print/printProfiles';
import { flags } from '@/lib/flags';
import { PHOTO_LIBRARY, THEME_CARDS, type LibraryPhoto } from '@/lib/photoLibrary';
import { cn } from '@/lib/utils';

const FORMAT_PHOTOS: Record<string, LibraryPhoto[]> = {
  flip: [PHOTO_LIBRARY.family, PHOTO_LIBRARY.travel, PHOTO_LIBRARY.pet],
  desk: [PHOTO_LIBRARY.minimal, PHOTO_LIBRARY.celebration, PHOTO_LIBRARY.art],
  poster: [PHOTO_LIBRARY.family, PHOTO_LIBRARY.travel, PHOTO_LIBRARY.pet],
};

const REFERENCE_MM: Record<string, number> = { flip: 330, desk: 240, poster: 1250 };

const FACTS = ['landing.heroFact1', 'landing.heroFact2', 'landing.heroFact3'] as const;

const TIERS = [
  { id: 'free', paid: false },
  { id: 'print', paid: true },
  { id: 'raster', paid: true },
] as const;

const STEPS = [
  { n: '1', title: 'landing.step1Title', text: 'landing.step1Text' },
  { n: '2', title: 'landing.step2Title', text: 'landing.step2Text' },
  { n: '3', title: 'landing.step3Title', text: 'landing.step3Text' },
] as const;

const order = (i: number) => ({ '--i': i }) as CSSProperties;

function SectionHead({
  title,
  lead,
  action,
}: {
  title: string;
  lead?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
      <div className="max-w-3xl">
        <h2 className="pcs-display pcs-h2">{title}</h2>
        {lead ? <p className="pcs-lead mt-4">{lead}</p> : null}
      </div>
      {action}
    </div>
  );
}

function HeroScene() {
  return (
    <div
      aria-hidden="true"
      className="pcs-enter-media relative mx-auto aspect-[7/6] w-full max-w-[44rem] lg:aspect-auto lg:h-[min(40rem,calc(100svh-10rem))]"
    >
      <div className="absolute left-0 top-0 h-[82%] w-[60%]">
        <FormatScene
          profile={getProfile('flip-a4-portrait-wall')}
          photo={PHOTO_LIBRARY.family}
          backdrop={false}
          minFill={1}
          eager
        />
      </div>
      <div className="absolute bottom-[14%] right-0 h-[3.2%] w-[64%] rounded-sm bg-[linear-gradient(180deg,#e9dccb,#cdb89c)] shadow-[0_14px_22px_-8px_rgba(70,45,20,0.35)] dark:bg-[linear-gradient(180deg,#5a4634,#3d2e22)]" />
      <div className="absolute bottom-[12.4%] right-[4%] h-[46%] w-[52%]">
        <FormatScene
          profile={getProfile('flip-desk-a5-210x148')}
          photo={PHOTO_LIBRARY.pet}
          backdrop={false}
          minFill={1}
          eager
        />
      </div>
    </div>
  );
}

export function LandingPage() {
  const { t, locale } = useT();
  const mm = (w: number, h: number) => `${w} × ${h} ${t('common.mm')}`;

  return (
    <div className="overflow-x-clip">
      <section className="pcs-wrap grid items-center gap-10 pb-16 pt-10 lg:min-h-[calc(100svh-4rem)] lg:grid-cols-12 lg:gap-6 lg:py-12">
        <div className="lg:col-span-5">
          <p className="pcs-eyebrow pcs-enter">{t('landing.heroEyebrow')}</p>
          <h1 className="pcs-display pcs-h1 pcs-enter mt-5" style={order(1)}>
            {t('landing.heroTitle')}
          </h1>
          <p className="pcs-lead pcs-enter mt-6" style={order(2)}>
            {t('landing.heroSubtitle')}
          </p>
          <div className="pcs-enter mt-8 flex flex-wrap gap-3" style={order(3)}>
            <Link
              prefetch={false}
              href="/gallery"
              className="pcs-btn pcs-btn--primary pcs-btn--pill max-sm:w-full"
            >
              {t('landing.start')} <ArrowRight size={17} className="pcs-arrow" />
            </Link>
            <a href="#formats" className="pcs-btn pcs-btn--secondary pcs-btn--pill max-sm:w-full">
              {t('landing.seeFormats')}
            </a>
          </div>
          <ul
            className="pcs-enter mt-10 grid gap-3 border-t border-[var(--hairline)] pt-6 text-sm sm:grid-cols-3"
            style={order(4)}
          >
            {FACTS.map((key) => (
              <li key={key} className="font-medium leading-snug">
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-7">
          <HeroScene />
        </div>
      </section>

      <section id="formats" className="scroll-mt-20 py-20 lg:py-28">
        <div className="pcs-wrap">
          <SectionHead title={t('landing.formatsTitle')} lead={t('landing.formatsSubtitle')} />

          <div className="mt-14 space-y-14">
            {FORMAT_FAMILIES.map((family) => (
              <div
                key={family}
                data-testid={`landing-category-${family}`}
                className="grid gap-6 border-t border-[var(--hairline)] pt-8 lg:grid-cols-12"
              >
                <div className="lg:col-span-3">
                  <h3 className="pcs-display pcs-h3">{t(`typeName.${family}`)}</h3>
                  <p className="mt-2 text-[var(--muted)]">{t(`typeBlurb.${family}`)}</p>
                </div>
                <div className="grid gap-6 sm:grid-cols-3 lg:col-span-9">
                  {FORMAT_CATALOG[family].map((id, index) => {
                    const profile = getProfile(id);
                    const size = profile.pageTrimMm;
                    return (
                      <Link
                        key={id}
                        prefetch={false}
                        href={`/gallery/?format=${id}`}
                        data-testid="landing-format-card"
                        className="pcs-link-card group flex flex-col"
                      >
                        <div className="pcs-zoom-frame aspect-[5/4] rounded-2xl bg-[var(--surface-2)]">
                          <FormatScene
                            profile={profile}
                            photo={FORMAT_PHOTOS[family]![index]}
                            referenceMm={REFERENCE_MM[family]}
                            minFill={0.62}
                          />
                        </div>
                        <div className="mt-4 flex items-start justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block font-semibold leading-snug">
                              {t(profile.nameKey)}
                            </span>
                            <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--muted)]">
                              <span className="tabular-nums">{mm(size.w, size.h)}</span>
                              {index === 0 ? (
                                <span className="text-[var(--primary)]">
                                  · {t('format.popular')}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <ArrowRight size={18} className="pcs-arrow mt-0.5 shrink-0" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CustomSizeBanner />

      <section className="py-20 lg:py-28">
        <div className="pcs-wrap">
          <SectionHead
            title={t('landing.themesTitle')}
            lead={t('landing.themesSubtitle')}
            action={
              <Link
                prefetch={false}
                href="/gallery"
                className="pcs-btn pcs-btn--secondary pcs-btn--pill"
              >
                {t('landing.browseGallery')} <ArrowRight size={16} className="pcs-arrow" />
              </Link>
            }
          />

          {THEME_CARDS.length > 0 ? (
            <div className="mt-14 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3">
              {THEME_CARDS.map((theme) => (
                <Link
                  key={theme.key}
                  href={theme.href}
                  prefetch={false}
                  className="pcs-link-card group flex flex-col"
                >
                  <div
                    className="pcs-zoom-frame relative aspect-[4/5] rounded-2xl ring-1 ring-[var(--hairline)]"
                    aria-hidden="true"
                  >
                    <div className="h-full w-full">
                      <ThemeCalendarPreview
                        styleId={theme.key}
                        photo={theme.photo}
                        month={4}
                        year={2027}
                        locale={locale}
                      />
                    </div>
                  </div>
                  <span className="mt-4 flex items-center justify-between gap-3 font-semibold">
                    {t(theme.nameKey)}
                    <ArrowRight size={18} className="pcs-arrow shrink-0" />
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section className="bg-[var(--surface-2)] py-20 lg:py-28" data-testid="landing-download">
        <div className="pcs-wrap grid gap-12 lg:grid-cols-12 lg:gap-6">
          <div className="lg:col-span-6">
            <h2 className="pcs-display pcs-h2">{t('landing.downloadTitle')}</h2>
            <p className="pcs-lead mt-4">{t('landing.downloadSubtitle')}</p>
            <ul className="mt-10">
              {TIERS.map(({ id, paid }) => (
                <li
                  key={id}
                  className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 border-t border-[var(--hairline)] py-6 last:border-b"
                >
                  <h3 className="pcs-display pcs-h3">{t(`landing.tier.${id}.title`)}</h3>
                  <span
                    className={cn(
                      'self-start text-sm font-semibold',
                      paid ? 'text-[var(--muted)]' : 'text-[var(--primary)]',
                    )}
                  >
                    {paid
                      ? flags.paymentsEnabled
                        ? t('landing.tierPaid')
                        : t('landing.tierSoon')
                      : t('landing.tierFreeBadge')}
                  </span>
                  <p className="col-span-2">
                    {t(`landing.tier.${id}.text`)}{' '}
                    <span className="text-[color-mix(in_srgb,var(--text)_82%,var(--bg))]">
                      {t(`landing.tier.${id}.point1`)}. {t(`landing.tier.${id}.point2`)}.
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <div className="lg:col-span-6 lg:pl-6">
            <div className="overflow-hidden rounded-2xl">
              <AssetImage
                src="/previews/desk-calendar.webp"
                alt={
                  locale === 'ru'
                    ? 'Напечатанный настольный календарь на столе'
                    : 'A printed desk calendar on a table'
                }
                className="aspect-[4/3] w-full origin-[35%_30%] scale-[1.12] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 lg:py-28">
        <div className="pcs-wrap">
          <SectionHead title={t('landing.stepsTitle')} />
          <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-6">
            {STEPS.map((step) => (
              <li key={step.n} className="border-t border-[var(--text)] pt-6">
                <span className="pcs-display block text-[1.625rem] leading-none sm:text-[2rem] text-[var(--primary)]">
                  {step.n}
                </span>
                <h3 className="pcs-display pcs-h3 mt-5">{t(step.title)}</h3>
                <p className="mt-2 max-w-sm">{t(step.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="pcs-wrap mb-8">
        <div className="overflow-hidden rounded-[2rem] bg-[#1e1b2e] px-6 py-16 text-white sm:px-12 lg:px-20 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h2 className="pcs-display pcs-h2">{t('landing.ctaTitle')}</h2>
              <p className="pcs-lead mt-4 text-white/80">{t('landing.ctaText')}</p>
              <Link
                href="/gallery"
                prefetch={false}
                className="pcs-btn pcs-btn--pill pcs-btn--on-primary mt-8"
              >
                {t('landing.start')} <ArrowRight size={16} className="pcs-arrow" />
              </Link>
            </div>
            <div className="hidden lg:col-span-5 lg:block" aria-hidden="true">
              <div className="relative ml-auto h-72 w-full max-w-sm">
                <FormatScene
                  profile={getProfile('flip-a4-portrait-wall')}
                  photo={PHOTO_LIBRARY.travel}
                  backdrop={false}
                  minFill={1}
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
