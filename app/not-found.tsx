'use client';

import Link from 'next/link';
import { Compass } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';

export default function NotFound() {
  const { t } = useT();
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
      <span
        aria-hidden
        className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--surface-2)] text-[var(--primary)]"
      >
        <Compass size={28} />
      </span>
      <p className="mt-4 text-5xl font-black tracking-tight text-[var(--muted)]">404</p>
      <h1 className="mt-2 text-2xl font-semibold">{t('error.notFound')}</h1>
      <p className="mt-2 max-w-sm text-sm text-[var(--muted)]">{t('error.notFoundHint')}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Link href="/" className="pcs-btn">
          {t('nav.home')}
        </Link>
        <Link href="/gallery" className="pcs-btn pcs-btn--primary">
          {t('landing.start')}
        </Link>
        <Link href="/projects" className="pcs-btn pcs-btn--ghost">
          {t('nav.projects')}
        </Link>
      </div>
    </div>
  );
}
