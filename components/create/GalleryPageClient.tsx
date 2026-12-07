'use client';

import dynamic from 'next/dynamic';
import { useT } from '@/components/ui/I18nProvider';

function GalleryLoading() {
  const { t } = useT();
  return (
    <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--muted)]">
      {t('common.loading')}
    </div>
  );
}

const CreateWizardPage = dynamic(
  () => import('./CreateWizardPage').then((module) => module.CreateWizardPage),
  {
    ssr: false,
    loading: () => <GalleryLoading />,
  },
);

export function GalleryPageClient() {
  return <CreateWizardPage />;
}
