'use client';

import Link from 'next/link';
import { useT } from '@/components/ui/I18nProvider';

export default function NotFound() {
  const { t } = useT();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">{t('error.notFound')}</h1>
      <Link href="/" className="pcs-btn pcs-btn--primary mt-6">
        {t('nav.home')}
      </Link>
    </div>
  );
}
