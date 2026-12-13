'use client';

import { ArrowRight, Check, Ruler } from 'lucide-react';
import { useState } from 'react';
import { useT } from '@/components/ui/I18nProvider';
import { FormatScene } from '@/components/marketing/FormatMockup';
import { CUSTOM_DEFAULTS, isCustomProfileId } from '@/core/print/customProfile';
import { formatLabel } from '@/core/print/formats';
import { mediaSize } from '@/core/print/printProfiles';
import type { StyleDef } from '@/core/templates/styles';
import { cn } from '@/lib/utils';
import type { ProjectDoc } from '@/types';
import type { PrintFamily, PrintProfile, SizeMm } from '@/types/print';
import { CustomSizeFields } from './CustomSizeFields';
import { PageThumb } from './PageThumb';

const SCENE_REFERENCE_MM: Record<PrintFamily, number> = { flip: 330, desk: 240, poster: 1250 };

export interface FormatOption {
  profile: PrintProfile;
  doc: ProjectDoc;
  pageIndex: number;
}

export interface FormatPreview {
  doc: ProjectDoc;
  coverIndex: number;
  monthIndex: number;
}

export interface FormatStepProps {
  categories: PrintFamily[];
  optionsByCategory: Record<PrintFamily, FormatOption[]>;
  category: PrintFamily | null;
  profile: PrintProfile | null;
  preview: FormatPreview | null;
  styles: StyleDef[];
  styleId: string;
  onCategory: (category: PrintFamily) => void;
  onProfile: (profile: PrintProfile) => void;
  onCustom: (category: PrintFamily, size: SizeMm) => void;
  onStyle: (style: StyleDef) => void;
  onNext: () => void;
}

export function FormatStep({
  categories,
  optionsByCategory,
  category,
  profile,
  preview,
  styles,
  styleId,
  onCategory,
  onProfile,
  onCustom,
  onStyle,
  onNext,
}: FormatStepProps) {
  const { t } = useT();
  const [sheet, setSheet] = useState<'cover' | 'month'>('cover');
  const isCustom = profile ? isCustomProfileId(profile.id) : false;
  const options = category ? optionsByCategory[category] : [];

  const mm = (size: SizeMm) => `${size.w} × ${size.h} ${t('common.mm')}`;

  const hasMonth = Boolean(preview && preview.monthIndex >= 0 && category !== 'poster');
  const pageIndex = preview
    ? sheet === 'month' && hasMonth
      ? preview.monthIndex
      : Math.max(0, preview.coverIndex)
    : 0;
  const trim = profile?.pageTrimMm;

  return (
    <section aria-labelledby="create-type-size">
      <div className="min-w-0">
        <h2 id="create-type-size" className="pcs-display text-2xl md:text-3xl">
          {t('create.typeSizeTitle')}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">{t('format.subtitle')}</p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
        <div className="min-w-0 space-y-5">
          <div
            role="group"
            aria-label={t('create.typeTitle')}
            className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--surface-2)] p-1.5"
          >
            {categories.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={category === id}
                data-testid={`format-category-${id}`}
                onClick={() => onCategory(id)}
                className={cn(
                  'rounded-xl px-2 py-2.5 text-center transition',
                  category === id
                    ? 'bg-[var(--surface)] text-[var(--primary)] shadow-sm ring-1 ring-[var(--primary)]/30'
                    : 'text-[var(--muted)] hover:text-[var(--text)]',
                )}
              >
                <span className="block text-sm font-extrabold">{t(`typeName.${id}`)}</span>
                <span className="mt-0.5 hidden text-[11px] font-medium leading-tight sm:block">
                  {t(`format.short.${id}`)}
                </span>
              </button>
            ))}
          </div>

          {category ? (
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              {t(`typeBlurb.${category}`)}
            </p>
          ) : null}

          <div role="group" aria-label={t('create.sizeTitle')} className="space-y-2.5">
            {options.map(({ profile: item, doc, pageIndex: thumbIndex }, index) => {
              const selected = profile?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onProfile(item)}
                  aria-pressed={selected}
                  className={cn(
                    'flex w-full items-center gap-4 rounded-2xl border p-3 text-left transition',
                    selected
                      ? 'border-[var(--primary)] bg-[var(--primary)]/8 ring-1 ring-[var(--primary)]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)]/50 hover:shadow-sm',
                  )}
                >
                  <span className="relative block h-20 w-24 shrink-0 overflow-hidden rounded-xl">
                    <FormatScene
                      profile={item}
                      referenceMm={SCENE_REFERENCE_MM[item.family]}
                      minFill={0.7}
                      className="absolute inset-0"
                      face={
                        <PageThumb
                          doc={doc}
                          pageIndex={thumbIndex}
                          widthPx={160}
                          className="h-full w-full rounded-none"
                        />
                      }
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold">{t(item.nameKey)}</span>
                      {index === 0 ? (
                        <span className="rounded-full bg-[var(--primary)]/12 px-2 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                          {t('format.popular')}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm tabular-nums text-[var(--muted)]">
                      {mm(item.pageTrimMm)}
                    </span>
                  </span>
                  {selected ? <Check size={20} className="shrink-0 text-[var(--primary)]" /> : null}
                </button>
              );
            })}

            {category ? (
              <div
                className={cn(
                  'rounded-2xl border-2 border-dashed p-3 transition',
                  isCustom
                    ? 'border-[var(--primary)] bg-[var(--primary)]/8'
                    : 'border-[var(--border)] bg-[var(--surface)]',
                )}
              >
                <button
                  type="button"
                  data-testid="format-custom"
                  aria-pressed={isCustom}
                  onClick={() =>
                    onCustom(category, profile?.pageTrimMm ?? CUSTOM_DEFAULTS[category])
                  }
                  className="flex w-full items-center gap-4 text-left"
                >
                  <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--primary)]">
                    <Ruler size={30} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-bold">{t('format.customTitle')}</span>
                    <span className="mt-0.5 block text-sm text-[var(--muted)]">
                      {t('format.customHint')}
                    </span>
                  </span>
                  {isCustom ? <Check size={20} className="shrink-0 text-[var(--primary)]" /> : null}
                </button>
                {isCustom && profile ? (
                  <div className="mt-4 border-t border-[var(--border)] pt-4">
                    <CustomSizeFields
                      idPrefix="format"
                      family={category}
                      size={profile.pageTrimMm}
                      onChange={(size) => onCustom(category, size)}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 lg:sticky lg:top-20">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="pcs-label">{t('format.sheetTitle')}</h3>
              {hasMonth ? (
                <div
                  role="group"
                  aria-label={t('format.sheetTitle')}
                  className="flex rounded-full bg-[var(--surface)] p-0.5 text-xs font-bold ring-1 ring-[var(--border)]"
                >
                  {(['cover', 'month'] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={sheet === id}
                      onClick={() => setSheet(id)}
                      className={cn(
                        'rounded-full px-3 py-1 transition',
                        sheet === id
                          ? 'bg-[var(--primary)] text-[var(--primary-contrast)]'
                          : 'text-[var(--muted)]',
                      )}
                    >
                      {t(`format.sheet.${id}`)}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div
              className="relative mt-4 h-[clamp(320px,52vh,470px)] overflow-hidden rounded-2xl"
              data-testid="format-preview"
            >
              {trim && preview && profile ? (
                <FormatScene
                  profile={profile}
                  referenceMm={Math.max(
                    SCENE_REFERENCE_MM[profile.family],
                    profile.pageTrimMm.w,
                    profile.pageTrimMm.h,
                  )}
                  minFill={0.55}
                  dimensions={{
                    width: `${trim.w} ${t('common.mm')}`,
                    height: `${trim.h} ${t('common.mm')}`,
                  }}
                  className="absolute inset-0"
                  face={
                    <PageThumb
                      doc={preview.doc}
                      pageIndex={pageIndex}
                      widthPx={620}
                      className="h-full w-full rounded-none"
                    />
                  }
                />
              ) : null}
            </div>

            {profile ? (
              <div
                data-testid="format-facts"
                className="mt-4 rounded-2xl bg-[var(--surface)] p-3 text-xs"
              >
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <div>
                    <dt className="text-[var(--muted)]">{t('format.trim')}</dt>
                    <dd className="mt-0.5 text-sm font-bold tabular-nums">
                      {mm(profile.pageTrimMm)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--muted)]">{t('format.pdfSheet')}</dt>
                    <dd className="mt-0.5 text-sm font-bold tabular-nums">
                      {formatLabel(mediaSize(profile))} {t('common.mm')}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-[var(--muted)]">
                  {t('create.printMarginsShort', { bleed: profile.bleedMm, safe: profile.safeMm })}
                  {profile.bindingEdgeMm
                    ? ` · ${t(profile.construction === 'desk-tent' ? 'create.printSpring' : 'create.printSpine')} ${profile.bindingEdgeMm} ${t('common.mm')}`
                    : ''}
                  {profile.construction === 'desk-tent' && profile.productMm
                    ? ` · ${t('create.printStand')} ${formatLabel({ w: profile.productMm.w, h: profile.productMm.h })}×${profile.productMm.d} ${t('common.mm')}`
                    : ''}
                </p>
              </div>
            ) : null}

            <div className="mt-4">
              <p className="pcs-label">{t('format.lookTitle')}</p>
              <div
                role="group"
                aria-label={t('format.lookTitle')}
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {styles.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={styleId === item.id}
                    onClick={() => onStyle(item)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition',
                      styleId === item.id
                        ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]',
                    )}
                  >
                    <span
                      aria-hidden
                      className="h-3 w-3 rounded-full ring-1 ring-black/10"
                      style={{ background: item.palette.accent }}
                    />
                    {t(item.nameKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 flex justify-end border-t border-[var(--border)] pt-5">
        <button
          type="button"
          className="pcs-btn pcs-btn--primary px-6"
          onClick={onNext}
          disabled={!profile}
        >
          {t('create.next')} <ArrowRight size={15} />
        </button>
      </div>
    </section>
  );
}
