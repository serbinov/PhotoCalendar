import { Suspense } from 'react';
import { CreateWizard } from '@/components/create/CreateWizard';

export default function GalleryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--muted)]">
          …
        </div>
      }
    >
      <CreateWizard />
    </Suspense>
  );
}
