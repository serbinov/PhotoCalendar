'use client';

import dynamic from 'next/dynamic';

const CreateWizardPage = dynamic(
  () => import('./CreateWizardPage').then((module) => module.CreateWizardPage),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--muted)]">
        …
      </div>
    ),
  },
);

export function GalleryPageClient() {
  return <CreateWizardPage />;
}
