/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileDown,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Page, PhotoRef, ProjectDoc } from '@/types';
import type { PrintFamily, PrintProfile } from '@/types/print';
import { useT } from '@/components/ui/I18nProvider';
import { CALENDAR_STYLES, findStyle, photoSlotCount, type StyleDef } from '@/core/templates/styles';
import { PRINT_PROFILES, getProfile } from '@/core/print/printProfiles';
import { formatLabel } from '@/core/print/formats';
import { createDraftProject } from '@/components/editor/draftProject';
import { exportDocumentPdf } from '@/core/export/exportDocument';
import { renderPageToBlob } from '@/core/export/renderPages';
import { photoManager } from '@/core/photos/photoManager';
import { importDemoPhotos } from '@/lib/demoPhotos';
import { analyzePhotos } from '@/lib/analyzePhotos';
import {
  withFocus,
  type FocusPoint,
  type PhotoAnalysis,
} from '@/core/photo-analysis/photoAnalyzer';
import { generateLayoutVariants } from '@/core/layout/layoutOptimizer';
import { composeVariantPages } from '@/core/layout/pageComposer';
import type { LayoutVariant } from '@/core/layout/templateTypes';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { loadPhotoImage } from '@/lib/photoImages';
import { flags } from '@/lib/flags';
import { cn, uid } from '@/lib/utils';
import { MockupSvg } from '@/components/print/MockupSvg';
import { ScaleMockup } from './ScaleMockup';
import { SlotBoard } from './SlotBoard';
import { PageThumb } from './PageThumb';
import { PhotoManager } from './PhotoManager';

const DRAFT_KEY = 'pcs.activeProject';

const DEMO_SOURCES = [
  '/photos/family.jpg',
  '/photos/travel.jpg',
  '/photos/pet.jpg',
  '/photos/minimal.jpg',
  '/photos/celebration.jpg',
  '/photos/art.jpg',
  '/photos/planner.jpg',
] as const;

type TypeId = 'flip' | 'desk' | 'poster';

interface TypeDef {
  id: TypeId;
  family: PrintFamily;
  mockup: 'wall-rigel' | 'base-ribbon' | 'poster';
  profileIds: string[];
}

const FLIP_WALL = [
  'flip-a6-portrait-wall',
  'flip-a5-portrait-wall',
  'flip-a4-portrait-wall',
  'flip-a4-landscape-wall',
  'flip-a3-portrait-wall',
];

const TYPES: TypeDef[] = [
  { id: 'flip', family: 'flip', mockup: 'wall-rigel', profileIds: FLIP_WALL },
  {
    id: 'desk',
    family: 'desk',
    mockup: 'base-ribbon',
    profileIds: ['flip-desk-house-210x135', 'flip-slim-desk-297x102', 'pyramid-base-ribbon'],
  },
  {
    id: 'poster',
    family: 'poster',
    mockup: 'poster',
    profileIds: ['poster-a3-year', 'poster-a2-year'],
  },
];

const STEPS = [
  { n: 1, key: 'create.stepType' },
  { n: 2, key: 'create.stepSize' },
  { n: 3, key: 'create.stepStyle' },
  { n: 4, key: 'create.stepPhotos' },
  { n: 5, key: 'create.stepVariants' },
  { n: 6, key: 'create.stepPreview' },
] as const;

const DEFAULT_PROFILE = 'flip-a4-portrait-wall';

interface BirthdayDraft {
  id: string;
  person: string;
  month: number;
  day: number;
}

interface CaptionDraft {
  id: string;
  text: string;
  month: number;
}

function profilesFor(type: TypeId | null): PrintProfile[] {
  const def = TYPES.find((item) => item.id === type);
  if (!def) return [];
  return def.profileIds
    .map((id) => PRINT_PROFILES.find((profile) => profile.id === id))
    .filter((profile): profile is PrintProfile => Boolean(profile));
}

function downloadFile(name: string, bytes: Uint8Array, mime: string): void {
  const blob = new Blob([bytes.slice().buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pageLabel(page: Page, locale: 'ru' | 'en', t: (key: string) => string): string {
  if (page.role === 'month') return monthNameCapitalized(page.month ?? 0, locale);
  if (page.role === 'cover') return t('create.cover');
  if (page.role === 'final') return t('create.final');
  if (page.role === 'poster') return t('create.poster');
  if (page.role === 'base') return t('create.base');
  if (page.role === 'ribbon') return monthNameCapitalized(page.month ?? 0, locale);
  return t('create.page');
}

function PageCanvas({
  doc,
  pageIndex,
  locale,
}: {
  doc: ProjectDoc;
  pageIndex: number;
  locale: 'ru' | 'en';
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const page = doc.pages[pageIndex];
    if (!page) return;
    let cancelled = false;
    let created: string | null = null;
    const run = async () => {
      try {
        const profile = getProfile(doc.printProfileId);
        const rendered = await renderPageToBlob(page, profile, doc.calendar.year, locale, {
          dpi: 72,
          loadImage: loadPhotoImage,
        });
        if (cancelled) return;
        created = URL.createObjectURL(rendered.blob);
        setUrl(created);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [doc, pageIndex, locale]);

  return (
    <div className="relative flex min-h-[320px] items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
      {url ? (
        <img
          src={url}
          alt=""
          data-testid="page-preview"
          className="max-h-[62vh] w-auto rounded-lg shadow-[var(--shadow)]"
        />
      ) : (
        <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
          {loading ? <Loader2 size={16} className="animate-spin" /> : null}
        </div>
      )}
      {loading && url ? (
        <Loader2 size={18} className="absolute right-4 top-4 animate-spin text-[var(--muted)]" />
      ) : null}
    </div>
  );
}

export function CreateWizard() {
  const { t, locale } = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStyle = searchParams?.get('style') ?? '';
  const initialHasStyle = CALENDAR_STYLES.some((style) => style.id === initialStyle);

  const [step, setStep] = useState<number>(initialHasStyle ? 3 : 1);
  const [typeId, setTypeId] = useState<TypeId | null>(initialHasStyle ? 'flip' : null);
  const [profileId, setProfileId] = useState<string | null>(
    initialHasStyle ? DEFAULT_PROFILE : null,
  );
  const [styleId, setStyleId] = useState<string>(initialHasStyle ? initialStyle : '');
  const [photos, setPhotos] = useState<PhotoRef[]>([]);
  const [photoSource, setPhotoSource] = useState<'demo' | 'own'>('demo');
  const [title, setTitle] = useState('');
  const [birthdays, setBirthdays] = useState<BirthdayDraft[]>([]);
  const [captions, setCaptions] = useState<CaptionDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [draftId] = useState(() => uid('project'));
  const [banner, setBanner] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [focusById, setFocusById] = useState<Record<string, FocusPoint>>({});
  const [analyses, setAnalyses] = useState<PhotoAnalysis[] | null>(null);
  const [variantSeed, setVariantSeed] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const demoImportStarted = useRef(false);
  const ownChosenRef = useRef(false);

  const profile = profileId ? getProfile(profileId) : null;
  const ribbonProfile = profile
    ? profile.components.some((component) => component.kind === 'ribbon')
    : false;
  const engineSupported = profile
    ? !profile.components.some((component) => component.kind === 'poster')
    : false;
  const typeProfiles = useMemo(() => profilesFor(typeId), [typeId]);
  const style = styleId ? findStyle(styleId) : null;
  const slots = profile ? photoSlotCount(profile) : 0;
  const slotHint =
    slots === 13
      ? t('create.slotsMonthsCover', { count: slots })
      : slots === 12
        ? t('create.slotsMonths', { count: slots })
        : t('create.slotHint', { count: slots });
  const monthOptions = useMemo(
    () => Array.from({ length: 12 }, (_, month) => monthNameCapitalized(month, locale)),
    [locale],
  );

  const draftEvents = useMemo(
    () =>
      birthdays
        .filter((item) => item.person.trim())
        .map((item) => ({
          id: item.id,
          kind: 'birthday' as const,
          person: item.person.trim(),
          date: { month: item.month, day: item.day },
          repeatYearly: true,
          display: 'label' as const,
          icon: 'cake',
        })),
    [birthdays],
  );
  const draftCaptions = useMemo(
    () =>
      captions
        .filter((item) => item.text.trim())
        .map((item) => ({ text: item.text.trim(), month: item.month })),
    [captions],
  );

  const doc = useMemo(() => {
    if (!profileId || !styleId) return null;
    return {
      ...createDraftProject({
        profile: getProfile(profileId),
        year: 2027,
        firstMonth: 0,
        weekStartsOn: 1,
        locale,
        auto: false,
        photos,
        title: title.trim() || undefined,
        styleId,
        events: draftEvents,
        captions: draftCaptions,
      }),
      id: draftId,
    };
  }, [profileId, styleId, locale, photos, title, draftId, draftEvents, draftCaptions]);

  const styleDocs = useMemo(() => {
    if (!profileId || step !== 3) return [];
    const previewProfile = getProfile(profileId);
    return CALENDAR_STYLES.map((item) => {
      const built: ProjectDoc = {
        ...createDraftProject({
          profile: previewProfile,
          year: 2027,
          firstMonth: 0,
          weekStartsOn: 1,
          locale,
          auto: false,
          photos,
          title: title.trim() || undefined,
          styleId: item.id,
          events: draftEvents,
          captions: draftCaptions,
        }),
        id: `preview-${draftId}-${item.id}`,
      };
      const monthIndex = built.pages.findIndex(
        (page) => page.role === 'month' || page.role === 'ribbon' || page.role === 'poster',
      );
      return { style: item, doc: built, pageIndex: monthIndex < 0 ? 0 : monthIndex };
    });
  }, [profileId, locale, photos, title, draftId, draftEvents, draftCaptions, step]);

  useEffect(() => {
    if (step !== 5 || analyses || !photos.length) return;
    let cancelled = false;
    void analyzePhotos(photos).then((result) => {
      if (!cancelled) setAnalyses(result);
    });
    return () => {
      cancelled = true;
    };
  }, [step, analyses, photos]);

  const variants = useMemo<LayoutVariant[]>(() => {
    if (!profile || !analyses || !engineSupported) return [];
    const focused = analyses.map((analysis) =>
      focusById[analysis.id] ? withFocus(analysis, focusById[analysis.id]!) : analysis,
    );
    return generateLayoutVariants({
      analyses: focused,
      profile,
      firstMonth: 0,
      seed: variantSeed,
      top: 4,
    });
  }, [profile, analyses, engineSupported, focusById, variantSeed]);

  const variantDocs = useMemo(() => {
    if (!profile || !style) return [] as Array<{ variant: LayoutVariant; doc: ProjectDoc }>;
    const base = createDraftProject({
      profile,
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale,
      auto: false,
      photos,
      title: title.trim() || undefined,
      styleId: style.id,
      events: draftEvents,
      captions: draftCaptions,
    });
    return variants.map((variant) => ({
      variant,
      doc: {
        ...base,
        id: `variant-${draftId}-${variant.id}`,
        pages: composeVariantPages({
          candidate: variant.candidate,
          profile,
          styleId: style.id,
          year: 2027,
          firstMonth: 0,
          weekStartsOn: 1,
          locale,
          photos,
          title: title.trim() || undefined,
          events: draftEvents,
          captions: draftCaptions,
        }),
      } as ProjectDoc,
    }));
  }, [variants, profile, style, locale, photos, title, draftId, draftEvents, draftCaptions]);

  const selectedVariantEntry =
    variantDocs.find((entry) => entry.variant.id === selectedVariantId) ?? variantDocs[0] ?? null;
  const previewDoc: ProjectDoc | null = selectedVariantEntry?.doc ?? doc;

  useEffect(() => {
    if (step < 3 || step > 5) return;
    if (photos.length || photoSource === 'own' || demoImportStarted.current) return;
    demoImportStarted.current = true;
    void importDemoPhotos(DEMO_SOURCES).then((added) => {
      if (ownChosenRef.current) return;
      if (added.length) setPhotos((current) => (current.length ? current : added));
      setDemoLoaded(true);
    });
  }, [step, photos.length, photoSource]);

  useEffect(() => {
    if (step !== 6 || !previewDoc) return;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${previewDoc.id}`, JSON.stringify(previewDoc));
    } catch {
      /* storage may be unavailable */
    }
  }, [step, previewDoc]);

  const chooseType = (next: TypeId) => {
    setTypeId(next);
    setProfileId(null);
    setStyleId('');
    setStep(2);
    setBanner(null);
  };

  const chooseProfile = (next: PrintProfile) => {
    setProfileId(next.id);
    setStep(3);
  };

  const chooseStyle = (next: StyleDef) => {
    setStyleId(next.id);
    setSelectedVariantId(null);
    setAnalyses(null);
    setStep(4);
  };

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const result = await photoManager.importFiles(Array.from(files));
      if (result.added.length) {
        if (photoSource === 'demo') {
          ownChosenRef.current = true;
          for (const demo of photos) void photoManager.removePhoto(demo.id);
          setPhotos(result.added);
          setPhotoSource('own');
        } else {
          setPhotos((current) => [...current, ...result.added]);
        }
        setAnalyses(null);
        setSelectedVariantId(null);
        setBanner(null);
      } else {
        setBanner(t('create.failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = (id: string) => {
    setPhotos((current) => current.filter((photo) => photo.id !== id));
    setAnalyses(null);
    setSelectedVariantId(null);
    void photoManager.removePhoto(id);
  };

  const addBirthday = () => {
    setBirthdays((current) => [...current, { id: uid('bday'), person: '', month: 0, day: 1 }]);
  };

  const updateBirthday = (id: string, patch: Partial<BirthdayDraft>) => {
    setBirthdays((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeBirthday = (id: string) => {
    setBirthdays((current) => current.filter((item) => item.id !== id));
  };

  const addCaption = () => {
    setCaptions((current) => [...current, { id: uid('caption'), text: '', month: 0 }]);
  };

  const updateCaption = (id: string, patch: Partial<CaptionDraft>) => {
    setCaptions((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeCaption = (id: string) => {
    setCaptions((current) => current.filter((item) => item.id !== id));
  };

  const restart = () => {
    setStep(1);
    setTypeId(null);
    setProfileId(null);
    setStyleId('');
    setTitle('');
    setBanner(null);
    setAnalyses(null);
    setFocusById({});
    setSelectedVariantId(null);
  };

  const onExport = async () => {
    if (!previewDoc) return;
    setBusy(true);
    setBanner(t('create.exporting', { done: 0, total: previewDoc.pages.length }));
    try {
      const dpi = flags.paymentsEnabled ? 300 : 96;
      const result = await exportDocumentPdf(previewDoc, {
        dpi,
        withCropMarks: true,
        loadImage: loadPhotoImage,
      });
      downloadFile('photo-calendar-2027.pdf', result.bytes, 'application/pdf');
      setBanner(t('create.exported'));
    } catch {
      setBanner(t('create.failed'));
    } finally {
      setBusy(false);
    }
  };

  const onEdit = () => {
    if (!previewDoc) return;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${previewDoc.id}`, JSON.stringify(previewDoc));
    } catch {
      /* storage may be unavailable */
    }
    router.push(`/editor/new/?project=${previewDoc.id}`);
  };

  const canVisit = (target: number): boolean => {
    if (target === 1) return true;
    if (target === 2) return Boolean(typeId);
    if (target === 3) return Boolean(profile);
    if (target === 4) return Boolean(profile && style && slots > 0);
    if (target === 5) {
      return Boolean(profile && style && photos.length && engineSupported);
    }
    return Boolean(previewDoc);
  };

  const goTo = (target: number) => {
    if (!canVisit(target)) return;
    if (target === 6) setPageIndex(0);
    setStep(target);
  };

  const nextFromPhotos = () => {
    setPageIndex(0);
    setStep(engineSupported ? 5 : 6);
  };

  const totalPages = previewDoc?.pages.length ?? 0;
  const currentPage = previewDoc?.pages[Math.min(pageIndex, Math.max(0, totalPages - 1))];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <header className="mb-6">
        <p className="pcs-eyebrow">
          <Sparkles size={13} /> 2027 · {t('create.stepOf', { step })}
        </p>
        <h1 className="pcs-display mt-3 text-3xl md:text-4xl">{t('create.title')}</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">{t('create.subtitle')}</p>
      </header>

      <nav aria-label={t('create.title')} className="mb-7">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((item) => {
            const reachable = canVisit(item.n);
            const active = step === item.n;
            const done = step > item.n;
            return (
              <li key={item.n}>
                <button
                  type="button"
                  disabled={!reachable}
                  onClick={() => goTo(item.n)}
                  aria-current={active ? 'step' : undefined}
                  className={cn(
                    'pcs-btn pcs-btn--pill px-3 text-sm',
                    active && 'pcs-btn--primary',
                    !active && 'pcs-btn--ghost',
                    !reachable && 'cursor-not-allowed opacity-45',
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums',
                      active ? 'bg-white/20' : 'bg-[var(--surface-2)]',
                    )}
                  >
                    {done ? <Check size={12} /> : item.n}
                  </span>
                  {t(item.key)}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {step === 1 ? (
        <section aria-labelledby="create-type">
          <h2 id="create-type" className="pcs-display text-2xl">
            {t('create.typeTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{t('create.typeSubtitle')}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {TYPES.map((type) => (
              <button
                key={type.id}
                type="button"
                onClick={() => chooseType(type.id)}
                className={cn(
                  'pcs-card pcs-card--interactive flex flex-col items-start p-5 text-left',
                  typeId === type.id && 'border-[var(--primary)]',
                )}
              >
                <MockupSvg
                  kind={type.mockup}
                  family={type.family}
                  className="mb-4 h-32 w-full text-[var(--text)]"
                />
                <span className="text-base font-bold">{t(`typeName.${type.id}`)}</span>
                <span className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                  {t(`typeBlurb.${type.id}`)}
                </span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)]">
                  {t('create.next')} <ArrowRight size={13} />
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section aria-labelledby="create-size">
          <h2 id="create-size" className="pcs-display text-2xl">
            {t('create.sizeTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {t('create.sizeSubtitle', { type: typeId ? t(`typeName.${typeId}`) : '' })}
          </p>
          <p className="mt-2 text-xs text-[var(--muted)]">
            <span aria-hidden>☕</span> {t('create.mugHint')}
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {typeProfiles.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => chooseProfile(item)}
                className={cn(
                  'pcs-card pcs-card--interactive flex items-center gap-4 p-4 text-left',
                  profileId === item.id && 'border-[var(--primary)]',
                )}
              >
                <div className="h-24 w-28 shrink-0 rounded-xl bg-[var(--surface-2)] p-1.5 text-[var(--text)]">
                  <ScaleMockup page={item.pageTrimMm} family={item.family} />
                </div>
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{t(item.nameKey)}</span>
                  <span className="mt-0.5 block text-xs text-[var(--muted)]">
                    {formatLabel(item.pageTrimMm)} {t('common.mm')}
                    {item.paperWeightGsm
                      ? ` · ${item.paperWeightGsm[0]}–${item.paperWeightGsm[1]} ${t('create.gsm')}`
                      : ''}
                  </span>
                  <span className="mt-1 block text-xs text-[var(--muted)]">{t('create.mug')}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-6">
            <button type="button" className="pcs-btn" onClick={() => setStep(1)}>
              <ArrowLeft size={15} /> {t('create.back')}
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <section aria-labelledby="create-style">
          <h2 id="create-style" className="pcs-display text-2xl">
            {t('create.styleTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{t('create.styleSubtitle')}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {styleDocs.map(({ style: item, doc: previewDoc, pageIndex: previewIndex }) => (
              <button
                key={item.id}
                type="button"
                onClick={() => chooseStyle(item)}
                className={cn(
                  'group text-left',
                  styleId === item.id && 'rounded-2xl outline outline-2 outline-[var(--primary)]',
                )}
              >
                <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)]">
                  <PageThumb
                    doc={previewDoc}
                    pageIndex={previewIndex}
                    widthPx={440}
                    className="rounded-none"
                  />
                </div>
                <span className="mt-2 flex items-center gap-1.5 text-sm font-bold">
                  <span aria-hidden>{item.emoji}</span>
                  {t(item.nameKey)}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">
                  {t(item.blurbKey)}
                </span>
                {profile ? (
                  <span className="mt-1 block text-[11px] text-[var(--muted)]">
                    {formatLabel(profile.pageTrimMm)} {t('common.mm')} ·{' '}
                    {typeId ? t(`typeName.${typeId}`) : ''}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" className="pcs-btn" onClick={() => setStep(2)}>
              <ArrowLeft size={15} /> {t('create.back')}
            </button>
          </div>
        </section>
      ) : null}

      {step === 4 ? (
        <section aria-labelledby="create-photos">
          <h2 id="create-photos" className="pcs-display text-2xl">
            {t('create.photosTitle')}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">{t('create.photosSubtitle')}</p>

          <div className="mt-5 space-y-4">
            <div className="pcs-card p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="pcs-badge">
                  {photoSource === 'demo' ? t('create.demo') : t('create.own')}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {!photos.length && photoSource === 'demo' && !demoLoaded
                    ? t('create.loadingDemo')
                    : t('create.photoCount', { count: photos.length })}
                </span>
                <button
                  type="button"
                  className="pcs-btn ml-auto text-sm"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  <Upload size={15} /> {t('create.addPhotos')}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    void onUpload(event.target.files);
                    event.target.value = '';
                  }}
                />
              </div>

              <PhotoManager
                photos={photos}
                focusById={focusById}
                focusHint={t('create.focusHint')}
                removeLabel={t('create.removePhoto')}
                onFocus={(id, focus) => {
                  setFocusById((current) => ({ ...current, [id]: focus }));
                  setSelectedVariantId(null);
                }}
                onRemove={removePhoto}
              />

              {!ribbonProfile && doc && style ? (
                <SlotBoard
                  doc={doc}
                  style={style}
                  photos={photos}
                  coverLabel={t('create.cover')}
                  removeLabel={t('create.removePhoto')}
                  onRemovePhoto={removePhoto}
                />
              ) : null}

              {ribbonProfile ? (
                <p className="mt-3 text-xs text-[var(--muted)]">{t('create.ribbonPhotosHint')}</p>
              ) : null}

              <p className="mt-3 text-xs text-[var(--muted)]">{slotHint}</p>
            </div>

            <div className="pcs-card flex flex-wrap items-end gap-3 p-4">
              <div className="min-w-56 flex-1">
                <label htmlFor="create-title" className="pcs-label">
                  {t('create.titleLabel')}
                </label>
                <input
                  id="create-title"
                  className="pcs-input mt-1"
                  value={title}
                  maxLength={40}
                  placeholder={t('create.titlePlaceholder')}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
              <button type="button" className="pcs-btn" onClick={() => setStep(3)} disabled={busy}>
                <ArrowLeft size={15} /> {t('create.back')}
              </button>
              <button
                type="button"
                className="pcs-btn pcs-btn--primary"
                onClick={nextFromPhotos}
                disabled={busy}
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                {t('create.showVariants')} <ArrowRight size={15} />
              </button>
            </div>
          </div>

          {slots > 0 ? (
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="pcs-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">{t('create.birthdaysTitle')}</h3>
                  <button type="button" className="pcs-btn text-xs" onClick={addBirthday}>
                    <Plus size={14} /> {t('create.addBirthday')}
                  </button>
                </div>
                <p className="mt-1 text-xs text-[var(--muted)]">{t('create.birthdaysHint')}</p>
                {birthdays.length ? (
                  <ul className="mt-3 space-y-2">
                    {birthdays.map((item) => (
                      <li
                        key={item.id}
                        className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_4rem_2rem]"
                      >
                        <input
                          className="pcs-input min-w-0"
                          value={item.person}
                          maxLength={24}
                          placeholder={t('create.person')}
                          aria-label={t('create.person')}
                          onChange={(event) =>
                            updateBirthday(item.id, { person: event.target.value })
                          }
                        />
                        <select
                          className="pcs-input"
                          value={item.month}
                          aria-label={t('create.month')}
                          onChange={(event) =>
                            updateBirthday(item.id, { month: Number(event.target.value) })
                          }
                        >
                          {monthOptions.map((name, month) => (
                            <option key={name} value={month}>
                              {name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          className="pcs-input"
                          value={item.day}
                          aria-label={t('create.day')}
                          onChange={(event) =>
                            updateBirthday(item.id, {
                              day: Math.min(31, Math.max(1, Number(event.target.value) || 1)),
                            })
                          }
                        />
                        <button
                          type="button"
                          className="pcs-btn pcs-btn--ghost justify-self-start px-2 sm:justify-self-auto"
                          aria-label={t('common.delete')}
                          onClick={() => removeBirthday(item.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-[var(--muted)]">{t('common.none')}</p>
                )}
              </div>

              <div className="pcs-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold">{t('create.captionsTitle')}</h3>
                  <button type="button" className="pcs-btn text-xs" onClick={addCaption}>
                    <Plus size={14} /> {t('create.addCaption')}
                  </button>
                </div>
                <p className="mt-1 text-xs text-[var(--muted)]">{t('create.captionsHint')}</p>
                {captions.length ? (
                  <ul className="mt-3 space-y-2">
                    {captions.map((item) => (
                      <li
                        key={item.id}
                        className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_2rem]"
                      >
                        <input
                          className="pcs-input min-w-0"
                          value={item.text}
                          maxLength={48}
                          placeholder={t('create.captionPlaceholder')}
                          aria-label={t('create.caption')}
                          onChange={(event) => updateCaption(item.id, { text: event.target.value })}
                        />
                        <select
                          className="pcs-input"
                          value={item.month}
                          aria-label={t('create.month')}
                          onChange={(event) =>
                            updateCaption(item.id, { month: Number(event.target.value) })
                          }
                        >
                          {monthOptions.map((name, month) => (
                            <option key={name} value={month}>
                              {name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="pcs-btn pcs-btn--ghost justify-self-start px-2 sm:justify-self-auto"
                          aria-label={t('common.delete')}
                          onClick={() => removeCaption(item.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-[var(--muted)]">{t('common.none')}</p>
                )}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {step === 5 && engineSupported ? (
        <section aria-labelledby="create-variants">
          <h2 id="create-variants" className="pcs-display text-2xl">
            {t('create.variantsTitle')}
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-[var(--muted)]">
            {t('create.variantsSubtitle')}
          </p>

          {!analyses ? (
            <p className="mt-6 flex items-center gap-2 text-sm text-[var(--muted)]">
              <Loader2 size={16} className="animate-spin" /> {t('create.analyzing')}
            </p>
          ) : variantDocs.length ? (
            <>
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                {variantDocs.map(({ variant, doc: variantDoc }) => {
                  const active = selectedVariantEntry?.variant.id === variant.id;
                  const coverIndex = variantDoc.pages.findIndex((page) => page.role === 'cover');
                  const monthIndex = variantDoc.pages.findIndex(
                    (page) => page.role === 'month' || page.role === 'ribbon',
                  );
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => setSelectedVariantId(variant.id)}
                      className={cn(
                        'rounded-2xl border p-3 text-left transition-colors',
                        active
                          ? 'border-[var(--primary)] bg-[var(--surface)]'
                          : 'border-[var(--border)] hover:border-[var(--primary)]',
                      )}
                    >
                      <div
                        className={cn(
                          'grid gap-2',
                          coverIndex >= 0 ? 'grid-cols-2' : 'grid-cols-1',
                        )}
                      >
                        {coverIndex >= 0 ? (
                          <PageThumb doc={variantDoc} pageIndex={coverIndex} widthPx={300} />
                        ) : null}
                        <PageThumb
                          doc={variantDoc}
                          pageIndex={monthIndex >= 0 ? monthIndex : 0}
                          widthPx={360}
                        />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">
                          {t('create.variantScore')}: {Math.round(variant.score * 100)}%
                        </span>
                        <span className="text-[11px] text-[var(--muted)]">
                          {t('create.variantOrientation')}{' '}
                          {Math.round(variant.breakdown.orientation * 100)}%{' · '}
                          {t('create.variantResolution')}{' '}
                          {Math.round(variant.breakdown.resolution * 100)}%{' · '}
                          {t('create.variantColors')}{' '}
                          {Math.round(variant.breakdown.colorDiversity * 100)}%{' · '}
                          {t('create.variantVariety')}{' '}
                          {Math.round(variant.breakdown.templateVariety * 100)}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2">
                <button type="button" className="pcs-btn" onClick={() => setStep(4)}>
                  <ArrowLeft size={15} /> {t('create.back')}
                </button>
                <button
                  type="button"
                  className="pcs-btn"
                  onClick={() => {
                    setVariantSeed((value) => value + 1);
                    setSelectedVariantId(null);
                  }}
                >
                  {t('create.regenerate')}
                </button>
                <button
                  type="button"
                  className="pcs-btn pcs-btn--primary ml-auto"
                  onClick={() => {
                    setPageIndex(0);
                    setStep(6);
                  }}
                >
                  {t('create.toPreview')} <ArrowRight size={15} />
                </button>
              </div>
            </>
          ) : (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <p className="text-sm text-[var(--muted)]">{t('create.noVariants')}</p>
              <button
                type="button"
                className="pcs-btn"
                onClick={() => setVariantSeed((value) => value + 1)}
              >
                {t('create.regenerate')}
              </button>
            </div>
          )}
        </section>
      ) : null}

      {step === 6 && previewDoc && currentPage ? (
        <section aria-labelledby="create-preview">
          <h2 id="create-preview" className="pcs-display text-2xl">
            {t('create.previewTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{t('create.previewSubtitle')}</p>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_240px]">
            <PageCanvas doc={previewDoc} pageIndex={pageIndex} locale={locale} />

            <div className="flex flex-col gap-3">
              <div className="pcs-card flex max-h-[46vh] flex-col p-3">
                <p className="px-1 pb-2 text-xs font-semibold text-[var(--muted)]">
                  {t('create.page', { current: pageIndex + 1, total: totalPages })}
                </p>
                <ul className="flex-1 space-y-1 overflow-auto">
                  {previewDoc.pages.map((item, index) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setPageIndex(index)}
                        className={cn(
                          'w-full rounded-lg px-2 py-1.5 text-left text-sm',
                          index === pageIndex
                            ? 'bg-[var(--surface-2)] font-semibold text-[var(--primary)]'
                            : 'text-[var(--muted)] hover:bg-[var(--surface-2)]',
                        )}
                      >
                        {index + 1}. {pageLabel(item, locale, t)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              {profile ? (
                <div className="pcs-card p-3">
                  <p className="text-xs font-semibold text-[var(--muted)]">
                    {formatLabel(profile.pageTrimMm)} {t('common.mm')} · {t('create.mug')}
                  </p>
                  <div className="mt-2 h-36 text-[var(--text)]">
                    <ScaleMockup page={profile.pageTrimMm} family={profile.family} />
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="pcs-btn"
              onClick={() => setStep(engineSupported ? 5 : 4)}
            >
              <ArrowLeft size={15} /> {t('create.back')}
            </button>
            <button type="button" className="pcs-btn" onClick={onEdit} disabled={busy}>
              <Pencil size={15} /> {t('create.edit')}
            </button>
            <button
              type="button"
              className="pcs-btn pcs-btn--primary ml-auto"
              onClick={() => void onExport()}
              disabled={busy}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
              {t('create.export')}
            </button>
          </div>

          <p className="mt-3 text-xs text-[var(--muted)]">
            {typeId ? t(`typeName.${typeId}`) : ''} ·{' '}
            {profile ? formatLabel(profile.pageTrimMm) : ''} {t('common.mm')} ·{' '}
            {style ? t(style.nameKey) : ''}
          </p>
          <button
            type="button"
            className="mt-4 text-xs font-semibold text-[var(--primary)]"
            onClick={restart}
          >
            {t('create.restart')}
          </button>
        </section>
      ) : null}

      {banner ? (
        <p role="status" className="mt-5 rounded-xl bg-[var(--surface-2)] px-4 py-2 text-sm">
          {banner}
        </p>
      ) : null}
    </div>
  );
}
