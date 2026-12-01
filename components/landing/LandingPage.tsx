'use client';

import Link from 'next/link';
import { ArrowRight, Images, Printer, Sparkles, ShieldCheck } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';

const FEATURES = [
  { icon: ShieldCheck, title: 'landing.localFirst', text: 'landing.localFirstText' },
  { icon: Sparkles, title: 'landing.auto', text: 'landing.autoText' },
  { icon: Printer, title: 'landing.print', text: 'landing.printText' },
] as const;

const FAMILIES = [
  { title: 'landing.familyFlip', text: 'landing.familyFlipText' },
  { title: 'landing.familyDesk', text: 'landing.familyDeskText' },
  { title: 'landing.familyPoster', text: 'landing.familyPosterText' },
] as const;

export function LandingPage() {
  const { t } = useT();
  return (
    <div className="mx-auto w-full max-w-6xl px-4">
      <section className="grid gap-10 py-14 md:grid-cols-[1.1fr_0.9fr] md:items-center md:py-20">
        <div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-3 py-1 text-xs text-[var(--muted)]">
            <Sparkles size={13} /> 2027 · RU / EN · local-first
          </p>
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t('landing.heroTitle')}</h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-[var(--muted)]">
            {t('landing.heroSubtitle')}
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/gallery" className="pcs-btn pcs-btn--primary">
              {t('landing.start')} <ArrowRight size={16} />
            </Link>
            <Link href="/gallery" className="pcs-btn">
              <Images size={16} /> {t('landing.browseGallery')}
            </Link>
          </div>
        </div>
        <div className="relative">
          <div
            aria-hidden
            className="pcs-card relative aspect-[4/5] overflow-hidden"
            style={{ background: 'linear-gradient(160deg, #fef3c7, #fde68a 40%, #fbcfe8)' }}
          >
            <div className="absolute inset-x-6 top-8 text-center">
              <div className="text-6xl font-black tracking-tight text-[#1f2937]">2027</div>
              <div className="mt-1 text-sm font-semibold uppercase tracking-[0.3em] text-[#1f2937]/70">
                {t('app.name')}
              </div>
            </div>
            <div className="absolute inset-x-6 bottom-6 grid grid-cols-3 gap-2">
              {['#f59e0b', '#ef4444', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899'].map((color) => (
                <div key={color} className="h-14 rounded-lg" style={{ background: color, opacity: 0.75 }} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-10">
        <h2 className="text-2xl font-semibold">{t('landing.featuresTitle')}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="pcs-card p-5">
              <Icon size={20} className="text-[var(--primary)]" />
              <h3 className="mt-3 text-base font-semibold">{t(title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{t(text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="py-10">
        <h2 className="text-2xl font-semibold">{t('landing.familiesTitle')}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {FAMILIES.map(({ title, text }) => (
            <div key={title} className="pcs-card p-5">
              <h3 className="text-base font-semibold">{t(title)}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{t(text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="my-10 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <h2 className="text-2xl font-semibold">{t('landing.ctaTitle')}</h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--muted)]">{t('landing.ctaText')}</p>
        <Link href="/gallery" className="pcs-btn pcs-btn--primary mt-6">
          {t('landing.start')} <ArrowRight size={16} />
        </Link>
      </section>
    </div>
  );
}
