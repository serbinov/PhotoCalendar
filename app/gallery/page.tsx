import { Suspense } from 'react';
import { GalleryPageClient } from '@/components/create/GalleryPageClient';

export default function GalleryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--muted)]">
          …
        </div>
      }
    >
      <GalleryPageClient />
    </Suspense>
  );
}
