'use client';

import Link from 'next/link';
import { ArrowRight, Camera, Printer, ShieldCheck, Sparkles } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { AssetImage } from '@/components/marketing/AssetImage';
import { PhotoCalendarMockup } from '@/components/marketing/PhotoCalendarMockup';
import { ThemeCalendarPreview } from '@/components/marketing/ThemeCalendarPreview';
import { findStyle } from '@/core/templates/styles';
import { PHOTO_LIBRARY, THEME_CARDS } from '@/lib/photoLibrary';

const FEATURES = [
  { icon: ShieldCheck, title: 'landing.localFirst', text: 'landing.localFirstText' },
  { icon: Sparkles, title: 'landing.auto', text: 'landing.autoText' },
  { icon: Printer, title: 'landing.print', text: 'landing.printText' },
] as const;

const STEPS = [
  { n: '01', title: 'landing.step1Title', text: 'landing.step1Text' },
  { n: '02', title: 'landing.step2Title', text: 'landing.step2Text' },
  { n: '03', title: 'landing.step3Title', text: 'landing.step3Text' },
] as const;

export function LandingPage() {
  const { t, locale } = useT();
  return (
    <div className="mx-auto w-full max-w-6xl px-4">
      {/* Hero */}
      <section className="grid gap-12 py-12 md:grid-cols-[1.02fr_0.98fr] md:items-center md:py-20">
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
          </div>
          <dl className="mt-9 flex max-w-md flex-wrap gap-x-8 gap-y-3">
            <div>
              <dt className="text-xl font-extrabold tabular-nums tracking-tight">
                {t('landing.statLocal')}
              </dt>
              <dd className="mt-0.5 text-xs text-[var(--muted)]">{t('landing.privacyNote')}</dd>
            </div>
          </dl>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="relative mx-auto w-[84%] rotate-[-2deg]">
            <div className="aspect-[4/5] w-full">
              <PhotoCalendarMockup
                photo={PHOTO_LIBRARY.family}
                month={4}
                year={2027}
                eager
                className="shadow-[var(--shadow-lift)]"
              />
            </div>
          </div>

          <div className="absolute -bottom-6 left-0 w-32 rotate-[5deg] sm:w-40">
            <div className="aspect-square w-full">
              <PhotoCalendarMockup
                photo={PHOTO_LIBRARY.pet}
                month={10}
                year={2027}
                variant="square"
                className="shadow-[var(--shadow)]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Themes */}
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

      {/* Steps */}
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

      {/* Features */}
      <section className="py-10">
        <h2 className="pcs-display text-2xl md:text-3xl">{t('landing.featuresTitle')}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="pcs-card p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-[var(--muted)]">
                <Icon size={19} />
              </span>
              <h3 className="mt-4 text-base font-bold">{t(title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{t(text)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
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
