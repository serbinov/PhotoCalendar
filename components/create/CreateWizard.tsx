/* eslint-disable @next/next/no-img-element */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileDown,
  ImagePlus,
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
import { monthNameCapitalized } from '@/lib/dateFormat';
import { flags } from '@/lib/flags';
import { cn, uid } from '@/lib/utils';
import { MockupSvg } from '@/components/print/MockupSvg';
import { StyleThumb } from './StyleThumb';
import { ScaleMockup } from './ScaleMockup';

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
  { n: 5, key: 'create.stepPreview' },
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

async function loadPhotoImage(photoId: string): Promise<HTMLImageElement | undefined> {
  const url = await photoManager.getPhotoUrl(photoId);
  if (!url) return undefined;
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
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

function usePhotoUrls(photos: PhotoRef[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!photos.length) return;
    let cancelled = false;
    void (async () => {
      const entries: Array<[string, string]> = [];
      for (const photo of photos) {
        const url =
          (await photoManager.getThumbnailUrl(photo.id)) ??
          (await photoManager.getPhotoUrl(photo.id));
        if (url) entries.push([photo.id, url]);
      }
      if (!cancelled && entries.length) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [photos]);
  return urls;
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

  const fileRef = useRef<HTMLInputElement>(null);
  const urls = usePhotoUrls(photos);

  const profile = profileId ? getProfile(profileId) : null;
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
        events: birthdays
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
        captions: captions
          .filter((item) => item.text.trim())
          .map((item) => ({ text: item.text.trim(), month: item.month })),
      }),
      id: draftId,
    };
  }, [profileId, styleId, locale, photos, title, draftId, birthdays, captions]);

  useEffect(() => {
    if (step !== 5 || !doc) return;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${doc.id}`, JSON.stringify(doc));
    } catch {
      /* storage may be unavailable */
    }
  }, [step, doc]);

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
    const slotsForProfile = profile ? photoSlotCount(profile) : 0;
    if (slotsForProfile === 0) {
      setPageIndex(0);
      setStep(5);
      return;
    }
    void ensureDemoPhotos();
    setStep(4);
  };

  const ensureDemoPhotos = useCallback(async () => {
    if (photos.length || photoSource === 'own') return;
    setBusy(true);
    try {
      const added = await importDemoPhotos(DEMO_SOURCES);
      if (added.length) setPhotos(added);
      setPhotoSource('demo');
    } finally {
      setBusy(false);
    }
  }, [photos.length, photoSource]);

  const onUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const result = await photoManager.importFiles(Array.from(files));
      if (result.added.length) {
        if (photoSource === 'demo') {
          for (const demo of photos) void photoManager.removePhoto(demo.id);
          setPhotos(result.added);
          setPhotoSource('own');
        } else {
          setPhotos((current) => [...current, ...result.added]);
        }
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
  };

  const onExport = async () => {
    if (!doc) return;
    setBusy(true);
    setBanner(t('create.exporting', { done: 0, total: doc.pages.length }));
    try {
      const dpi = flags.paymentsEnabled ? 300 : 96;
      const result = await exportDocumentPdf(doc, {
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
    if (!doc) return;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${doc.id}`, JSON.stringify(doc));
    } catch {
      /* storage may be unavailable */
    }
    router.push(`/editor/new/?project=${doc.id}`);
  };

  const canVisit = (target: number): boolean => {
    if (target === 1) return true;
    if (target === 2) return Boolean(typeId);
    if (target === 3) return Boolean(profile);
    if (target === 4) return Boolean(profile && style && slots > 0);
    return Boolean(doc);
  };

  const goTo = (target: number) => {
    if (!canVisit(target)) return;
    if (target === 4) void ensureDemoPhotos();
    if (target === 5) setPageIndex(0);
    setStep(target);
  };

  const nextFromPhotos = () => {
    setStep(5);
    setPageIndex(0);
  };

  const totalPages = doc?.pages.length ?? 0;
  const currentPage = doc?.pages[Math.min(pageIndex, Math.max(0, totalPages - 1))];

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
          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {CALENDAR_STYLES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => chooseStyle(item)}
                className={cn(
                  'group text-left',
                  styleId === item.id && 'rounded-xl outline outline-2 outline-[var(--primary)]',
                )}
              >
                <StyleThumb style={item} />
                <span className="mt-2 flex items-center gap-1.5 text-sm font-bold">
                  <span aria-hidden>{item.emoji}</span>
                  {t(item.nameKey)}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">
                  {t(item.blurbKey)}
                </span>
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

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="pcs-card p-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="pcs-badge">
                  {photoSource === 'demo' ? t('create.demo') : t('create.own')}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {busy && !photos.length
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

              {photos.length ? (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                  {photos.map((photo) => (
                    <li
                      key={photo.id}
                      className="group relative aspect-square overflow-hidden rounded-lg bg-[var(--surface-2)]"
                    >
                      {urls[photo.id] ? (
                        <img src={urls[photo.id]} alt="" className="h-full w-full object-cover" />
                      ) : null}
                      <button
                        type="button"
                        onClick={() => removePhoto(photo.id)}
                        aria-label={t('create.removePhoto')}
                        className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <Trash2 size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] px-4 py-10 text-center">
                  <ImagePlus size={22} className="text-[var(--muted)]" />
                  <p className="text-sm text-[var(--muted)]">{t('create.dropHint')}</p>
                </div>
              )}

              <p className="mt-3 text-xs text-[var(--muted)]">{slotHint}</p>
            </div>

            <div className="pcs-card h-fit p-4">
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
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="pcs-btn"
                  onClick={() => setStep(3)}
                  disabled={busy}
                >
                  <ArrowLeft size={15} /> {t('create.back')}
                </button>
                <button
                  type="button"
                  className="pcs-btn pcs-btn--primary ml-auto"
                  onClick={nextFromPhotos}
                  disabled={busy}
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                  {t('create.toPreview')} <ArrowRight size={15} />
                </button>
              </div>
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

      {step === 5 && doc && currentPage ? (
        <section aria-labelledby="create-preview">
          <h2 id="create-preview" className="pcs-display text-2xl">
            {t('create.previewTitle')}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{t('create.previewSubtitle')}</p>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_240px]">
            <PageCanvas doc={doc} pageIndex={pageIndex} locale={locale} />

            <div className="flex flex-col gap-3">
              <div className="pcs-card flex max-h-[46vh] flex-col p-3">
                <p className="px-1 pb-2 text-xs font-semibold text-[var(--muted)]">
                  {t('create.page', { current: pageIndex + 1, total: totalPages })}
                </p>
                <ul className="flex-1 space-y-1 overflow-auto">
                  {doc.pages.map((item, index) => (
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
            <button type="button" className="pcs-btn" onClick={() => setStep(slots > 0 ? 4 : 3)}>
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
