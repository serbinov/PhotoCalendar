'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  Check,
  FileDown,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { AssetImage } from '@/components/marketing/AssetImage';
import { ThemeCalendarPreview } from '@/components/marketing/ThemeCalendarPreview';
import { CustomSizeBanner } from './CustomSizeBanner';
import { FormatScene } from '@/components/marketing/FormatMockup';
import { FORMAT_CATALOG, FORMAT_FAMILIES } from '@/core/print/formatCatalog';
import { getProfile } from '@/core/print/printProfiles';
import { findStyle } from '@/core/templates/styles';
import { flags } from '@/lib/flags';
import { PHOTO_LIBRARY, THEME_CARDS, type LibraryPhoto } from '@/lib/photoLibrary';
import { cn } from '@/lib/utils';

const FORMAT_PHOTOS: Record<string, LibraryPhoto[]> = {
  flip: [PHOTO_LIBRARY.family, PHOTO_LIBRARY.travel, PHOTO_LIBRARY.pet],
  desk: [PHOTO_LIBRARY.minimal, PHOTO_LIBRARY.celebration, PHOTO_LIBRARY.art],
  poster: [PHOTO_LIBRARY.family, PHOTO_LIBRARY.travel, PHOTO_LIBRARY.pet],
};

const REFERENCE_MM: Record<string, number> = { flip: 330, desk: 240, poster: 1250 };

const TRUST = [
  { icon: Lock, key: 'landing.chipLocal' },
  { icon: ShieldCheck, key: 'landing.chipNoSignup' },
  { icon: FileDown, key: 'landing.chipFree' },
] as const;

const TIERS = [
  { id: 'free', icon: ImageIcon, paid: false },
  { id: 'print', icon: FileDown, paid: true },
  { id: 'raster', icon: ImageIcon, paid: true },
] as const;

const STEPS = [
  { n: '01', title: 'landing.step1Title', text: 'landing.step1Text' },
  { n: '02', title: 'landing.step2Title', text: 'landing.step2Text' },
  { n: '03', title: 'landing.step3Title', text: 'landing.step3Text' },
] as const;

export function LandingPage() {
  const { t, locale } = useT();
  const mm = (w: number, h: number) => `${w} × ${h} ${t('common.mm')}`;

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip px-4">
      <section className="relative grid gap-12 py-12 md:grid-cols-[1.02fr_0.98fr] md:items-center md:py-20">
        <div
          aria-hidden
          className="pointer-events-none absolute -left-24 top-0 -z-10 h-72 w-72 rounded-full bg-[var(--primary)]/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-10 bottom-0 -z-10 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl"
        />
        <div>
          <h1 className="pcs-display text-4xl md:text-[3.4rem]">{t('landing.heroTitle')}</h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--muted)]">
            {t('landing.heroSubtitle')}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              prefetch={false}
              href="/gallery"
              className="pcs-btn pcs-btn--primary pcs-btn--pill"
            >
              {t('landing.start')} <ArrowRight size={17} />
            </Link>
            <a href="#formats" className="pcs-btn pcs-btn--pill">
              {t('landing.seeFormats')}
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-2">
            {TRUST.map(({ icon: Icon, key }) => (
              <li
                key={key}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-bold text-[var(--muted)] ring-1 ring-[var(--border)]"
              >
                <Icon size={13} className="text-[var(--primary)]" />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>

        <div
          className="relative mx-auto h-[440px] w-full max-w-xl overflow-hidden rounded-[28px] shadow-[var(--shadow-lift)] ring-1 ring-black/5"
          aria-hidden
        >
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(120% 100% at 20% 10%, #fdf9f3 0%, #efe6da 58%, #e2d5c4 100%)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(112deg, transparent 18%, rgba(255,255,255,0.55) 30%, transparent 44%), linear-gradient(112deg, transparent 50%, rgba(255,255,255,0.3) 58%, transparent 68%)',
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-[24%] bg-gradient-to-b from-[#f7f3ee] to-[#e6ddd1]" />
          <div className="absolute inset-x-0 bottom-[24%] h-[3%] bg-[#fbf8f4] shadow-[0_6px_12px_rgba(60,40,20,0.12)]" />
          <div className="absolute left-[4%] top-[2%] h-[74%] w-[54%]">
            <FormatScene
              profile={getProfile('flip-a4-portrait-wall')}
              photo={PHOTO_LIBRARY.family}
              backdrop={false}
              minFill={1}
              eager
            />
          </div>
          <div className="absolute bottom-[23%] right-[3%] h-[46%] w-[46%]">
            <FormatScene
              profile={getProfile('flip-desk-a5-210x148')}
              photo={PHOTO_LIBRARY.pet}
              backdrop={false}
              minFill={1}
              eager
            />
          </div>
        </div>
      </section>

      <section id="formats" className="scroll-mt-24 py-10">
        <h2 className="pcs-display text-2xl md:text-3xl">{t('landing.formatsTitle')}</h2>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">{t('landing.formatsSubtitle')}</p>

        <div className="mt-8 space-y-10">
          {FORMAT_FAMILIES.map((family) => (
            <div key={family} data-testid={`landing-category-${family}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-extrabold">{t(`typeName.${family}`)}</h3>
                <p className="text-sm text-[var(--muted)]">{t(`typeBlurb.${family}`)}</p>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                {FORMAT_CATALOG[family].map((id, index) => {
                  const profile = getProfile(id);
                  const size = profile.pageTrimMm;
                  return (
                    <Link
                      key={id}
                      prefetch={false}
                      href={`/gallery/?format=${id}`}
                      data-testid="landing-format-card"
                      className="pcs-card pcs-card--interactive group flex flex-col overflow-hidden p-0"
                    >
                      <div className="h-64 overflow-hidden">
                        <FormatScene
                          profile={profile}
                          photo={FORMAT_PHOTOS[family]![index]}
                          referenceMm={REFERENCE_MM[family]}
                          minFill={0.62}
                          className="transition duration-500 group-hover:scale-[1.04]"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3">
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold">{t(profile.nameKey)}</span>
                            {index === 0 ? (
                              <span className="rounded-full bg-[var(--primary)]/12 px-2 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                                {t('format.popular')}
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-0.5 block text-xs tabular-nums text-[var(--muted)]">
                            {mm(size.w, size.h)}
                          </span>
                        </span>
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[var(--primary-contrast)] transition group-hover:translate-x-0.5">
                          <ArrowRight size={15} />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-10">
          <CustomSizeBanner />
        </div>
      </section>

      <section className="py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="pcs-display text-2xl md:text-3xl">{t('landing.themesTitle')}</h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
              {t('landing.themesSubtitle')}
            </p>
          </div>
          <Link prefetch={false} href="/gallery" className="pcs-btn pcs-btn--ghost text-sm">
            {t('landing.browseGallery')} <ArrowRight size={15} />
          </Link>
        </div>

        {THEME_CARDS.length > 0 ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {THEME_CARDS.map((theme) => {
              const palette = findStyle(theme.key).palette;
              return (
                <Link
                  key={theme.key}
                  href={theme.href}
                  prefetch={false}
                  className="pcs-card pcs-card--interactive group flex flex-col overflow-hidden p-0"
                >
                  <div className="relative aspect-[4/5] overflow-hidden" aria-hidden="true">
                    <ThemeCalendarPreview
                      styleId={theme.key}
                      photo={theme.photo}
                      month={4}
                      year={2027}
                      locale={locale}
                    />
                  </div>
                  <div
                    className="flex items-center justify-between gap-2 border-t px-3 py-2.5"
                    style={{ background: palette.bg, borderColor: palette.line }}
                  >
                    <span className="text-sm font-bold" style={{ color: palette.ink }}>
                      {t(theme.nameKey)}
                    </span>
                    <span
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full transition group-hover:translate-x-0.5"
                      style={{ background: palette.accent, color: palette.onAccent }}
                    >
                      <ArrowRight size={14} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : null}

        <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <Camera size={13} /> {t('landing.photoNote')}
        </p>
      </section>

      <section className="py-10" data-testid="landing-download">
        <h2 className="pcs-display text-2xl md:text-3xl">{t('landing.downloadTitle')}</h2>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
          {t('landing.downloadSubtitle')}
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TIERS.map(({ id, icon: Icon, paid }) => (
            <div
              key={id}
              className={cn(
                'pcs-card flex flex-col p-6',
                !paid && 'ring-2 ring-[var(--primary)]/40',
              )}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-[var(--primary)]">
                  <Icon size={19} />
                </span>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-extrabold',
                    paid
                      ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'
                      : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-100',
                  )}
                >
                  {paid
                    ? flags.paymentsEnabled
                      ? t('landing.tierPaid')
                      : t('landing.tierSoon')
                    : t('landing.tierFreeBadge')}
                </span>
              </div>
              <h3 className="mt-4 text-base font-bold">{t(`landing.tier.${id}.title`)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">
                {t(`landing.tier.${id}.text`)}
              </p>
              <ul className="mt-4 space-y-1.5 text-sm">
                {[1, 2].map((n) => (
                  <li key={n} className="flex items-start gap-2">
                    <Check size={15} className="mt-0.5 shrink-0 text-[var(--primary)]" />
                    {t(`landing.tier.${id}.point${n}`)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="py-12">
        <h2 className="pcs-display text-center text-2xl md:text-3xl">{t('landing.stepsTitle')}</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map((step) => (
            <div key={step.n} className="pcs-card p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-2)] text-sm font-black tabular-nums text-[var(--muted)]">
                {step.n}
              </span>
              <h3 className="mt-4 text-base font-bold">{t(step.title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{t(step.text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="relative my-10 overflow-hidden rounded-3xl">
        <div className="absolute inset-0">
          <AssetImage
            src={PHOTO_LIBRARY.celebration.src}
            alt={locale === 'ru' ? PHOTO_LIBRARY.celebration.alt : PHOTO_LIBRARY.celebration.altEn}
            className="h-full w-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background: 'color-mix(in srgb, var(--primary) 88%, transparent)',
            }}
          />
        </div>
        <div className="relative px-8 py-14 text-center text-[var(--primary-contrast)] md:px-16 md:py-20">
          <h2 className="pcs-display text-2xl md:text-3xl">{t('landing.ctaTitle')}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm opacity-90">{t('landing.ctaText')}</p>
          <Link
            href="/gallery"
            prefetch={false}
            className="pcs-btn pcs-btn--pill pcs-btn--on-primary mt-7"
          >
            {t('landing.start')} <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}
