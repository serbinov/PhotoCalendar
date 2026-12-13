'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { CustomSizeFields } from '@/components/create/CustomSizeFields';
import { useT } from '@/components/ui/I18nProvider';
import { FormatScene } from '@/components/marketing/FormatMockup';
import { CUSTOM_DEFAULTS, clampCustomSize, customProfileId } from '@/core/print/customProfile';
import { FORMAT_FAMILIES } from '@/core/print/formatCatalog';
import { buildCustomProfile } from '@/core/print/printProfiles';
import { PHOTO_LIBRARY } from '@/lib/photoLibrary';
import { cn } from '@/lib/utils';
import type { PrintFamily, SizeMm } from '@/types/print';

export function CustomSizeBanner() {
  const { t } = useT();
  const [family, setFamily] = useState<PrintFamily>('flip');
  const [sizes, setSizes] = useState<Record<PrintFamily, SizeMm>>({ ...CUSTOM_DEFAULTS });
  const size = sizes[family];
  const profile = buildCustomProfile(family, size);
  const edge = (mm: number) => `${mm} ${t('common.mm')}`;

  return (
    <div
      id="custom-size"
      className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm"
    >
      <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="p-6 sm:p-8">
          <span className="pcs-eyebrow">{t('format.customTitle')}</span>
          <h2 className="pcs-display mt-3 text-2xl md:text-3xl">{t('landing.customTitle')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
            {t('landing.customText')}
          </p>

          <div
            role="group"
            aria-label={t('landing.customFamily')}
            className="mt-5 flex flex-wrap gap-1.5 rounded-2xl bg-[var(--surface-2)] p-1.5"
          >
            {FORMAT_FAMILIES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={family === id}
                onClick={() => setFamily(id)}
                className={cn(
                  'min-h-11 min-w-[6.5rem] flex-1 rounded-xl px-3 py-2 text-sm font-extrabold transition',
                  family === id
                    ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm ring-1 ring-[var(--primary)]/30'
                    : 'text-[var(--muted)] hover:text-[var(--text)]',
                )}
              >
                {t(`typeName.${id}`)}
              </button>
            ))}
          </div>

          <div className="mt-5">
            <CustomSizeFields
              key={family}
              idPrefix="landing"
              family={family}
              size={size}
              onChange={(next) =>
                setSizes((current) => ({ ...current, [family]: clampCustomSize(family, next) }))
              }
            />
          </div>

          <Link
            prefetch={false}
            href={`/gallery/?format=${customProfileId(family, size)}`}
            data-testid="landing-custom-cta"
            className="pcs-btn pcs-btn--primary pcs-btn--pill mt-6"
          >
            {t('landing.customCta')} <ArrowRight size={16} />
          </Link>
        </div>

        <div className="relative min-h-[360px]" data-testid="landing-custom-preview">
          <FormatScene
            profile={profile}
            photo={PHOTO_LIBRARY.travel}
            dimensions={{ width: edge(size.w), height: edge(size.h) }}
            className="absolute inset-0"
          />
        </div>
      </div>
    </div>
  );
}
