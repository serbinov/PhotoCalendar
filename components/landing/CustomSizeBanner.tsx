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
    <section id="custom-size" className="scroll-mt-20 bg-[var(--surface-2)] py-20 lg:py-28">
      <div className="pcs-wrap grid gap-12 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-5">
          <span className="pcs-eyebrow">{t('format.customTitle')}</span>
          <h2 className="pcs-display pcs-h2 mt-4">{t('landing.customTitle')}</h2>
          <p className="pcs-lead mt-4">{t('landing.customText')}</p>

          <div
            role="group"
            aria-label={t('landing.customFamily')}
            className="mt-8 flex flex-wrap gap-1.5 rounded-full bg-[var(--bg)] p-1.5 ring-1 ring-[var(--hairline)]"
          >
            {FORMAT_FAMILIES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={family === id}
                onClick={() => setFamily(id)}
                className={cn(
                  'min-h-11 min-w-[6.5rem] flex-1 rounded-full px-3 py-2 text-[0.9375rem] font-semibold transition',
                  family === id
                    ? 'bg-[var(--text)] text-[var(--bg)]'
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
            {t('landing.customCta')} <ArrowRight size={16} className="pcs-arrow" />
          </Link>
        </div>

        <div
          className="relative min-h-[380px] lg:col-span-6 lg:col-start-7 lg:min-h-[480px]"
          data-testid="landing-custom-preview"
        >
          <FormatScene
            profile={profile}
            photo={PHOTO_LIBRARY.travel}
            dimensions={{ width: edge(size.w), height: edge(size.h) }}
            backdrop={false}
            className="absolute inset-0"
          />
        </div>
      </div>
    </section>
  );
}
