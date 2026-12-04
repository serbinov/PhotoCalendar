/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileDown,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  MoveHorizontal,
  Plus,
  Shrink,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ObjNode, Page, PhotoNode, PhotoRef, ProjectDoc } from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import type { PrintFamily, PrintProfile } from '@/types/print';
import { useT } from '@/components/ui/I18nProvider';
import {
  CALENDAR_STYLES,
  findStyle,
  styleCalendarLayout,
  type StyleDef,
} from '@/core/templates/styles';
import { PRINT_PROFILES, getProfile } from '@/core/print/printProfiles';
import { formatLabel } from '@/core/print/formats';
import { createDraftProject } from './draftProject';
import { exportDocumentPdf } from '@/core/export/exportDocument';
import { renderPageToBlob } from '@/core/export/renderPages';
import { photoManager } from '@/core/photos/photoManager';
import { importDemoPhotos } from '@/lib/demoPhotos';
import { DEMO_SOURCES } from '@/lib/photoLibrary';
import { analyzeDimensions, type FocusPoint } from '@/core/photo-analysis/photoAnalyzer';
import { computeCrop } from '@/core/layout/cropEngine';
import { monthNameCapitalized } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import { loadPhotoImage } from '@/lib/photoImages';
import { flags } from '@/lib/flags';
import { cn, clamp, uid } from '@/lib/utils';
import { ScaleMockup } from './ScaleMockup';
import { PageThumb } from './PageThumb';
import { CalendarDragOverlay } from './CalendarDragOverlay';
import { PageRuler } from './PageRuler';
import { BoxDragOverlay } from './BoxDragOverlay';

const DRAFT_KEY = 'pcs.activeProject';

const DEMO_PHOTO_COUNT = 13;

type TypeId = 'flip' | 'desk' | 'poster';

interface TypeDef {
  id: TypeId;
  family: PrintFamily;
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
  { id: 'flip', family: 'flip', profileIds: FLIP_WALL },
  {
    id: 'desk',
    family: 'desk',
    profileIds: ['flip-desk-house-210x135', 'flip-slim-desk-297x102', 'pyramid-base-ribbon'],
  },
  {
    id: 'poster',
    family: 'poster',
    profileIds: ['poster-a3-year', 'poster-a2-year'],
  },
];

const STEPS = [
  { n: 1, key: 'create.stepTypeSize' },
  { n: 2, key: 'create.stepPhotos' },
  { n: 3, key: 'create.stepPreview' },
] as const;

const PREVIEW_STYLE = 'warm';

const DEFAULT_PROFILE = 'flip-a4-portrait-wall';

const CALENDAR_FONTS = [
  { value: 'Nunito, Segoe UI, Arial, sans-serif', label: 'Nunito' },
  { value: "Georgia, 'Times New Roman', serif", label: 'Georgia' },
  { value: "'Times New Roman', Times, serif", label: 'Times New Roman' },
  { value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
  { value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
  { value: 'Tahoma, Geneva, sans-serif', label: 'Tahoma' },
  { value: "'Trebuchet MS', Helvetica, sans-serif", label: 'Trebuchet MS' },
  { value: "'Courier New', monospace", label: 'Courier New' },
] as const;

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

type SlotMode = 'fit' | 'stretch' | 'auto';

interface SlotConfig {
  photoId?: string;
  mode: SlotMode;
}

type SlotStateMap = Record<string, SlotConfig>;

const MONTH_KEYS = Array.from({ length: 12 }, (_, month) => `month-${month}`);

const slotKeyForMonth = (month: number): string => `month-${month}`;

function slotKeysFor(profile: PrintProfile | null): string[] {
  if (!profile) return [];
  const poster = profile.components.some((component) => component.kind === 'poster');
  const hasCoverPage = profile.components.some((component) => component.kind === 'cover');
  const cover = hasCoverPage && !poster ? ['cover'] : [];
  return [...cover, ...MONTH_KEYS];
}

function buildSlotState(keys: string[], photos: PhotoRef[]): SlotStateMap {
  const next: SlotStateMap = {};
  keys.forEach((key, index) => {
    next[key] = { photoId: photos[index % photos.length]!.id, mode: 'auto' };
  });
  return next;
}

function applySlotCrops(
  doc: ProjectDoc,
  slots: SlotStateMap,
  photos: PhotoRef[],
  focusById: Record<string, FocusPoint>,
): ProjectDoc {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));

  const applyNode = (node: ObjNode, key: string): ObjNode => {
    const slot = slots[key];
    if (!slot || node.kind !== 'photo') return node;
    if (slot.mode === 'fit') {
      return { ...node, crop: 'contain' as const, panX: 0, panY: 0, zoom: 1 };
    }
    if (slot.mode === 'stretch') {
      return { ...node, crop: 'stretch' as const, panX: 0, panY: 0, zoom: 1 };
    }
    const ref = byId.get(node.photoId);
    if (!ref) return node;
    const analysis = analyzeDimensions(node.photoId, ref.width, ref.height);
    const crop = computeCrop({
      photo: analysis,
      frameAspect: node.transform.w / node.transform.h,
      frameWidthMm: node.transform.w,
      frameHeightMm: node.transform.h,
      focus: focusById[node.photoId],
    });
    return {
      ...node,
      crop: 'cover' as const,
      panX: crop.panX,
      panY: crop.panY,
      zoom: 1,
    };
  };

  return {
    ...doc,
    pages: doc.pages.map((page) => {
      if (page.role === 'poster') {
        let monthIndex = 0;
        return {
          ...page,
          objects: page.objects.map((node) => {
            if (node.kind !== 'photo') return node;
            const next = applyNode(node, slotKeyForMonth(monthIndex));
            monthIndex += 1;
            return next;
          }),
        };
      }
      const key =
        page.role === 'cover'
          ? 'cover'
          : page.month !== undefined
            ? slotKeyForMonth(page.month)
            : null;
      if (!key) return page;
      return {
        ...page,
        objects: page.objects.map((node) => applyNode(node, key)),
      };
    }),
  };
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

function focusFromEvent(
  event: React.MouseEvent<HTMLButtonElement>,
  photo: PhotoRef,
  mode: SlotMode,
): FocusPoint {
  const rect = event.currentTarget.getBoundingClientRect();
  const x0 = event.clientX - rect.left;
  const y0 = event.clientY - rect.top;
  const aspect = photo.width && photo.height ? photo.width / photo.height : 1;
  if (mode === 'stretch') {
    return {
      x: Math.max(0, Math.min(1, x0 / rect.width)),
      y: Math.max(0, Math.min(1, y0 / rect.height)),
    };
  }
  const containerAspect = rect.width / rect.height;
  const cover = mode === 'auto';
  let drawnW: number;
  let drawnH: number;
  if (cover) {
    const scale = Math.max(rect.width / (aspect || 1), rect.height);
    drawnW = (aspect || 1) * scale;
    drawnH = scale;
  } else if (aspect > containerAspect) {
    drawnW = rect.width;
    drawnH = rect.width / aspect;
  } else {
    drawnH = rect.height;
    drawnW = rect.height * aspect;
  }
  const offsetX = (rect.width - drawnW) / 2;
  const offsetY = (rect.height - drawnH) / 2;
  return {
    x: Math.max(0, Math.min(1, (x0 - offsetX) / drawnW)),
    y: Math.max(0, Math.min(1, (y0 - offsetY) / drawnH)),
  };
}

function SlotPhoto({
  photo,
  mode,
  focus,
  cropRect,
  onFocus,
  emptyLabel,
  compact = false,
}: {
  photo?: PhotoRef;
  mode: SlotMode;
  focus?: FocusPoint;
  cropRect?: { x: number; y: number; w: number; h: number };
  onFocus: (focus: FocusPoint) => void;
  emptyLabel: string;
  compact?: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const previewW = compact ? 96 : 140;
  const previewH = compact ? 120 : 180;

  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    void photoManager.getPhotoUrl(photo.id).then((next) => {
      if (!cancelled && next) setUrl(next);
    });
    return () => {
      cancelled = true;
    };
  }, [photo]);

  const aspect = photo && photo.width && photo.height ? photo.width / photo.height : 1;
  const containerAspect = previewW / previewH;
  const drawnW = aspect > containerAspect ? previewW : previewH * aspect;
  const drawnH = aspect > containerAspect ? previewW / aspect : previewH;
  const offsetX = (previewW - drawnW) / 2;
  const offsetY = (previewH - drawnH) / 2;
  const focusLeft = focus ? offsetX + focus.x * drawnW : 0;
  const focusTop = focus ? offsetY + focus.y * drawnH : 0;
  const frame =
    cropRect && photo
      ? {
          left: offsetX + cropRect.x * drawnW,
          top: offsetY + cropRect.y * drawnH,
          width: cropRect.w * drawnW,
          height: cropRect.h * drawnH,
        }
      : null;

  return (
    <button
      type="button"
      onClick={(event) => {
        if (photo) onFocus(focusFromEvent(event, photo, 'fit'));
      }}
      className="relative shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)]"
      style={{ width: previewW, height: previewH }}
      aria-label={emptyLabel}
    >
      {photo && url ? (
        <img
          ref={imgRef}
          src={url}
          alt=""
          className="h-full w-full"
          style={{ objectFit: 'contain' }}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center px-2 text-center text-xs text-[var(--muted)]">
          {emptyLabel}
        </span>
      )}
      {frame && mode === 'auto' ? (
        <span
          aria-hidden
          className="pointer-events-none absolute rounded-[3px] border-2 border-white/90"
          style={{ ...frame, boxShadow: '0 0 0 9999px rgba(17, 24, 39, 0.28)' }}
        />
      ) : null}
      {photo && focus ? (
        <span
          aria-hidden
          className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[var(--primary)] shadow"
          style={{ left: focusLeft, top: focusTop }}
        />
      ) : null}
    </button>
  );
}

function IconButton({
  label,
  active,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'group relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors',
        active
          ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-contrast)]'
          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]',
        danger && !active && 'hover:border-[var(--accent)] hover:text-[var(--accent)]',
        disabled && 'cursor-not-allowed opacity-45',
      )}
    >
      {children}
      <span className="pointer-events-none absolute right-full top-1/2 z-20 mr-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-[var(--text)] px-2 py-0.5 text-[11px] font-medium text-[var(--surface)] opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </button>
  );
}

export interface CreateWizardProps {
  initialProject?: ProjectDoc | null;
}

interface PosterEditorProps {
  doc: ProjectDoc;
  profile: PrintProfile;
  pageIndex: number;
  slotKeys: string[];
  slotState: SlotStateMap;
  photos: PhotoRef[];
  locale: Locale;
  focusById: Record<string, FocusPoint>;
  posterKey: string;
  busy: boolean;
  modeLabel: (mode: SlotMode) => string;
  modeIcon: (mode: SlotMode) => ReactNode;
  cropRectFor: (key: string) => { x: number; y: number; w: number; h: number } | undefined;
  onFocus: (photoId: string, focus: FocusPoint) => void;
  onSelectPoster: (key: string) => void;
  onUpload: (key: string) => void;
  onMode: (key: string, mode: SlotMode) => void;
  onRemove: (key: string) => void;
}

function PosterEditor({
  doc,
  profile,
  pageIndex,
  slotKeys,
  slotState,
  photos,
  locale,
  focusById,
  posterKey,
  busy,
  modeLabel,
  modeIcon,
  cropRectFor,
  onFocus,
  onSelectPoster,
  onUpload,
  onMode,
  onRemove,
}: PosterEditorProps) {
  const { t } = useT();
  const activeSlot = slotState[posterKey];
  const activeMode = activeSlot?.mode ?? 'auto';
  const activeLabel = monthNameCapitalized(Number(posterKey.replace('month-', '')), locale);
  const posterRatio = profile.pageTrimMm.w / profile.pageTrimMm.h;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)] 2xl:grid-cols-[440px_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <span className="pcs-label">{t('create.photosTitle')}</span>
          <span className="text-[11px] text-[var(--muted)]">
            {t('create.posterPhotosHint', { count: slotKeys.length })}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 2xl:grid-cols-4">
          {slotKeys.map((key) => {
            const slot = slotState[key];
            const photo = photos.find((item) => item.id === slot?.photoId);
            const selected = key === posterKey;
            const label = monthNameCapitalized(Number(key.replace('month-', '')), locale);
            return (
              <div
                key={key}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                onClick={() => onSelectPoster(key)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectPoster(key);
                  }
                }}
                className={cn(
                  'pcs-card cursor-pointer p-1.5 transition',
                  selected
                    ? 'ring-2 ring-[var(--primary)]'
                    : 'hover:ring-1 hover:ring-[var(--primary)]/40',
                )}
              >
                <SlotPhoto
                  compact
                  photo={photo}
                  mode={slot?.mode ?? 'auto'}
                  focus={photo ? focusById[photo.id] : undefined}
                  cropRect={cropRectFor(key)}
                  onFocus={(focus) => {
                    if (photo) onFocus(photo.id, focus);
                  }}
                  emptyLabel={t('create.noPhoto')}
                />
                <div className="mt-1 flex min-w-0 items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-bold">{label}</span>
                  <span className="shrink-0 text-[9px] text-[var(--muted)]">
                    {modeLabel(slot?.mode ?? 'auto')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="pcs-card mt-2 flex flex-wrap items-center gap-1.5 p-2">
          <span className="mr-auto text-xs font-bold">{activeLabel}</span>
          <IconButton
            label={t('create.uploadSlot')}
            onClick={() => onUpload(posterKey)}
            disabled={busy}
          >
            <Upload size={14} />
          </IconButton>
          {(['fit', 'stretch', 'auto'] as const).map((option) => (
            <IconButton
              key={option}
              label={modeLabel(option)}
              active={activeMode === option}
              onClick={() => onMode(posterKey, option)}
            >
              {modeIcon(option)}
            </IconButton>
          ))}
          <span className="mx-1 h-5 w-px bg-[var(--border)]" />
          <IconButton label={t('create.removePhoto')} danger onClick={() => onRemove(posterKey)}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>
      <div className="flex flex-col items-center gap-2">
        {pageIndex >= 0 ? (
          <div
            className="relative w-full max-w-[600px] touch-manipulation select-none overflow-hidden xl:max-w-[820px] 2xl:max-w-[1000px]"
            style={{ maxWidth: `min(100%, 1000px, calc((100vh - 160px) * ${posterRatio}))` }}
          >
            <PageThumb doc={doc} pageIndex={pageIndex} widthPx={1200} />
            <PageRuler widthMm={profile.pageTrimMm.w} heightMm={profile.pageTrimMm.h} />
          </div>
        ) : null}
        <p className="max-w-[600px] text-center text-[11px] leading-snug text-[var(--muted)] xl:max-w-[820px] 2xl:max-w-[1000px]">
          {t('create.posterPreviewHint')}
        </p>
      </div>
    </div>
  );
}

export function CreateWizard({ initialProject = null }: CreateWizardProps) {
  const { t, locale } = useT();
  const searchParams = useSearchParams();
  const initialStyle = searchParams?.get('style') ?? '';
  const initialHasStyle = CALENDAR_STYLES.some((style) => style.id === initialStyle);

  const [step, setStep] = useState<number>(initialProject ? 2 : initialHasStyle ? 2 : 1);
  const [typeId, setTypeId] = useState<TypeId | null>(
    initialProject?.meta.productFamily ?? (initialHasStyle ? 'flip' : null),
  );
  const [profileId, setProfileId] = useState<string | null>(
    initialProject?.printProfileId ?? (initialHasStyle ? DEFAULT_PROFILE : null),
  );
  const [styleId, setStyleId] = useState<string>(initialHasStyle ? initialStyle : PREVIEW_STYLE);
  const [photos, setPhotos] = useState<PhotoRef[]>([]);
  const [photoSource, setPhotoSource] = useState<'demo' | 'own'>('demo');
  const [title, setTitle] = useState(initialProject?.meta.title ?? '');
  const [birthdays, setBirthdays] = useState<BirthdayDraft[]>([]);
  const [captions, setCaptions] = useState<CaptionDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [draftId] = useState(() => uid('project'));
  const [banner, setBanner] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [expandedSlot, setExpandedSlot] = useState<string | null>(null);
  const [posterFocusKey, setPosterFocusKey] = useState('month-0');
  const [selectedElement, setSelectedElement] = useState<
    'calendar' | 'badge' | 'notes' | 'photo' | null
  >(null);
  const [demoLoaded, setDemoLoaded] = useState(false);
  const [focusById, setFocusById] = useState<Record<string, FocusPoint>>({});
  const [year, setYear] = useState(initialProject?.calendar.year ?? 2027);
  const [calendarLayout, setCalendarLayout] = useState<CalendarLayout>(
    initialProject?.calendar.layout ??
      styleCalendarLayout(initialHasStyle ? initialStyle : PREVIEW_STYLE),
  );
  const [slotState, setSlotState] = useState<SlotStateMap>({});
  const [loadedDoc, setLoadedDoc] = useState<ProjectDoc | null>(initialProject);

  const fileRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string | 'all' | null>(null);
  const demoImportStarted = useRef(false);
  const ownChosenRef = useRef(false);
  const profileIdRef = useRef<string | null>(profileId);
  const appearanceRef = useRef<HTMLDetailsElement>(null);
  const badgePanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    profileIdRef.current = profileId;
  }, [profileId]);

  const profile = profileId ? getProfile(profileId) : null;
  const style = styleId ? findStyle(styleId) : null;
  const isPoster = profile?.components.some((component) => component.kind === 'poster') ?? false;
  const slotKeys = useMemo(() => slotKeysFor(profile), [profile]);
  const slots = slotKeys.length;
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
  const modeLabel = (mode: SlotMode): string =>
    mode === 'fit'
      ? t('create.modeFit')
      : mode === 'stretch'
        ? t('create.modeStretch')
        : t('create.modeAuto');
  const modeIcon = (mode: SlotMode) =>
    mode === 'fit' ? (
      <Shrink size={15} />
    ) : mode === 'stretch' ? (
      <MoveHorizontal size={15} />
    ) : (
      <Sparkles size={15} />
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

  const slotPhotos = useMemo(() => {
    const byId = new Map(photos.map((photo) => [photo.id, photo]));
    const pick = (key: string) => {
      const id = slotState[key]?.photoId;
      return id ? byId.get(id) : undefined;
    };
    return {
      cover: pick('cover'),
      months: MONTH_KEYS.map((key) => pick(key)),
    };
  }, [photos, slotState]);

  const generatedDoc = useMemo(() => {
    if (!profileId || !styleId) return null;
    const base = createDraftProject({
      profile: getProfile(profileId),
      year,
      firstMonth: 0,
      weekStartsOn: 1,
      locale,
      auto: false,
      photos,
      slotPhotos,
      title: title.trim() || undefined,
      styleId,
      events: draftEvents,
      captions: draftCaptions,
      calendarLayout,
    });
    return applySlotCrops({ ...base, id: draftId }, slotState, photos, focusById);
  }, [
    profileId,
    styleId,
    locale,
    photos,
    slotPhotos,
    title,
    draftId,
    draftEvents,
    draftCaptions,
    year,
    slotState,
    focusById,
    calendarLayout,
  ]);

  const doc = loadedDoc ?? generatedDoc;

  const pageIndexForSlot = (key: string): number => {
    if (!doc) return -1;
    if (key === 'cover') {
      const cover = doc.pages.findIndex((page) => page.role === 'cover');
      return cover >= 0 ? cover : doc.pages.length > 0 ? 0 : -1;
    }
    const month = Number(key.replace('month-', ''));
    const index = doc.pages.findIndex(
      (page) => (page.role === 'month' || page.role === 'ribbon') && page.month === month,
    );
    if (index >= 0) return index;
    return doc.pages.findIndex((page) => page.role === 'poster');
  };

  const pageForSlot = (key: string) => {
    const index = pageIndexForSlot(key);
    return index >= 0 && doc ? doc.pages[index] : undefined;
  };

  const photoNodeForSlot = (key: string): PhotoNode | undefined => {
    const page = pageForSlot(key);
    if (!page) return undefined;
    const nodes = page.objects.filter((object): object is PhotoNode => object.kind === 'photo');
    if (page.role === 'poster') {
      const month = Number(key.replace('month-', ''));
      return nodes[month];
    }
    return nodes[0];
  };

  const slotCropRect = (
    key: string,
  ): { x: number; y: number; w: number; h: number } | undefined => {
    const node = photoNodeForSlot(key);
    const mode = slotState[key]?.mode ?? 'auto';
    if (!node || !node.visible || !photos.length) return undefined;
    if (mode !== 'auto') return { x: 0, y: 0, w: 1, h: 1 };
    const photo = photos.find((item) => item.id === node.photoId);
    if (!photo) return undefined;
    const analysis = analyzeDimensions(node.photoId, photo.width, photo.height);
    return computeCrop({
      photo: analysis,
      frameAspect: node.transform.w / node.transform.h,
      frameWidthMm: node.transform.w,
      frameHeightMm: node.transform.h,
      focus: focusById[node.photoId],
    }).rect;
  };

  const pageSize = () => profile?.pageTrimMm ?? { w: 1, h: 1 };

  const slotPhotoBox = (key: string) => {
    const page = pageForSlot(key);
    const node = photoNodeForSlot(key);
    if (!page || !node || !node.visible || !profile) return null;
    const size = pageSize();
    return {
      left: (node.transform.x / size.w) * 100,
      top: (node.transform.y / size.h) * 100,
      width: (node.transform.w / size.w) * 100,
      height: (node.transform.h / size.h) * 100,
    };
  };

  const calendarRectForSlot = (key: string) => {
    const page = pageForSlot(key);
    if (!page || !profile) return null;
    const month = Number(key.replace('month-', ''));
    const node =
      page.role === 'poster'
        ? page.objects.find((object) => object.kind === 'calendar' && object.month === month)
        : page.role === 'month' || page.role === 'ribbon'
          ? page.objects.find((object) => object.kind === 'calendar')
          : undefined;
    if (!node || node.kind !== 'calendar' || !node.visible) return null;
    const size = pageSize();
    const left = clamp(node.transform.x / size.w, 0, 1);
    const top = clamp(node.transform.y / size.h, 0, 1);
    const right = clamp((node.transform.x + node.transform.w) / size.w, 0, 1);
    const bottom = clamp((node.transform.y + node.transform.h) / size.h, 0, 1);
    return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) };
  };

  const pageRulerSizeForSlot = (key: string) => {
    const page = pageForSlot(key);
    if (!profile || !page) return null;
    return pageSize();
  };

  const badgeRectForSlot = (key: string) => {
    const page = pageForSlot(key);
    if (!page || !profile || page.role !== 'month') return null;
    const node = page.objects.find(
      (object) => object.kind === 'decor' && object.name === 'month-badge-fill',
    );
    if (!node || node.kind !== 'decor' || !node.visible) return null;
    const size = pageSize();
    const left = clamp(node.transform.x / size.w, 0, 1);
    const top = clamp(node.transform.y / size.h, 0, 1);
    const right = clamp((node.transform.x + node.transform.w) / size.w, 0, 1);
    const bottom = clamp((node.transform.y + node.transform.h) / size.h, 0, 1);
    return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) };
  };

  const previewCalendarLayout = useMemo(() => styleCalendarLayout(PREVIEW_STYLE), []);

  const notesRectForSlot = (key: string) => {
    const page = pageForSlot(key);
    if (!page || !profile) return null;
    const nodes = page.objects.filter((object) => object.name === 'month-note');
    if (!nodes.length) return null;
    const size = profile.pageTrimMm;
    const minX = Math.min(...nodes.map((node) => node.transform.x));
    const minY = Math.min(...nodes.map((node) => node.transform.y));
    const maxX = Math.max(...nodes.map((node) => node.transform.x + node.transform.w));
    const maxY = Math.max(...nodes.map((node) => node.transform.y + node.transform.h));
    const left = clamp(minX / size.w, 0, 1);
    const top = clamp(minY / size.h, 0, 1);
    const right = clamp(maxX / size.w, 0, 1);
    const bottom = clamp(maxY / size.h, 0, 1);
    return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) };
  };

  const updateBadgeBox = (key: string, next: { x: number; y: number; w: number; h: number }) => {
    const current = badgeRectForSlot(key);
    if (!current) return;
    const scaleX = calendarLayout.badgeScaleX ?? 1;
    const scaleY = calendarLayout.badgeScaleY ?? 1;
    const offsetX = calendarLayout.badgeOffsetX ?? 0;
    const offsetY = calendarLayout.badgeOffsetY ?? 0;
    const pageW = profile?.pageTrimMm.w ?? 1;
    const pageH = profile?.pageTrimMm.h ?? 1;
    const baseW = current.w / Math.max(0.01, scaleX);
    const baseH = current.h / Math.max(0.01, scaleY);
    const baseCenterX = current.x + current.w / 2 - offsetX * pageW;
    const baseCenterY = current.y + current.h / 2 - offsetY * pageH;
    updateCalendarLayout({
      badgeScaleX: clamp(next.w / Math.max(0.01, baseW), 0.5, 1.8),
      badgeScaleY: clamp(next.h / Math.max(0.01, baseH), 0.5, 1.8),
      badgeOffsetX: clamp(next.x + next.w / 2 - baseCenterX, -0.8, 0.8),
      badgeOffsetY: clamp(next.y + next.h / 2 - baseCenterY, -0.8, 0.8),
    });
  };

  const updateNotesBox = (key: string, next: { x: number; y: number; w: number; h: number }) => {
    const current = notesRectForSlot(key);
    if (!current) return;
    const scaleX = calendarLayout.notesScaleX ?? 1;
    const scaleY = calendarLayout.notesScaleY ?? 1;
    const offsetX = calendarLayout.notesOffsetX ?? 0;
    const offsetY = calendarLayout.notesOffsetY ?? 0;
    const pageW = profile?.pageTrimMm.w ?? 1;
    const pageH = profile?.pageTrimMm.h ?? 1;
    const baseW = current.w / Math.max(0.01, scaleX);
    const baseH = current.h / Math.max(0.01, scaleY);
    const baseCenterX = current.x + current.w / 2 - offsetX * pageW;
    const baseCenterY = current.y + current.h / 2 - offsetY * pageH;
    updateCalendarLayout({
      notesScaleX: clamp(next.w / Math.max(0.01, baseW), 0.3, 2.5),
      notesScaleY: clamp(next.h / Math.max(0.01, baseH), 0.3, 2.5),
      notesOffsetX: clamp(next.x + next.w / 2 - baseCenterX, -0.5, 0.5),
      notesOffsetY: clamp(next.y + next.h / 2 - baseCenterY, -0.5, 0.5),
    });
  };

  const photoRectForSlot = (key: string) => {
    const page = pageForSlot(key);
    if (!page || !profile || (page.role !== 'month' && page.role !== 'ribbon')) return null;
    const node = page.objects.find(
      (object) => object.kind === 'photo' && object.name === 'month-photo',
    );
    if (!node || node.kind !== 'photo' || !node.visible) return null;
    const size = profile.pageTrimMm;
    const left = clamp(node.transform.x / size.w, 0, 1);
    const top = clamp(node.transform.y / size.h, 0, 1);
    const right = clamp((node.transform.x + node.transform.w) / size.w, 0, 1);
    const bottom = clamp((node.transform.y + node.transform.h) / size.h, 0, 1);
    return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) };
  };

  const updatePhotoBox = (key: string, next: { x: number; y: number; w: number; h: number }) => {
    const current = photoRectForSlot(key);
    if (!current) return;
    const scaleX = calendarLayout.photoScaleX ?? 1;
    const scaleY = calendarLayout.photoScaleY ?? 1;
    const offsetX = calendarLayout.photoOffsetX ?? 0;
    const offsetY = calendarLayout.photoOffsetY ?? 0;
    const pageW = profile?.pageTrimMm.w ?? 1;
    const pageH = profile?.pageTrimMm.h ?? 1;
    const baseW = current.w / Math.max(0.01, scaleX);
    const baseH = current.h / Math.max(0.01, scaleY);
    const baseCenterX = current.x + current.w / 2 - offsetX * pageW;
    const baseCenterY = current.y + current.h / 2 - offsetY * pageH;
    updateCalendarLayout({
      photoScaleX: clamp(next.w / Math.max(0.01, baseW), 0.3, 2.5),
      photoScaleY: clamp(next.h / Math.max(0.01, baseH), 0.3, 2.5),
      photoOffsetX: clamp(next.x + next.w / 2 - baseCenterX, -0.5, 0.5),
      photoOffsetY: clamp(next.y + next.h / 2 - baseCenterY, -0.5, 0.5),
    });
  };

  const productPreviews = useMemo(() => {
    const result: Partial<Record<TypeId, { doc: ProjectDoc; pageIndex: number }>> = {};
    const previewSlots = photos.length
      ? {
          cover: photos[0],
          months: MONTH_KEYS.map((_, month) => photos[(month + 1) % photos.length]),
        }
      : undefined;
    for (const type of TYPES) {
      const built = createDraftProject({
        profile: getProfile(type.profileIds[0] ?? DEFAULT_PROFILE),
        year,
        firstMonth: 0,
        weekStartsOn: 1,
        locale,
        auto: false,
        photos,
        slotPhotos: previewSlots,
        styleId: PREVIEW_STYLE,
        calendarLayout: previewCalendarLayout,
      });
      const index = built.pages.findIndex(
        (page) => page.role === 'cover' || page.role === 'poster',
      );
      result[type.id] = { doc: built, pageIndex: index < 0 ? 0 : index };
    }
    return result;
  }, [photos, year, locale, previewCalendarLayout]);

  const sizePreviewsByType = useMemo(() => {
    const previewSlots = photos.length
      ? {
          cover: photos[0],
          months: MONTH_KEYS.map((_, month) => photos[(month + 1) % photos.length]),
        }
      : undefined;
    const result = {} as Record<
      TypeId,
      Array<{ profile: PrintProfile; doc: ProjectDoc; pageIndex: number }>
    >;
    for (const type of TYPES) {
      result[type.id] = profilesFor(type.id).map((item) => {
        const built = createDraftProject({
          profile: item,
          year,
          firstMonth: 0,
          weekStartsOn: 1,
          locale,
          auto: false,
          photos,
          slotPhotos: previewSlots,
          styleId: PREVIEW_STYLE,
          calendarLayout: previewCalendarLayout,
        });
        const index = built.pages.findIndex(
          (page) => page.role === 'month' || page.role === 'cover' || page.role === 'poster',
        );
        return { profile: item, doc: built, pageIndex: index < 0 ? 0 : index };
      });
    }
    return result;
  }, [photos, year, locale, previewCalendarLayout]);

  useEffect(() => {
    if (photoSource === 'own' || demoImportStarted.current) return;
    demoImportStarted.current = true;
    void importDemoPhotos(DEMO_SOURCES.slice(0, DEMO_PHOTO_COUNT)).then((added) => {
      if (ownChosenRef.current) return;
      setDemoLoaded(true);
      if (!added.length) return;
      setPhotos(added);
      const keys = slotKeysFor(profileIdRef.current ? getProfile(profileIdRef.current) : null);
      if (!keys.length) return;
      setSlotState((current) =>
        Object.keys(current).length ? current : buildSlotState(keys, added),
      );
    });
  }, [photoSource]);

  useEffect(() => {
    if (step !== 3 || !doc) return;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${doc.id}`, JSON.stringify(doc));
    } catch {
      /* storage may be unavailable */
    }
  }, [step, doc]);

  const assignDemoSlots = (targetProfileId: string | null, source: PhotoRef[]) => {
    const keys = slotKeysFor(targetProfileId ? getProfile(targetProfileId) : null);
    if (!keys.length || !source.length) return;
    setSlotState((current) =>
      Object.keys(current).length ? current : buildSlotState(keys, source),
    );
  };

  const chooseType = (next: TypeId) => {
    const nextProfiles = profilesFor(next);
    const nextProfileId = nextProfiles[0]?.id ?? null;
    setTypeId(next);
    setProfileId(nextProfileId);
    setStyleId((current) => current || PREVIEW_STYLE);
    setBanner(null);
    assignDemoSlots(nextProfileId, photos);
  };

  const chooseProfile = (next: PrintProfile) => {
    const parent = TYPES.find((type) => type.profileIds.includes(next.id));
    if (parent && typeId !== parent.id) chooseType(parent.id);
    setProfileId(next.id);
    setBanner(null);
  };

  const chooseStyle = (next: StyleDef) => {
    setStyleId(next.id);
    setCalendarLayout(styleCalendarLayout(next.id));
    setSelectedElement(null);
  };

  const openUpload = (target: string | 'all') => {
    uploadTarget.current = target;
    fileRef.current?.click();
  };

  const onUpload = async (files: FileList | null) => {
    const target = uploadTarget.current;
    uploadTarget.current = null;
    if (!files?.length || !target) return;
    setBusy(true);
    try {
      const result = await photoManager.importFiles(Array.from(files));
      if (!result.added.length) {
        setBanner(t('create.failed'));
        return;
      }
      ownChosenRef.current = true;
      setBanner(null);
      if (target === 'all') {
        if (photoSource === 'demo') {
          for (const demo of photos) void photoManager.removePhoto(demo.id);
        }
        setPhotos(result.added);
        setPhotoSource('own');
        setSlotState(() => {
          const next: SlotStateMap = {};
          slotKeys.forEach((key, index) => {
            const photo = result.added[index % result.added.length]!;
            next[key] = { photoId: photo.id, mode: 'auto' };
          });
          return next;
        });
      } else {
        const picked = result.added[0]!;
        setPhotos((current) =>
          current.some((photo) => photo.id === picked.id) ? current : [...current, picked],
        );
        setSlotState((current) => ({
          ...current,
          [target]: { ...(current[target] ?? { mode: 'auto' as const }), photoId: picked.id },
        }));
      }
    } finally {
      setBusy(false);
    }
  };

  const setSlotMode = (key: string, mode: SlotMode) => {
    setSlotState((current) => ({
      ...current,
      [key]: { ...(current[key] ?? { mode }), mode },
    }));
  };

  const clearSlot = (key: string) => {
    setSlotState((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const applyModeToAll = (mode: SlotMode) => {
    setSlotState((current) => {
      const next = { ...current };
      slotKeys.forEach((key) => {
        next[key] = { ...(current[key] ?? { mode }), mode };
      });
      return next;
    });
  };

  const updateCalendarLayout = (patch: Partial<CalendarLayout>) => {
    setCalendarLayout((current) => ({ ...current, ...patch }));
  };

  const selectElement = (element: 'calendar' | 'badge' | 'notes' | 'photo') => {
    setSelectedElement(element);
    if (!appearanceRef.current) return;
    appearanceRef.current.open = true;
    requestAnimationFrame(() => {
      const target =
        element === 'badge'
          ? badgePanelRef.current
          : appearanceRef.current?.querySelector('summary');
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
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
    setLoadedDoc(null);
    setTypeId(null);
    setProfileId(null);
    setStyleId(PREVIEW_STYLE);
    setCalendarLayout(styleCalendarLayout(PREVIEW_STYLE));
    setTitle('');
    setBanner(null);
    setFocusById({});
    setSlotState({});
    setYear(2027);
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
      downloadFile(`photo-calendar-${year}.pdf`, result.bytes, 'application/pdf');
      setBanner(t('create.exported'));
    } catch {
      setBanner(t('create.failed'));
    } finally {
      setBusy(false);
    }
  };

  const saveDraft = () => {
    if (!doc) return null;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${doc.id}`, JSON.stringify(doc));
    } catch {
      /* storage may be unavailable */
    }
    return doc.id;
  };

  const canVisit = (target: number): boolean => {
    if (target === 1) return true;
    if (target === 2) return Boolean(typeId);
    if (target === 3) return Boolean(doc);
    return Boolean(doc);
  };

  const goTo = (target: number) => {
    if (!canVisit(target)) return;
    if (target < 3) setLoadedDoc(null);
    if (target === 3) setPageIndex(0);
    setStep(target);
  };
  const nextFromPhotos = () => {
    saveDraft();
    setPageIndex(0);
    setStep(3);
  };

  const totalPages = doc?.pages.length ?? 0;
  const currentPage = doc?.pages[Math.min(pageIndex, Math.max(0, totalPages - 1))];

  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8 2xl:px-10">
      <header className="mb-6">
        <h1 className="pcs-display text-3xl md:text-4xl">{t('create.title')}</h1>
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
        <section aria-labelledby="create-type-size">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="create-type-size" className="pcs-display text-2xl">
                {t('create.typeSizeTitle')}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{t('create.typeSizeSubtitle')}</p>
            </div>
            <button
              type="button"
              className="pcs-btn pcs-btn--primary"
              onClick={() => goTo(2)}
              disabled={!profile}
            >
              {t('create.next')} <ArrowRight size={15} />
            </button>
          </div>

          <h3 className="pcs-label mt-7">{t('create.typeTitle')}</h3>
          <div className="mt-3 grid items-start gap-4 sm:grid-cols-3">
            {TYPES.map((type) => {
              const preview = productPreviews[type.id];
              const active = typeId === type.id;
              return (
                <div
                  key={type.id}
                  className={cn(
                    'pcs-card flex flex-col overflow-hidden p-0',
                    active && 'outline outline-2 outline-[var(--primary)]',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => chooseType(type.id)}
                    aria-pressed={active}
                    className="flex flex-col gap-3 p-3 text-left"
                  >
                    <div className="flex h-[340px] w-full items-center justify-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                      {preview ? (
                        <PageThumb
                          doc={preview.doc}
                          pageIndex={preview.pageIndex}
                          widthPx={340}
                          contain
                          className="h-full w-full rounded-none"
                        />
                      ) : null}
                    </div>
                    <span className="text-base font-bold">{t(`typeName.${type.id}`)}</span>
                    <span className="text-sm leading-relaxed text-[var(--muted)]">
                      {t(`typeBlurb.${type.id}`)}
                    </span>
                  </button>

                  <div
                    role="group"
                    aria-label={t('create.sizeTitle')}
                    className="flex flex-col gap-2 border-t border-[var(--border)] bg-[var(--surface-2)]/60 p-3"
                  >
                    {sizePreviewsByType[type.id].map(
                      ({ profile: item, doc: sizeDoc, pageIndex }) => {
                        const selected = typeId === type.id && profileId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => chooseProfile(item)}
                            aria-pressed={selected}
                            className={cn(
                              'flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-colors',
                              selected
                                ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                                : 'border-[var(--border)] bg-[var(--surface)]',
                              !selected &&
                                'hover:border-[var(--primary)]/50 hover:bg-[var(--surface-2)]',
                            )}
                          >
                            <div className="w-12 shrink-0 overflow-hidden rounded border border-[var(--border)] bg-[var(--surface-2)]">
                              <PageThumb
                                doc={sizeDoc}
                                pageIndex={pageIndex}
                                widthPx={120}
                                className="rounded-none"
                              />
                            </div>
                            <span className="min-w-0">
                              <span className="block text-sm font-bold">{t(item.nameKey)}</span>
                              <span className="mt-0.5 block text-xs text-[var(--muted)]">
                                {formatLabel(item.pageTrimMm)} {t('common.mm')}
                              </span>
                            </span>
                            {selected ? (
                              <Check size={16} className="ml-auto shrink-0 text-[var(--primary)]" />
                            ) : null}
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              className="pcs-btn pcs-btn--primary"
              onClick={() => goTo(2)}
              disabled={!profile}
            >
              {t('create.next')} <ArrowRight size={15} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section aria-labelledby="create-photos">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="create-photos" className="pcs-display text-2xl">
                {t('create.photosTitle')}
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">
                {t('create.photosSubtitle')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="pcs-btn" onClick={() => setStep(1)} disabled={busy}>
                <ArrowLeft size={15} /> {t('create.back')}
              </button>
              <button
                type="button"
                className="pcs-btn pcs-btn--primary"
                onClick={nextFromPhotos}
                disabled={busy}
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : null}
                {t('create.next')} <ArrowRight size={15} />
              </button>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <span className="pcs-label">{t('create.stepStyle')}</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {CALENDAR_STYLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => chooseStyle(item)}
                  aria-pressed={styleId === item.id}
                  className={cn('pcs-btn text-xs', styleId === item.id && 'pcs-btn--primary')}
                >
                  <span aria-hidden>{item.emoji}</span>
                  {t(item.nameKey)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-snug text-[var(--muted)]">
              {t('create.styleSubtitle')}
            </p>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_290px] xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-3">
              <div className="pcs-card flex flex-wrap items-center gap-2 p-3">
                <button
                  type="button"
                  className="pcs-btn pcs-btn--primary"
                  onClick={() => openUpload('all')}
                  disabled={busy}
                >
                  <Upload size={15} /> {t('create.uploadAll')}
                </button>
                <span className="text-xs text-[var(--muted)]">
                  {!photos.length && photoSource === 'demo' && !demoLoaded
                    ? t('create.loadingDemo')
                    : t('create.photoCount', { count: photos.length })}
                </span>
                <div className="ml-auto flex flex-wrap gap-1">
                  {(['fit', 'stretch', 'auto'] as const).map((mode) => (
                    <IconButton
                      key={mode}
                      label={modeLabel(mode)}
                      onClick={() => applyModeToAll(mode)}
                    >
                      {modeIcon(mode)}
                    </IconButton>
                  ))}
                </div>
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

              {!isPoster ? (
                <div className="hidden gap-3 px-1 text-xs font-bold text-[var(--muted)] lg:grid lg:grid-cols-[200px_minmax(0,1fr)]">
                  <span>{t('create.photosTitle')}</span>
                  <span>{t('create.previewLabel')}</span>
                </div>
              ) : null}

              {isPoster ? (
                doc && profile ? (
                  <PosterEditor
                    doc={doc}
                    profile={profile}
                    pageIndex={pageIndexForSlot('month-0')}
                    slotKeys={slotKeys}
                    slotState={slotState}
                    photos={photos}
                    locale={locale}
                    focusById={focusById}
                    posterKey={
                      slotKeys.includes(posterFocusKey)
                        ? posterFocusKey
                        : (slotKeys[0] ?? 'month-0')
                    }
                    busy={busy}
                    modeLabel={modeLabel}
                    modeIcon={modeIcon}
                    cropRectFor={slotCropRect}
                    onFocus={(photoId, focus) =>
                      setFocusById((current) => ({ ...current, [photoId]: focus }))
                    }
                    onSelectPoster={setPosterFocusKey}
                    onUpload={(key) => openUpload(key)}
                    onMode={setSlotMode}
                    onRemove={clearSlot}
                  />
                ) : null
              ) : (
                slotKeys.map((key) => {
                  const slot = slotState[key];
                  const photo = photos.find((item) => item.id === slot?.photoId);
                  const label =
                    key === 'cover'
                      ? t('create.cover')
                      : monthNameCapitalized(Number(key.replace('month-', '')), locale);
                  const previewIndex = pageIndexForSlot(key);
                  const cropRect = slotCropRect(key);
                  const photoBox = slotPhotoBox(key);
                  const calendarRect = calendarRectForSlot(key);
                  const badgeRect = badgeRectForSlot(key);
                  const notesRect = notesRectForSlot(key);
                  const photoRect = photoRectForSlot(key);
                  const rulerSize = pageRulerSizeForSlot(key);
                  const node = photoNodeForSlot(key);
                  const hitPhoto = node
                    ? photos.find((item) => item.id === node.photoId)
                    : undefined;
                  const mode = slot?.mode ?? 'auto';
                  const isExpanded = expandedSlot === key;
                  return (
                    <div
                      key={key}
                      className={cn(
                        'grid gap-3',
                        isExpanded
                          ? 'grid-cols-1 items-start'
                          : 'items-start lg:grid-cols-[200px_minmax(0,1fr)] lg:items-center',
                      )}
                    >
                      {!isExpanded ? (
                        <div className="pcs-card flex flex-col items-center justify-start gap-2 p-3">
                          <SlotPhoto
                            photo={photo}
                            mode={mode}
                            focus={photo ? focusById[photo.id] : undefined}
                            cropRect={cropRect}
                            onFocus={(focus) => {
                              if (photo)
                                setFocusById((current) => ({ ...current, [photo.id]: focus }));
                            }}
                            emptyLabel={t('create.noPhoto')}
                          />
                          <span className="text-sm font-bold">{label}</span>
                          <span className="text-[11px] text-[var(--muted)]">{modeLabel(mode)}</span>
                        </div>
                      ) : null}

                      <div
                        className={cn('flex flex-col items-center gap-3', isExpanded && 'w-full')}
                      >
                        {doc && previewIndex >= 0 ? (
                          <div
                            className={cn(
                              'relative w-full touch-manipulation select-none overflow-hidden',
                              isExpanded
                                ? 'max-w-[900px] xl:max-w-[1100px] 2xl:max-w-[1300px]'
                                : 'max-w-[600px] xl:max-w-[760px] 2xl:max-w-[1000px]',
                            )}
                            style={
                              rulerSize
                                ? {
                                    maxWidth: isExpanded
                                      ? 'min(100%, 1300px)'
                                      : `min(100%, 1000px, calc((100vh - 100px) * ${rulerSize.w / rulerSize.h}))`,
                                  }
                                : undefined
                            }
                            onClick={() => setSelectedElement(null)}
                          >
                            <PageThumb
                              doc={doc}
                              pageIndex={previewIndex}
                              widthPx={isExpanded ? 1400 : 1100}
                            />
                            {rulerSize ? (
                              <PageRuler widthMm={rulerSize.w} heightMm={rulerSize.h} />
                            ) : null}
                            {previewIndex >= 0 ? (
                              <button
                                type="button"
                                aria-label={isExpanded ? t('common.zoomOut') : t('common.zoomIn')}
                                onClick={() =>
                                  setExpandedSlot((current) => (current === key ? null : key))
                                }
                                className="absolute right-1 top-1 z-30 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface)]/90 text-[var(--text)] shadow-sm ring-1 ring-[var(--border)] transition hover:bg-[var(--surface)]"
                              >
                                {isExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                              </button>
                            ) : null}
                            {calendarRect && !calendarLayout.fullPage ? (
                              <CalendarDragOverlay
                                rect={calendarRect}
                                layout={calendarLayout}
                                onChange={setCalendarLayout}
                                onSelect={() => selectElement('calendar')}
                                active={selectedElement === 'calendar'}
                                moveLabel={t('create.calendarMove')}
                                resizeLabel={t('create.calendarResize')}
                              />
                            ) : null}
                            {badgeRect ? (
                              <BoxDragOverlay
                                rect={badgeRect}
                                active={selectedElement === 'badge'}
                                zIndex={30}
                                label={t('create.calendarMoveBadge')}
                                resizeLabel={t('create.calendarResize')}
                                onSelect={() => selectElement('badge')}
                                onChange={(box) => updateBadgeBox(key, box)}
                              />
                            ) : null}
                            {notesRect ? (
                              <BoxDragOverlay
                                rect={notesRect}
                                active={selectedElement === 'notes'}
                                zIndex={20}
                                label={t('create.notesMove')}
                                resizeLabel={t('create.notesResize')}
                                onSelect={() => selectElement('notes')}
                                onChange={(box) => updateNotesBox(key, box)}
                              />
                            ) : null}
                            {photoRect && selectedElement === 'photo' ? (
                              <BoxDragOverlay
                                rect={photoRect}
                                active
                                zIndex={15}
                                label={t('create.photoMove')}
                                resizeLabel={t('create.photoResize')}
                                onSelect={() => selectElement('photo')}
                                onChange={(box) => updatePhotoBox(key, box)}
                              />
                            ) : null}
                            {photoBox && hitPhoto ? (
                              <button
                                type="button"
                                aria-label={t('create.slotCropHint')}
                                className="absolute touch-manipulation cursor-crosshair rounded-sm border border-transparent transition-colors hover:border-[var(--primary)] hover:bg-[var(--primary)]/5"
                                style={photoBox}
                                onClick={(event) => {
                                  const rect = event.currentTarget.getBoundingClientRect();
                                  const u = Math.max(
                                    0,
                                    Math.min(1, (event.clientX - rect.left) / rect.width),
                                  );
                                  const v = Math.max(
                                    0,
                                    Math.min(1, (event.clientY - rect.top) / rect.height),
                                  );
                                  const crop =
                                    mode === 'auto' ? cropRect : { x: 0, y: 0, w: 1, h: 1 };
                                  if (!crop) return;
                                  setFocusById((current) => ({
                                    ...current,
                                    [hitPhoto.id]: {
                                      x: crop.x + u * crop.w,
                                      y: crop.y + v * crop.h,
                                    },
                                  }));
                                }}
                              />
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--muted)]">{t('create.noPhoto')}</span>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          <IconButton
                            label={t('create.uploadSlot')}
                            onClick={() => openUpload(key)}
                            disabled={busy}
                          >
                            <Upload size={15} />
                          </IconButton>
                          {(['fit', 'stretch', 'auto'] as const).map((option) => (
                            <IconButton
                              key={option}
                              label={modeLabel(option)}
                              active={mode === option}
                              onClick={() => setSlotMode(key, option)}
                            >
                              {modeIcon(option)}
                            </IconButton>
                          ))}
                          <IconButton
                            label={t('create.photoMove')}
                            active={selectedElement === 'photo'}
                            onClick={() => selectElement('photo')}
                          >
                            <Move size={15} />
                          </IconButton>
                          <span className="mx-1 h-5 w-px bg-[var(--border)]" />
                          <IconButton
                            label={t('create.removePhoto')}
                            danger
                            onClick={() => clearSlot(key)}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <aside className="h-fit space-y-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
              <div className="pcs-card space-y-4 p-3">
                <details
                  ref={appearanceRef}
                  open
                  className={cn(
                    'rounded-lg border border-[var(--border)] p-2',
                    selectedElement === 'calendar' && 'ring-2 ring-[var(--primary)]/35',
                  )}
                >
                  <summary className="cursor-pointer text-sm font-bold">
                    {t('create.calendarAppearance')}
                  </summary>
                  <div className="mt-3 space-y-3">
                    {selectedElement ? (
                      <p className="rounded-md bg-[var(--surface-2)] px-2 py-1 text-[11px] font-bold text-[var(--primary)]">
                        {selectedElement === 'calendar'
                          ? t('create.calendarProperties')
                          : selectedElement === 'badge'
                            ? t('create.badgeProperties')
                            : selectedElement === 'notes'
                              ? t('create.notesProperties')
                              : t('create.photoProperties')}
                      </p>
                    ) : null}
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={calendarLayout.photoUnderCalendar ?? false}
                        onChange={(event) =>
                          updateCalendarLayout({ photoUnderCalendar: event.target.checked })
                        }
                        className="accent-[var(--primary)]"
                      />
                      {t('create.calendarPhotoUnder')}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={calendarLayout.backgroundVisible ?? false}
                        onChange={(event) =>
                          updateCalendarLayout({
                            backgroundVisible: event.target.checked,
                            backgroundColor:
                              calendarLayout.backgroundColor ?? style?.palette.bg ?? '#fff6ec',
                          })
                        }
                        className="accent-[var(--primary)]"
                      />
                      {t('create.calendarBackground')}
                    </label>
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <span>{t('create.calendarBackgroundColor')}</span>
                      <input
                        type="color"
                        value={calendarLayout.backgroundColor ?? style?.palette.bg ?? '#fff6ec'}
                        onChange={(event) =>
                          updateCalendarLayout({
                            backgroundColor: event.target.value,
                            backgroundVisible: true,
                          })
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={calendarLayout.outlineEvents ?? false}
                        onChange={(event) =>
                          updateCalendarLayout({ outlineEvents: event.target.checked })
                        }
                        className="accent-[var(--primary)]"
                      />
                      {t('create.calendarOutlineEvents')}
                    </label>
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <span>{t('create.calendarTextColor')}</span>
                      <input
                        type="color"
                        value={calendarLayout.textColor ?? style?.palette.ink ?? '#1f2430'}
                        onChange={(event) =>
                          updateCalendarLayout({ textColor: event.target.value })
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <span>{t('create.calendarWeekendColor')}</span>
                      <input
                        type="color"
                        value={calendarLayout.weekendColor ?? style?.palette.accent2 ?? '#e11d48'}
                        onChange={(event) =>
                          updateCalendarLayout({ weekendColor: event.target.value })
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <span>{t('create.calendarEventColor')}</span>
                      <input
                        type="color"
                        value={calendarLayout.eventColor ?? style?.palette.accent2 ?? '#e11d48'}
                        onChange={(event) =>
                          updateCalendarLayout({ eventColor: event.target.value })
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-sm">
                      <span>{t('create.calendarGridColor')}</span>
                      <input
                        type="color"
                        value={calendarLayout.gridLineColor ?? style?.palette.line ?? '#e5e7eb'}
                        onChange={(event) =>
                          updateCalendarLayout({ gridLineColor: event.target.value })
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                      />
                    </label>
                    <label className="block">
                      <span className="pcs-label">
                        <span className="flex items-center justify-between gap-2">
                          <span>{t('create.calendarFontSize')}</span>
                          <span className="tabular-nums">
                            {Math.round((calendarLayout.fontScale ?? 1) * 100)}%
                          </span>
                        </span>
                      </span>
                      <input
                        type="range"
                        min={40}
                        max={500}
                        step={5}
                        value={Math.round((calendarLayout.fontScale ?? 1) * 100)}
                        onChange={(event) =>
                          updateCalendarLayout({ fontScale: Number(event.target.value) / 100 })
                        }
                        className="mt-1 w-full accent-[var(--primary)]"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={calendarLayout.fontBold ?? false}
                          onChange={(event) =>
                            updateCalendarLayout({ fontBold: event.target.checked })
                          }
                          className="accent-[var(--primary)]"
                        />
                        {t('create.calendarBold')}
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={calendarLayout.fontItalic ?? false}
                          onChange={(event) =>
                            updateCalendarLayout({ fontItalic: event.target.checked })
                          }
                          className="accent-[var(--primary)]"
                        />
                        {t('create.calendarItalic')}
                      </label>
                    </div>
                    <label className="block">
                      <span className="pcs-label">{t('create.calendarFont')}</span>
                      <select
                        className="pcs-input mt-1"
                        value={calendarLayout.fontFamily ?? CALENDAR_FONTS[0].value}
                        onChange={(event) =>
                          updateCalendarLayout({ fontFamily: event.target.value })
                        }
                      >
                        {CALENDAR_FONTS.map((font) => (
                          <option key={font.value} value={font.value}>
                            {font.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="pcs-label">{t('create.calendarLayer')}</span>
                      <select
                        className="pcs-input mt-1"
                        value={calendarLayout.layerOrder ?? 'calendar-front'}
                        onChange={(event) =>
                          updateCalendarLayout({
                            layerOrder: event.target.value as CalendarLayout['layerOrder'],
                          })
                        }
                      >
                        <option value="calendar-front">{t('create.calendarLayerCalendar')}</option>
                        <option value="photo-front">{t('create.calendarLayerPhoto')}</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="pcs-label">
                        <span className="flex items-center justify-between gap-2">
                          <span>{t('create.calendarRowGap')}</span>
                          <span className="tabular-nums">
                            {calendarLayout.rowGapMm ?? 0} {t('common.mm')}
                          </span>
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={0.5}
                        value={calendarLayout.rowGapMm ?? 0}
                        onChange={(event) =>
                          updateCalendarLayout({ rowGapMm: Number(event.target.value) })
                        }
                        className="mt-1 w-full accent-[var(--primary)]"
                      />
                    </label>
                    <label className="block">
                      <span className="pcs-label">
                        <span className="flex items-center justify-between gap-2">
                          <span>{t('create.calendarColumnGap')}</span>
                          <span className="tabular-nums">
                            {calendarLayout.columnGapMm ?? 0} {t('common.mm')}
                          </span>
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={8}
                        step={0.5}
                        value={calendarLayout.columnGapMm ?? 0}
                        onChange={(event) =>
                          updateCalendarLayout({ columnGapMm: Number(event.target.value) })
                        }
                        className="mt-1 w-full accent-[var(--primary)]"
                      />
                    </label>
                    <label className="block">
                      <span className="pcs-label">{t('create.calendarEmoji')}</span>
                      <input
                        className="pcs-input mt-1"
                        value={calendarLayout.emoji ?? ''}
                        maxLength={4}
                        placeholder="СЂСџР‹вЂљ"
                        onChange={(event) => updateCalendarLayout({ emoji: event.target.value })}
                      />
                    </label>
                    <div
                      ref={badgePanelRef}
                      className={cn(
                        'border-t border-[var(--border)] pt-3',
                        selectedElement === 'badge' &&
                          '-mx-1 rounded-lg bg-[var(--surface-2)]/60 px-1 ring-2 ring-[var(--primary)]/35',
                      )}
                    >
                      <span className="pcs-label">{t('create.calendarBadge')}</span>
                      <div className="mt-2 space-y-3">
                        <p className="text-[11px] leading-snug text-[var(--muted)]">
                          {t('create.calendarBadgeHint')}
                        </p>
                        <label className="block">
                          <span className="pcs-label">
                            <span className="flex items-center justify-between gap-2">
                              <span>{t('create.calendarBadgeWidth')}</span>
                              <span className="tabular-nums">
                                {Math.round((calendarLayout.badgeScaleX ?? 1) * 100)}%
                              </span>
                            </span>
                          </span>
                          <input
                            type="range"
                            min={50}
                            max={180}
                            step={5}
                            value={Math.round((calendarLayout.badgeScaleX ?? 1) * 100)}
                            onChange={(event) =>
                              updateCalendarLayout({
                                badgeScaleX: Number(event.target.value) / 100,
                              })
                            }
                            className="mt-1 w-full accent-[var(--primary)]"
                          />
                        </label>
                        <label className="block">
                          <span className="pcs-label">
                            <span className="flex items-center justify-between gap-2">
                              <span>{t('create.calendarBadgeHeight')}</span>
                              <span className="tabular-nums">
                                {Math.round((calendarLayout.badgeScaleY ?? 1) * 100)}%
                              </span>
                            </span>
                          </span>
                          <input
                            type="range"
                            min={50}
                            max={180}
                            step={5}
                            value={Math.round((calendarLayout.badgeScaleY ?? 1) * 100)}
                            onChange={(event) =>
                              updateCalendarLayout({
                                badgeScaleY: Number(event.target.value) / 100,
                              })
                            }
                            className="mt-1 w-full accent-[var(--primary)]"
                          />
                        </label>
                        <label className="block">
                          <span className="pcs-label">{t('create.calendarBadgeStyle')}</span>
                          <select
                            className="pcs-input mt-1"
                            value={
                              calendarLayout.badgeStyle ??
                              (style?.decor === 'brush'
                                ? 'brush'
                                : style?.decor === 'bar'
                                  ? 'bar'
                                  : 'pill')
                            }
                            onChange={(event) =>
                              updateCalendarLayout({
                                badgeStyle: event.target.value as CalendarLayout['badgeStyle'],
                              })
                            }
                          >
                            <option value="pill">{t('create.calendarBadgePill')}</option>
                            <option value="bar">{t('create.calendarBadgeBar')}</option>
                            <option value="brush">{t('create.calendarBadgeBrush')}</option>
                          </select>
                        </label>
                        <label className="flex items-center justify-between gap-2 text-sm">
                          <span>{t('create.calendarBadgeTextColor')}</span>
                          <input
                            type="color"
                            value={
                              calendarLayout.badgeTextColor ?? style?.palette.onAccent ?? '#ffffff'
                            }
                            onChange={(event) =>
                              updateCalendarLayout({ badgeTextColor: event.target.value })
                            }
                            className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-2 text-sm">
                          <span>{t('create.calendarBadgeColor')}</span>
                          <input
                            type="color"
                            value={calendarLayout.badgeColor ?? style?.palette.accent ?? '#d97742'}
                            onChange={(event) =>
                              updateCalendarLayout({ badgeColor: event.target.value })
                            }
                            className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
                          />
                        </label>
                        <label className="block">
                          <span className="pcs-label">
                            <span className="flex items-center justify-between gap-2">
                              <span>{t('create.calendarBadgeFontSize')}</span>
                              <span className="tabular-nums">
                                {Math.round((calendarLayout.badgeFontScale ?? 1) * 100)}%
                              </span>
                            </span>
                          </span>
                          <input
                            type="range"
                            min={50}
                            max={200}
                            step={5}
                            value={Math.round((calendarLayout.badgeFontScale ?? 1) * 100)}
                            onChange={(event) =>
                              updateCalendarLayout({
                                badgeFontScale: Number(event.target.value) / 100,
                              })
                            }
                            className="mt-1 w-full accent-[var(--primary)]"
                          />
                        </label>
                        <label className="block">
                          <span className="pcs-label">{t('create.calendarBadgeFont')}</span>
                          <select
                            className="pcs-input mt-1"
                            value={
                              calendarLayout.badgeFontFamily ??
                              calendarLayout.fontFamily ??
                              CALENDAR_FONTS[0].value
                            }
                            onChange={(event) =>
                              updateCalendarLayout({ badgeFontFamily: event.target.value })
                            }
                          >
                            {CALENDAR_FONTS.map((font) => (
                              <option key={font.value} value={font.value}>
                                {font.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={calendarLayout.badgeBold ?? true}
                              onChange={(event) =>
                                updateCalendarLayout({ badgeBold: event.target.checked })
                              }
                              className="accent-[var(--primary)]"
                            />
                            {t('create.calendarBadgeBold')}
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={calendarLayout.badgeItalic ?? false}
                              onChange={(event) =>
                                updateCalendarLayout({ badgeItalic: event.target.checked })
                              }
                              className="accent-[var(--primary)]"
                            />
                            {t('create.calendarBadgeItalic')}
                          </label>
                        </div>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={calendarLayout.showGridLines ?? style?.id === 'classic'}
                        onChange={(event) =>
                          updateCalendarLayout({ showGridLines: event.target.checked })
                        }
                        className="accent-[var(--primary)]"
                      />
                      {t('create.calendarGrid')}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={calendarLayout.showAdjacentDays ?? false}
                        onChange={(event) =>
                          updateCalendarLayout({ showAdjacentDays: event.target.checked })
                        }
                        className="accent-[var(--primary)]"
                      />
                      {t('create.calendarAdjacent')}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={calendarLayout.highlightToday ?? false}
                        onChange={(event) =>
                          updateCalendarLayout({ highlightToday: event.target.checked })
                        }
                        className="accent-[var(--primary)]"
                      />
                      {t('create.calendarToday')}
                    </label>
                    <label className="block">
                      <span className="pcs-label">{t('create.calendarAlign')}</span>
                      <select
                        className="pcs-input mt-1"
                        value={calendarLayout.numberAlign ?? 'center'}
                        onChange={(event) =>
                          updateCalendarLayout({
                            numberAlign: event.target.value as CalendarLayout['numberAlign'],
                          })
                        }
                      >
                        <option value="left">{t('create.calendarAlignLeft')}</option>
                        <option value="center">{t('create.calendarAlignCenter')}</option>
                      </select>
                    </label>
                  </div>
                </details>
                <label className="block">
                  <span className="pcs-label">{t('create.yearLabel')}</span>
                  <select
                    className="pcs-input mt-1"
                    value={year}
                    onChange={(event) => setYear(Number(event.target.value))}
                  >
                    {[2026, 2027, 2028].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="pcs-label">{t('create.titleLabel')}</span>
                  <input
                    className="pcs-input mt-1"
                    value={title}
                    maxLength={40}
                    placeholder={t('create.titlePlaceholder')}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>

                <details className="rounded-lg border border-[var(--border)] p-2">
                  <summary className="cursor-pointer text-sm font-bold">
                    {t('create.birthdaysTitle')}
                  </summary>
                  <div className="mt-2">
                    <button type="button" className="pcs-btn text-xs" onClick={addBirthday}>
                      <Plus size={14} /> {t('create.addBirthday')}
                    </button>
                    {birthdays.length ? (
                      <ul className="mt-2 space-y-2">
                        {birthdays.map((item) => (
                          <li key={item.id} className="space-y-1">
                            <input
                              className="pcs-input"
                              value={item.person}
                              maxLength={24}
                              placeholder={t('create.person')}
                              aria-label={t('create.person')}
                              onChange={(event) =>
                                updateBirthday(item.id, { person: event.target.value })
                              }
                            />
                            <div className="flex gap-1">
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
                                className="pcs-input w-16"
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
                                className="pcs-btn pcs-btn--ghost px-2"
                                aria-label={t('common.delete')}
                                onClick={() => removeBirthday(item.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </details>

                <details className="rounded-lg border border-[var(--border)] p-2">
                  <summary className="cursor-pointer text-sm font-bold">
                    {t('create.captionsTitle')}
                  </summary>
                  <div className="mt-2">
                    <button type="button" className="pcs-btn text-xs" onClick={addCaption}>
                      <Plus size={14} /> {t('create.addCaption')}
                    </button>
                    {captions.length ? (
                      <ul className="mt-2 space-y-2">
                        {captions.map((item) => (
                          <li key={item.id} className="space-y-1">
                            <input
                              className="pcs-input"
                              value={item.text}
                              maxLength={48}
                              placeholder={t('create.captionPlaceholder')}
                              aria-label={t('create.caption')}
                              onChange={(event) =>
                                updateCaption(item.id, { text: event.target.value })
                              }
                            />
                            <div className="flex gap-1">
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
                                className="pcs-btn pcs-btn--ghost px-2"
                                aria-label={t('common.delete')}
                                onClick={() => removeCaption(item.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </details>

                <p className="text-[11px] text-[var(--muted)]">{slotHint}</p>
                <p className="text-[11px] text-[var(--muted)]">{t('create.slotCropHint')}</p>
              </div>
            </aside>
          </div>
        </section>
      ) : null}

      {step === 3 && doc && currentPage ? (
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
                <ul className="flex-1 space-y-1 overflow-auto pb-3 [mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)]">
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
                    {formatLabel(profile.pageTrimMm)} {t('common.mm')} Р’В· {t('create.mug')}
                  </p>
                  <div className="mt-2 h-36 text-[var(--text)]">
                    <ScaleMockup page={profile.pageTrimMm} family={profile.family} />
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="sticky bottom-0 z-10 -mx-4 mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border)] bg-[var(--bg)]/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
            <button type="button" className="pcs-btn" onClick={() => setStep(2)}>
              <ArrowLeft size={15} /> {t('create.back')}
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
            {typeId ? t(`typeName.${typeId}`) : ''} Р’В·{' '}
            {profile ? formatLabel(profile.pageTrimMm) : ''} {t('common.mm')} Р’В·{' '}
            {style ? t(style.nameKey) : ''} Р’В· {year}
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
