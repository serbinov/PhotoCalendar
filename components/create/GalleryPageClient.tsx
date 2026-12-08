'use client';

import dynamic from 'next/dynamic';
import { useT } from '@/components/ui/I18nProvider';
import { assetPath } from '@/lib/asset';

function GalleryLoading() {
  const { t } = useT();
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center text-sm text-[var(--muted)]">
      {t('common.loading')}
    </div>
  );
}

function loadWizardPage() {
  return import('./CreateWizardPage');
}

/**
 * Start fetching the wizard chunk while the shell hydrates and warm the first
 * preview image, so step 1 does not wait for a second round trip.
 */
if (typeof window !== 'undefined') {
  void loadWizardPage().catch(() => undefined);
}

const CreateWizardPage = dynamic(() => loadWizardPage().then((module) => module.CreateWizardPage), {
  ssr: false,
  loading: () => <GalleryLoading />,
});

export function GalleryPageClient() {
  return (
    <>
      <link rel="preload" as="image" href={assetPath('/photos/thumbs/family.webp')} />
      <CreateWizardPage />
    </>
  );
}
