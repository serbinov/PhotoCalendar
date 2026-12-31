'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { PageHero } from '@/components/ui/PageHero';
import { LANDING_PHOTOS } from '@/lib/landingPhotos';

export default function NotFound() {
  const { t } = useT();
  return (
    <PageHero
      title={t('error.notFound')}
      subtitle={t('error.notFoundHint')}
      photo={LANDING_PHOTOS.wallA3Portrait}
    >
      <Link
        prefetch={false}
        href="/gallery"
        className="pcs-btn pcs-btn--pill pcs-btn--hero pcs-btn--on-primary max-sm:w-full"
      >
        {t('landing.start')} <ArrowRight size={18} className="pcs-arrow" aria-hidden="true" />
      </Link>
      <Link
        prefetch={false}
        href="/"
        className="pcs-btn pcs-btn--pill pcs-btn--hero pcs-btn--on-dark max-sm:w-full"
      >
        {t('nav.home')}
      </Link>
    </PageHero>
  );
}
