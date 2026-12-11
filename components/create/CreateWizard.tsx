/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileDown,
  Loader2,
  Minus,
  SlidersHorizontal,
  Redo2,
  Undo2,
  MoveHorizontal,
  Plus,
  Shrink,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CoverPhotoSpec,
  CoverTextSpec,
  CustomObjects,
  ObjNode,
  ObjectEdit,
  ObjectEdits,
  Page,
  PhotoNode,
  PhotoRef,
  PosterOffsets,
  ProjectDoc,
} from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import type { PrintFamily, PrintProfile } from '@/types/print';
import { useT } from '@/components/ui/I18nProvider';
import {
  CALENDAR_STYLES,
  findStyle,
  STYLE_FONT,
  styleCalendarLayout,
  type StyleDef,
} from '@/core/templates/styles';
import { daysInMonth } from '@/core/calendar/calendarEngine';
import { PRINT_PROFILES, getProfile, mediaSize } from '@/core/print/printProfiles';
import { formatLabel } from '@/core/print/formats';
import { createDraftProject } from './draftProject';
import { applyCoverEdits } from './coverEdits';
import { applyPosterOffsets } from '@/core/templates/posterEdits';
import { generateDesign } from '@/core/templates/designGenerator';
import { photoManager } from '@/core/photos/photoManager';
import { demoPhotoRefs, importDemoPhotos, isDemoPhotoId } from '@/lib/demoPhotos';
import { DEMO_SOURCES } from '@/lib/photoLibrary';
import { analyzeDimensions, type FocusPoint } from '@/core/photo-analysis/photoAnalyzer';
import type { ContentRect } from '@/core/photo-analysis/autoCrop';
import { computeCrop, cropInsideContent } from '@/core/layout/cropEngine';
import { defaultPhotoFilters } from '@/core/photos/imagePipeline';
import {
  createCalendarNode,
  createDecorNode,
  createEmojiNode,
  createPhotoNode,
  createTableNode,
  createTextNode,
  PLACEHOLDER_PHOTO_ID,
} from '@/core/editor/nodeFactory';
import {
  applyObjectEdit,
  applyObjectEdits,
  clampTransformToPage,
  maxZ,
  objectKeyFor,
  pageKeyFor,
} from '@/core/editor/objectRules';
import { detectPhotoContent } from '@/lib/photoContent';
import { monthNameCapitalized } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import { loadPhotoImage, photoThumbUrl } from '@/lib/photoImages';
import { assetPath } from '@/lib/asset';
import { flags } from '@/lib/flags';
import { cn, uid } from '@/lib/utils';
import { PageThumb } from './PageThumb';
import { effectiveCropAspect, refitCrop } from '@/core/photos/cropModel';
import { PhotoEditorDialog, type PhotoEditValue } from './PhotoEditorDialog';
import { BoxDragOverlay } from './BoxDragOverlay';
import { ObjectEditor, type ObjectInsertType } from './ObjectEditor';
import { ObjectInspector } from './ObjectInspector';

const DRAFT_KEY = 'pcs.activeProject';
const HISTORY_MERGE_MS = 1000;

const DEMO_PHOTO_COUNT = 13;

const PHOTO_PATCH_FIELDS = [
  'photoId',
  'crop',
  'cropRect',
  'cropAuto',
  'contentRotation',
  'panX',
  'panY',
  'zoom',
  'filters',
] as const;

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
    profileIds: [
      'flip-desk-a5-210x148',
      'flip-desk-euro-210x99',
      'flip-desk-a6-148x105',
      'flip-desk-a4-210x110',
      'flip-desk-classic-210x120',
    ],
  },
  {
    id: 'poster',
    family: 'poster',
    profileIds: ['poster-a3-year', 'poster-a2-year', 'poster-a0-year'],
  },
];

const STEPS = [
  { n: 1, key: 'create.stepFormat' },
  { n: 2, key: 'create.stepEditor' },
  { n: 3, key: 'create.stepDownload' },
] as const;

type EditorTab = 'photos' | 'design' | 'events';

const EDITOR_TABS: { id: EditorTab; key: string }[] = [
  { id: 'photos', key: 'create.tabPhotos' },
  { id: 'design', key: 'create.tabDesign' },
  { id: 'events', key: 'create.tabEvents' },
];

const PREVIEW_STYLE = 'warm';

interface EditorSnapshot {
  typeId: TypeId | null;
  profileId: string | null;
  photos: PhotoRef[];
  photoSource: 'demo' | 'own';
  styleId: string;
  calendarLayout: CalendarLayout;
  title: string;
  year: number;
  birthdays: BirthdayDraft[];
  holidays: HolidayDraft[];
  captions: CaptionDraft[];
  slotState: SlotStateMap;
  focusById: Record<string, FocusPoint>;
  objectEdits?: ObjectEdits;
  customObjects?: CustomObjects;
  coverTexts?: CoverTextSpec[];
  coverPhoto?: CoverPhotoSpec;
  posterOffsets?: PosterOffsets;
}

function structuralSignature(snapshot: EditorSnapshot): string {
  const edits: ObjectEdits = snapshot.objectEdits ?? {};
  const hiddenEdits = Object.entries(edits)
    .flatMap(([pageKey, pageEdits]) =>
      Object.entries(pageEdits)
        .filter(([, edit]) => edit.visible === false)
        .map(([objectKey]) => `${pageKey}/${objectKey}`),
    )
    .sort()
    .join('|');
  const customStates = Object.values(snapshot.customObjects ?? {})
    .flat()
    .map((node) => `${node.id}:${node.visible === false ? 0 : 1}`)
    .sort()
    .join('|');
  return `${hiddenEdits}||${customStates}`;
}

function sameSnapshot(a: EditorSnapshot, b: EditorSnapshot): boolean {
  if (a.typeId !== b.typeId || a.profileId !== b.profileId || a.photoSource !== b.photoSource) {
    return false;
  }
  if (a.photos !== b.photos) return false;
  if (a.styleId !== b.styleId || a.title !== b.title || a.year !== b.year) return false;
  if (a.calendarLayout !== b.calendarLayout) return false;
  if (a.birthdays !== b.birthdays || a.captions !== b.captions || a.holidays !== b.holidays) {
    return false;
  }
  if (a.slotState !== b.slotState || a.focusById !== b.focusById) return false;
  if (a.objectEdits !== b.objectEdits || a.customObjects !== b.customObjects) return false;
  if (a.coverTexts !== b.coverTexts || a.coverPhoto !== b.coverPhoto) return false;
  if (a.posterOffsets !== b.posterOffsets) return false;
  return true;
}

const DEFAULT_PROFILE = 'flip-a4-portrait-wall';

const CALENDAR_BADGE_STYLES = [
  { value: 'pill', labelKey: 'create.calendarBadgePill' },
  { value: 'bar', labelKey: 'create.calendarBadgeBar' },
  { value: 'brush', labelKey: 'create.calendarBadgeBrush' },
  { value: 'rounded', labelKey: 'create.badgeStyleRounded' },
  { value: 'outline', labelKey: 'create.badgeStyleOutline' },
  { value: 'underline', labelKey: 'create.badgeStyleUnderline' },
  { value: 'tag', labelKey: 'create.badgeStyleTag' },
  { value: 'shadow', labelKey: 'create.badgeStyleShadow' },
  { value: 'double', labelKey: 'create.badgeStyleDouble' },
  { value: 'flag', labelKey: 'create.badgeStyleFlag' },
  { value: 'oval', labelKey: 'create.badgeStyleOval' },
  { value: 'split', labelKey: 'create.badgeStyleSplit' },
] as const;

const CALENDAR_FONTS = [
  { value: 'Nunito, Segoe UI, Arial, sans-serif', label: 'Nunito' },
  { value: "'PCS Lora', Georgia, serif", label: 'Lora' },
  { value: "'PCS Montserrat', 'Segoe UI', sans-serif", label: 'Montserrat' },
  { value: "'PCS Playfair', 'Times New Roman', serif", label: 'Playfair Display' },
  { value: "'PCS Rubik', 'Segoe UI', sans-serif", label: 'Rubik' },
  { value: "'PCS Caveat', 'Comic Sans MS', cursive", label: 'Caveat' },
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

interface HolidayDraft {
  id: string;
  label: string;
  month: number;
  day: number;
}

interface CaptionDraft {
  id: string;
  text: string;
  month: number;
}

type SlotMode = 'fit' | 'stretch' | 'auto';

type PhotoCropRect = { x: number; y: number; w: number; h: number };

interface SlotConfig {
  photoId?: string;
  mode: SlotMode;
  /** Manual crop window inside the source image, normalised 0..1. */
  crop?: PhotoCropRect;
  /** Horizon rotation in degrees, -15..15. */
  rotation?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  blur?: number;
  grayscale?: number;
  sepia?: number;
  hueRotate?: number;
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
  if (!photos.length) return next;
  keys.forEach((key, index) => {
    const photo = photos[index % photos.length];
    next[key] = photo ? { photoId: photo.id, mode: 'auto' } : { mode: 'auto' };
  });
  return next;
}

function slotEditsFromNode(node: PhotoNode): Partial<SlotConfig> {
  const filters = node.filters;
  const adjusted = Boolean(
    filters &&
    ((filters.brightness ?? 1) !== 1 ||
      (filters.contrast ?? 1) !== 1 ||
      (filters.saturation ?? 1) !== 1 ||
      (filters.blur ?? 0) !== 0 ||
      (filters.grayscale ?? 0) !== 0 ||
      (filters.sepia ?? 0) !== 0 ||
      (filters.hueRotate ?? 0) !== 0),
  );
  return {
    ...(node.cropRect && !node.cropAuto ? { crop: { ...node.cropRect } } : {}),
    ...(node.contentRotation ? { rotation: node.contentRotation } : {}),
    ...(adjusted && filters
      ? {
          brightness: filters.brightness,
          contrast: filters.contrast,
          saturation: filters.saturation,
          blur: filters.blur,
          grayscale: filters.grayscale,
          sepia: filters.sepia,
          hueRotate: filters.hueRotate,
        }
      : {}),
  };
}

function slotModeFromNode(node: PhotoNode): SlotMode {
  if (node.crop === 'contain') return 'fit';
  if (node.crop === 'stretch') return 'stretch';
  return 'auto';
}

function slotsFromDoc(doc: ProjectDoc): SlotStateMap {
  const byId = new Map(doc.photos.map((photo) => [photo.id, photo]));
  const next: SlotStateMap = {};
  doc.pages.forEach((page) => {
    const photos = page.objects.filter(
      (node): node is PhotoNode => node.kind === 'photo' && Boolean(node.photoId),
    );
    if (!photos.length) return;
    if (page.role === 'poster') {
      photos.forEach((node, index) => {
        next[slotKeyForMonth(index)] = {
          photoId: node.photoId,
          mode: slotModeFromNode(node),
          ...slotEditsFromNode(node),
        };
      });
      return;
    }
    const node = photos[0]!;
    const key =
      page.role === 'cover'
        ? 'cover'
        : page.month !== undefined
          ? slotKeyForMonth(page.month)
          : null;
    if (!key || !byId.has(node.photoId)) return;
    next[key] = { photoId: node.photoId, mode: slotModeFromNode(node), ...slotEditsFromNode(node) };
  });
  return next;
}

function applySlotCrops(
  doc: ProjectDoc,
  slots: SlotStateMap,
  photos: PhotoRef[],
  focusById: Record<string, FocusPoint>,
  contentRects: Record<string, ContentRect> = {},
): ProjectDoc {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));

  const applyNode = (node: ObjNode, key: string): ObjNode => {
    const slot = slots[key];
    if (!slot || node.kind !== 'photo') return node;
    const rotation = slot.rotation ?? 0;
    const adjusted =
      slot.brightness !== undefined ||
      slot.contrast !== undefined ||
      slot.saturation !== undefined ||
      slot.blur !== undefined ||
      slot.grayscale !== undefined ||
      slot.sepia !== undefined ||
      slot.hueRotate !== undefined;
    const filters = adjusted
      ? {
          ...defaultPhotoFilters(),
          brightness: slot.brightness ?? 1,
          contrast: slot.contrast ?? 1,
          saturation: slot.saturation ?? 1,
          blur: slot.blur ?? 0,
          grayscale: slot.grayscale ?? 0,
          sepia: slot.sepia ?? 0,
          hueRotate: slot.hueRotate ?? 0,
        }
      : node.filters;
    const base: PhotoNode = {
      ...node,
      ...(filters ? { filters } : {}),
      ...(rotation !== 0 ? { contentRotation: rotation } : {}),
    };
    if (slot.mode === 'fit') {
      return { ...base, crop: 'contain' as const, cropRect: undefined, panX: 0, panY: 0, zoom: 1 };
    }
    if (slot.mode === 'stretch') {
      return { ...base, crop: 'stretch' as const, cropRect: undefined, panX: 0, panY: 0, zoom: 1 };
    }
    const ref = byId.get(node.photoId);
    const frameAspect = effectiveCropAspect(node.transform.w, node.transform.h, rotation);
    if (slot.crop) {
      const imageAspect = ref && ref.height ? ref.width / ref.height : 0;
      return {
        ...base,
        crop: 'cover' as const,
        cropRect: imageAspect ? refitCrop(slot.crop, imageAspect, frameAspect) : slot.crop,
        cropAuto: false,
        panX: 0,
        panY: 0,
        zoom: 1,
      };
    }
    if (!ref) return base;
    const content = contentRects[node.photoId];
    if (content) {
      return {
        ...base,
        crop: 'cover' as const,
        cropRect: cropInsideContent({
          imageWidth: ref.width,
          imageHeight: ref.height,
          content,
          frameAspect,
          focus: focusById[node.photoId],
        }),
        cropAuto: true,
        panX: 0,
        panY: 0,
        zoom: 1,
      };
    }
    const analysis = analyzeDimensions(node.photoId, ref.width, ref.height);
    const crop = computeCrop({
      photo: analysis,
      frameAspect,
      frameWidthMm: node.transform.w,
      frameHeightMm: node.transform.h,
      focus: focusById[node.photoId],
    });
    return {
      ...base,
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

function sanitizeFilePart(value: string): string {
  return value
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `Перекидной A4 вертикальный - Ивановы - 2027.pdf` */
function pdfFileName(typeLabel: string, caption: string, year: number): string {
  const yearLabel = String(year);
  const captionPart = sanitizeFilePart(caption);
  const parts = [
    sanitizeFilePart(typeLabel),
    captionPart === yearLabel ? '' : captionPart,
    yearLabel,
  ];
  const name = parts.filter(Boolean).join(' - ').slice(0, 120).trim();
  return `${name || `calendar-${year}`}.pdf`;
}

function pageLabel(page: Page, locale: 'ru' | 'en', t: (key: string) => string): string {
  if (page.role === 'month') return monthNameCapitalized(page.month ?? 0, locale);
  if (page.role === 'cover') return t('create.cover');
  if (page.role === 'final') return t('create.final');
  if (page.role === 'poster') return t('create.poster');
  if (page.role === 'base') return t('create.base');
  if (page.role === 'backing') return t('create.backing');
  if (page.role === 'ribbon') return monthNameCapitalized(page.month ?? 0, locale);
  return t('create.page');
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="pcs-label">
        <span className="flex items-center justify-between gap-2">
          <span>{label}</span>
          <span className="tabular-nums">
            {value}
            {suffix}
          </span>
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full accent-[var(--primary)]"
      />
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-sm">
      <span>{label}</span>
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
      />
    </label>
  );
}

function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-[var(--primary)]"
      />
      {label}
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="pcs-label">{label}</span>
      <select
        aria-label={label}
        className="pcs-input mt-1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {children}
      </select>
    </label>
  );
}

function SlotPhoto({
  photo,
  mode,
  cropRect,
  emptyLabel,
  compact = false,
  openLabel,
  onOpen,
}: {
  photo?: PhotoRef;
  mode: SlotMode;
  cropRect?: { x: number; y: number; w: number; h: number };
  emptyLabel: string;
  compact?: boolean;
  openLabel?: string;
  onOpen?: () => void;
}) {
  const [thumb, setThumb] = useState<{ id: string; url: string } | null>(null);
  const previewW = compact ? 96 : 140;
  const previewH = compact ? 120 : 180;

  useEffect(() => {
    if (!photo) return;
    let cancelled = false;
    void photoThumbUrl(photo.id).then((next) => {
      if (!cancelled && next) setThumb({ id: photo.id, url: next });
    });
    return () => {
      cancelled = true;
    };
  }, [photo]);

  const url = photo && thumb?.id === photo.id ? thumb.url : null;

  const aspect = photo && photo.width && photo.height ? photo.width / photo.height : 1;
  const containerAspect = previewW / previewH;
  const drawnW = aspect > containerAspect ? previewW : previewH * aspect;
  const drawnH = aspect > containerAspect ? previewW / aspect : previewH;
  const offsetX = (previewW - drawnW) / 2;
  const offsetY = (previewH - drawnH) / 2;
  const frame = cropRect
    ? {
        left: offsetX + cropRect.x * drawnW,
        top: offsetY + cropRect.y * drawnH,
        width: cropRect.w * drawnW,
        height: cropRect.h * drawnH,
      }
    : null;
  const className =
    'relative shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)]';
  const content = (
    <>
      {photo && url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full"
          style={{ objectFit: 'contain' }}
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center px-2 text-center text-xs text-[var(--muted)]">
          {emptyLabel}
        </span>
      )}
      {photo && url && mode === 'auto' && frame ? (
        <span
          aria-hidden
          data-testid="slot-crop-frame"
          className="pointer-events-none absolute rounded-[3px] border-2 border-white/90"
          style={{ ...frame, boxShadow: '0 0 0 9999px rgba(17, 24, 39, 0.28)' }}
        />
      ) : null}
    </>
  );
  if (!photo || !onOpen) {
    return (
      <div className={className} style={{ width: previewW, height: previewH }}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(className, 'transition hover:ring-2 hover:ring-[var(--primary)]/50')}
      style={{ width: previewW, height: previewH }}
      aria-label={openLabel}
      title={openLabel}
    >
      {content}
    </button>
  );
}

function TrayPhoto({
  photo,
  active,
  uses,
  label,
  disabled,
  onPick,
}: {
  photo: PhotoRef;
  active: boolean;
  uses: number;
  label: string;
  disabled: boolean;
  onPick: () => void;
}) {
  const [thumb, setThumb] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void photoThumbUrl(photo.id).then((next) => {
      if (!cancelled && next) setThumb({ id: photo.id, url: next });
    });
    return () => {
      cancelled = true;
    };
  }, [photo]);
  const url = thumb?.id === photo.id ? thumb.url : null;
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        'relative aspect-square overflow-hidden rounded-lg bg-[var(--surface-2)] ring-offset-1 transition',
        active ? 'ring-[3px] ring-[var(--primary)]' : 'hover:ring-2 hover:ring-[var(--primary)]/50',
        disabled && 'cursor-default hover:ring-0',
      )}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="h-full w-full object-cover"
        />
      ) : null}
      {uses > 0 ? (
        <span className="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 text-[10px] font-bold text-white">
          ×{uses}
        </span>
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
      <span className="pointer-events-none absolute right-full top-1/2 z-20 mr-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-[var(--text)] px-2 py-0.5 text-xs font-medium text-[var(--surface)] opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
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
  posterKey: string;
  busy: boolean;
  modeLabel: (mode: SlotMode) => string;
  modeIcon: (mode: SlotMode) => ReactNode;
  cropRectFor: (key: string) => { x: number; y: number; w: number; h: number } | undefined;
  onEditPhoto: (key: string) => void;
  onSelectPoster: (key: string) => void;
  onUpload: (key: string) => void;
  onMode: (key: string, mode: SlotMode) => void;
  onRemove: (key: string) => void;
  onMoveOffset: (key: string, dx: number, dy: number) => void;
  onResetOffset: (key: string) => void;
}

function PosterEditor({
  doc,
  profile,
  pageIndex,
  slotKeys,
  slotState,
  photos,
  locale,
  posterKey,
  busy,
  modeLabel,
  modeIcon,
  cropRectFor,
  onEditPhoto,
  onSelectPoster,
  onUpload,
  onMode,
  onRemove,
  onMoveOffset,
  onResetOffset,
}: PosterEditorProps) {
  const { t } = useT();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const changeZoom = (next: number) => {
    setZoom(next);
    requestAnimationFrame(() => {
      const element = scrollRef.current;
      if (!element) return;
      element.scrollLeft = Math.max(0, (element.scrollWidth - element.clientWidth) / 2);
      element.scrollTop = Math.max(0, (element.scrollHeight - element.clientHeight) / 2);
    });
  };
  const activeSlot = slotState[posterKey];
  const activeMode = activeSlot?.mode ?? 'auto';
  const activeLabel = monthNameCapitalized(Number(posterKey.replace('month-', '')), locale);
  const posterPage = doc.pages[pageIndex];
  const posterSize = profile.pageTrimMm;
  const posterElements = posterPage
    ? [
        ...posterPage.objects
          .filter((object) => object.kind === 'photo')
          .map((object, index) => ({
            key: 'photo-' + index,
            kind: 'photo' as const,
            rect: {
              x: Math.max(0, Math.min(1, object.transform.x / posterSize.w)),
              y: Math.max(0, Math.min(1, object.transform.y / posterSize.h)),
              w: Math.max(0.01, Math.min(1, object.transform.w / posterSize.w)),
              h: Math.max(0.01, Math.min(1, object.transform.h / posterSize.h)),
            },
          })),
        ...posterPage.objects
          .filter((object) => object.kind === 'calendar')
          .map((object, index) => ({
            key: 'calendar-' + index,
            kind: 'calendar' as const,
            rect: {
              x: Math.max(0, Math.min(1, object.transform.x / posterSize.w)),
              y: Math.max(0, Math.min(1, object.transform.y / posterSize.h)),
              w: Math.max(0.01, Math.min(1, object.transform.w / posterSize.w)),
              h: Math.max(0.01, Math.min(1, object.transform.h / posterSize.h)),
            },
          })),
      ]
    : [];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)] 2xl:grid-cols-[440px_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <span className="pcs-label">{t('create.photosTitle')}</span>
          <span className="text-xs text-[var(--muted)]">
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
                  cropRect={cropRectFor(key)}
                  emptyLabel={t('create.noPhoto')}
                />
                <div className="mt-1 flex min-w-0 items-center justify-between gap-1">
                  <span className="truncate text-xs font-bold">{label}</span>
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
          <IconButton
            label={t('create.photoEdit')}
            disabled={!activeSlot?.photoId}
            onClick={() => onEditPhoto(posterKey)}
          >
            <SlidersHorizontal size={14} />
          </IconButton>
          <span className="mx-1 h-5 w-px bg-[var(--border)]" />
          <IconButton label={t('create.removePhoto')} danger onClick={() => onRemove(posterKey)}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>
      <div className="flex w-full min-w-0 flex-col items-center gap-2">
        {pageIndex >= 0 ? (
          <div className="relative w-full min-w-0">
            <div
              ref={scrollRef}
              className="max-h-[calc(100vh-220px)] w-full overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40"
            >
              <div
                className="relative ml-6 mt-5 touch-manipulation select-none"
                style={{ width: `calc(${zoom * 100}% - 1.75rem)` }}
              >
                <div className="relative overflow-hidden">
                  <PageThumb
                    doc={doc}
                    pageIndex={pageIndex}
                    widthPx={Math.min(2400, 1200 * zoom)}
                  />
                  {posterElements.map((element) => (
                    <BoxDragOverlay
                      key={element.key}
                      rect={element.rect}
                      active={selectedKey === element.key}
                      moveOnly
                      zIndex={element.kind === 'photo' ? 30 : 31}
                      label={
                        element.kind === 'photo' ? t('create.photoMove') : t('create.calendarMove')
                      }
                      resizeLabel={t('create.calendarResize')}
                      onSelect={() => setSelectedKey(element.key)}
                      onChange={(next) =>
                        onMoveOffset(element.key, next.x - element.rect.x, next.y - element.rect.y)
                      }
                      onReset={() => onResetOffset(element.key)}
                      resetLabel={t('create.blockReset')}
                    />
                  ))}
                </div>
                <span className="pointer-events-none absolute -top-5 left-0 right-0 text-center text-xs font-semibold text-[var(--muted)]">
                  {Math.round(profile.pageTrimMm.w)} {t('common.mm')}
                </span>
                <span className="pointer-events-none absolute -left-6 top-0 bottom-0 flex w-6 items-center justify-center">
                  <span className="-rotate-90 whitespace-nowrap text-xs font-semibold text-[var(--muted)]">
                    {Math.round(profile.pageTrimMm.h)} {t('common.mm')}
                  </span>
                </span>
              </div>
            </div>
            <div className="absolute right-2 top-2 z-50 flex flex-col items-center gap-1">
              <button
                type="button"
                aria-label={t('create.posterZoomIn')}
                onClick={() => changeZoom(Math.min(4, zoom + 1))}
                disabled={zoom >= 4}
                className="pcs-zoom inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface)]/90 text-[var(--text)] shadow-sm ring-1 ring-[var(--border)] transition hover:bg-[var(--surface-2)] disabled:opacity-40"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                aria-label={t('create.posterZoomOut')}
                onClick={() => changeZoom(Math.max(1, zoom - 1))}
                disabled={zoom <= 1}
                className="pcs-zoom inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface)]/90 text-[var(--text)] shadow-sm ring-1 ring-[var(--border)] transition hover:bg-[var(--surface-2)] disabled:opacity-40"
              >
                <Minus size={14} />
              </button>
              <span className="rounded-full bg-[var(--surface)]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted)] ring-1 ring-[var(--border)]">
                {zoom * 100}%
              </span>
            </div>
          </div>
        ) : null}
        <p className="max-w-[720px] text-center text-xs leading-snug text-[var(--muted)]">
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
  const savedStyle = initialProject?.meta.styleId ?? '';
  const initialProjectStyle = CALENDAR_STYLES.some((style) => style.id === savedStyle)
    ? savedStyle
    : initialHasStyle
      ? initialStyle
      : PREVIEW_STYLE;

  const [step, setStep] = useState<number>(initialProject ? 2 : initialHasStyle ? 2 : 1);
  const [typeId, setTypeId] = useState<TypeId | null>(
    initialProject
      ? (TYPES.find((type) => type.profileIds.includes(initialProject.printProfileId))?.id ?? null)
      : 'flip',
  );
  const [profileId, setProfileId] = useState<string | null>(
    initialProject?.printProfileId ?? DEFAULT_PROFILE,
  );
  const [styleId, setStyleId] = useState<string>(initialProjectStyle);
  const [printMargins, setPrintMargins] = useState<'bleed' | 'none'>(
    initialProject?.meta.printMargins === 'none' ? 'none' : 'bleed',
  );
  const [coverTexts, setCoverTexts] = useState<CoverTextSpec[] | undefined>(
    initialProject?.meta.coverTexts,
  );
  const [coverPhoto, setCoverPhoto] = useState<CoverPhotoSpec | undefined>(
    initialProject?.meta.coverPhoto,
  );
  const [posterOffsets, setPosterOffsets] = useState<PosterOffsets | undefined>(
    initialProject?.meta.posterOffsets,
  );
  const [objectEdits, setObjectEdits] = useState<ObjectEdits | undefined>(
    initialProject?.meta.objectEdits,
  );
  const [customObjects, setCustomObjects] = useState<CustomObjects | undefined>(
    initialProject?.meta.customObjects,
  );
  const [photos, setPhotos] = useState<PhotoRef[]>(() =>
    initialProject ? initialProject.photos : demoPhotoRefs(DEMO_SOURCES.slice(0, DEMO_PHOTO_COUNT)),
  );
  const [photoSource, setPhotoSource] = useState<'demo' | 'own'>(initialProject ? 'own' : 'demo');
  const [title, setTitle] = useState(initialProject?.meta.title ?? '');
  const [birthdays, setBirthdays] = useState<BirthdayDraft[]>(() =>
    (initialProject?.events ?? [])
      .filter((event) => event.kind === 'birthday' && Boolean(event.person?.trim()))
      .map((event) => ({
        id: event.id,
        person: event.person?.trim() ?? '',
        month: event.date.month,
        day: event.date.day,
      })),
  );
  const [holidays, setHolidays] = useState<HolidayDraft[]>(() =>
    (initialProject?.events ?? [])
      .filter((event) => event.kind === 'holiday')
      .map((event) => ({
        id: event.id,
        label: (event.label ?? event.person ?? '').trim(),
        month: event.date.month,
        day: event.date.day,
      })),
  );
  const [captions, setCaptions] = useState<CaptionDraft[]>(() => {
    const monthNoteTexts = (initialProject?.pages ?? [])
      .filter((page) => page.role === 'month' && page.month !== undefined)
      .flatMap((page) =>
        page.objects
          .filter(
            (node): node is Extract<ObjNode, { kind: 'text' }> =>
              node.name === 'month-note' && node.kind === 'text',
          )
          .map((node) => ({
            id: node.id,
            text: node.text,
            month: page.month ?? 0,
          })),
      );
    const birthdayTexts = new Set(
      (initialProject?.events ?? [])
        .filter((event) => event.kind === 'birthday')
        .map((event) => `🎂 ${event.date.day} · ${event.person ?? ''}`),
    );
    return monthNoteTexts.filter((note) => note.text && !birthdayTexts.has(note.text));
  });
  const [busy, setBusy] = useState(false);
  const [draftId] = useState(() => uid('project'));
  const [banner, setBanner] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [editorTab, setEditorTab] = useState<EditorTab>('photos');
  const [photoEditorKey, setPhotoEditorKey] = useState<string | null>(null);
  const [objectPhotoEdit, setObjectPhotoEdit] = useState<{
    pageIndex: number;
    objectIndex: number;
  } | null>(null);
  const [posterFocusKey, setPosterFocusKey] = useState('month-0');
  const [objectSelection, setObjectSelection] = useState<number | null>(null);
  const [editingTextIndex, setEditingTextIndex] = useState<number | null>(null);
  const [textSelection, setTextSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [demoLoaded, setDemoLoaded] = useState(true);
  const [focusById, setFocusById] = useState<Record<string, FocusPoint>>({});
  const [year, setYear] = useState(initialProject?.calendar.year ?? 2027);
  const [calendarLayout, setCalendarLayout] = useState<CalendarLayout>(
    initialProject?.calendar.layout ?? styleCalendarLayout(initialProjectStyle),
  );
  const [slotState, setSlotState] = useState<SlotStateMap>(() =>
    initialProject
      ? slotsFromDoc(initialProject)
      : buildSlotState(slotKeysFor(profileId ? getProfile(profileId) : null), photos),
  );
  const [contentRects, setContentRects] = useState<Record<string, ContentRect>>({});
  const contentRectsRef = useRef<Record<string, ContentRect>>({});
  const [loadedDoc, setLoadedDoc] = useState<ProjectDoc | null>(null);
  const [past, setPast] = useState<EditorSnapshot[]>([]);
  const [future, setFuture] = useState<EditorSnapshot[]>([]);
  const snapshotRef = useRef<EditorSnapshot | null>(null);
  const historyGuard = useRef(false);
  const lastHistoryPush = useRef<{ at: number; keys: string }>({ at: 0, keys: '' });

  const fileRef = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<string | 'all' | null>(null);
  const demoImportStarted = useRef(false);
  const ownChosenRef = useRef(false);
  const profileIdRef = useRef<string | null>(profileId);
  const demoPromiseRef = useRef<Promise<PhotoRef[]> | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const selectObject = (index: number | null) => {
    setObjectSelection(index);
    setEditingTextIndex(null);
    setTextSelection({ start: 0, end: 0 });
  };

  const editTextObject = (index: number | null) => {
    if (index === null) {
      setEditingTextIndex(null);
      return;
    }
    setObjectSelection(index);
    setEditingTextIndex(index);
    setTextSelection({ start: 0, end: 0 });
  };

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
    () => [
      ...birthdays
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
      ...holidays
        .filter((item) => item.label.trim())
        .map((item) => ({
          id: item.id,
          kind: 'holiday' as const,
          label: item.label.trim(),
          date: { month: item.month, day: item.day },
          repeatYearly: true,
          display: 'label' as const,
          icon: 'holiday',
        })),
    ],
    [birthdays, holidays],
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
    const buildProfile = getProfile(profileId);
    const base = createDraftProject({
      profile: buildProfile,
      year,
      firstMonth: 0,
      weekStartsOn: 1,
      locale,
      auto: false,
      photos,
      slotPhotos,
      title: title.trim() || undefined,
      styleId,
      printMargins,
      coverTexts,
      coverPhoto,
      posterOffsets,
      events: draftEvents,
      captions: draftCaptions,
      calendarLayout,
      objectEdits,
      customObjects,
    });
    const composed = applyPosterOffsets(
      applyCoverEdits(
        applySlotCrops({ ...base, id: draftId }, slotState, photos, focusById, contentRects),
        coverTexts,
        coverPhoto,
        { year, title: title.trim() },
      ),
      posterOffsets,
    );
    return applyObjectEdits(
      composed,
      buildProfile.pageTrimMm,
      objectEdits,
      customObjects,
      (page) =>
        buildProfile.components.find((component) => component.kind === page.components.kind)
          ?.trimMm ?? buildProfile.pageTrimMm,
    );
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
    contentRects,
    calendarLayout,
    printMargins,
    coverTexts,
    coverPhoto,
    posterOffsets,
    objectEdits,
    customObjects,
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
    if (node.cropRect) return node.cropRect;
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

  const previewCalendarLayout = useMemo(() => styleCalendarLayout(PREVIEW_STYLE), []);

  const showHint = (message: string) => {
    setHint(message);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), 2600);
  };

  const objectPageSize = profile?.pageTrimMm ?? { w: 1, h: 1 };
  const objectPageSizeFor = (pageIndex: number) => {
    const page = doc?.pages[pageIndex];
    if (!profile || !page) return objectPageSize;
    return (
      profile.components.find((component) => component.kind === page.components.kind)?.trimMm ??
      objectPageSize
    );
  };

  const applyGeneratedDesign = () => {
    if (!profile) return;
    const landscapePhotoShare = photos.length
      ? photos.filter((photo) => photo.width >= photo.height).length / photos.length
      : 0;
    const design = generateDesign({
      profile,
      seed: Math.floor(Math.random() * 1_000_000_000),
      landscapePhotoShare,
      photoCount: photos.length,
    });
    setStyleId(design.styleId);
    setCalendarLayout(design.calendarLayout);
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
    showHint(t('create.aiDesignDone', { name: t(`styleName.${design.styleId}`) }));
  };

  const patchObject = (
    pageIndex: number,
    objectIndex: number,
    node: ObjNode,
    edit: ObjectEdit,
    custom: boolean,
  ) => {
    if (!doc) return;
    const key = pageKeyFor(doc, pageIndex);
    const pageSize = objectPageSizeFor(pageIndex);
    if (custom) {
      setCustomObjects((current) => {
        const next = current ?? {};
        const list = next[key] ?? [];
        return {
          ...next,
          [key]: list.map((item) => {
            if (item.id !== node.id) return item;
            const patched = edit.patch as { photoId?: string } | undefined;
            const photoId = item.kind === 'photo' ? (patched?.photoId ?? item.photoId) : undefined;
            const ref = photoId ? photos.find((photo) => photo.id === photoId) : undefined;
            return applyObjectEdit(
              item,
              edit,
              pageSize,
              ref && ref.height > 0 ? ref.width / ref.height : undefined,
            );
          }),
        };
      });
      return;
    }
    const objectKey = objectKeyFor(node, objectIndex);
    setObjectEdits((current) => {
      const next = current ?? {};
      const pageEdits = next[key] ?? {};
      const previous = pageEdits[objectKey] ?? {};
      return {
        ...next,
        [key]: {
          ...pageEdits,
          [objectKey]: {
            ...previous,
            ...(edit.transform ? { transform: edit.transform } : {}),
            ...(edit.visible !== undefined ? { visible: edit.visible } : {}),
            ...(edit.locked !== undefined ? { locked: edit.locked } : {}),
            ...(edit.opacity !== undefined ? { opacity: edit.opacity } : {}),
            ...(edit.z !== undefined ? { z: edit.z } : {}),
            ...(edit.patch ? { patch: { ...(previous.patch ?? {}), ...edit.patch } } : {}),
          },
        },
      };
    });
  };

  const deleteObject = (pageIndex: number, objectIndex: number, node: ObjNode, custom: boolean) => {
    if (!doc) return;
    const key = pageKeyFor(doc, pageIndex);
    if (custom) {
      setCustomObjects((current) => {
        const next = current ?? {};
        return { ...next, [key]: (next[key] ?? []).filter((item) => item.id !== node.id) };
      });
    } else {
      const objectKey = objectKeyFor(node, objectIndex);
      setObjectEdits((current) => {
        const next = current ?? {};
        const pageEdits = next[key] ?? {};
        return {
          ...next,
          [key]: {
            ...pageEdits,
            [objectKey]: { ...(pageEdits[objectKey] ?? {}), visible: false },
          },
        };
      });
    }
    selectObject(null);
  };

  const deleteObjectAt = (objectIndex: number) => {
    if (!doc) return;
    const page = doc.pages[pageIndex];
    const node = page?.objects[objectIndex];
    if (!page || !node) return;
    const custom = Object.values(doc.meta.customObjects ?? {})
      .flat()
      .some((item) => item.id === node.id);
    deleteObject(pageIndex, objectIndex, node, custom);
  };

  const duplicateObjectAt = (objectIndex: number) => {
    if (!doc) return;
    const page = doc.pages[pageIndex];
    const node = page?.objects[objectIndex];
    if (!page || !node || node.kind === 'background') return;
    const pageSize = objectPageSizeFor(pageIndex);
    const clone = structuredClone(node);
    const dx = node.transform.x + node.transform.w + 5 <= pageSize.w ? 5 : -5;
    const dy = node.transform.y + node.transform.h + 5 <= pageSize.h ? 5 : -5;
    const duplicate: ObjNode = {
      ...clone,
      id: uid(clone.kind),
      locked: false,
      visible: true,
      z: maxZ(page.objects) + 1,
      transform: clampTransformToPage(
        { ...clone.transform, x: clone.transform.x + dx, y: clone.transform.y + dy },
        pageSize,
      ),
    };
    const key = pageKeyFor(doc, pageIndex);
    setCustomObjects((current) => {
      const next = current ?? {};
      return { ...next, [key]: [...(next[key] ?? []), duplicate] };
    });
    selectObject(page.objects.length);
    showHint(t('objectEditor.duplicated'));
  };

  const insertObject = (pageIndex: number, type: ObjectInsertType) => {
    if (!doc) return;
    const page = doc.pages[pageIndex];
    if (!page) return;
    const key = pageKeyFor(doc, pageIndex);
    const pageSize = objectPageSizeFor(pageIndex);
    const z = maxZ(page.objects) + 1;
    const centered = (w: number, h: number, yRatio: number) => ({
      x: Math.max(0, (pageSize.w - w) / 2),
      y: Math.max(0, Math.min(pageSize.h - h, pageSize.h * yRatio)),
      w,
      h,
      rotation: 0,
    });
    let node: ObjNode;
    if (type === 'text') {
      node = createTextNode({
        text: t('objectEditor.newText'),
        fontFamily: STYLE_FONT,
        fontSizePt: 20,
        color: style?.palette.ink ?? '#111827',
        align: 'center',
        z,
        transform: centered(Math.min(100, pageSize.w * 0.5), 18, 0.4),
      });
    } else if (type === 'calendar') {
      node = createCalendarNode({
        layout: 'month',
        month: page.month ?? 0,
        fontFamily: STYLE_FONT,
        color: style?.palette.ink ?? '#111827',
        headerColor: style?.palette.ink ?? '#111827',
        weekendColor: style?.palette.accent2 ?? '#e11d48',
        gridLineColor: style?.palette.line ?? '#e5e7eb',
        showGridLines: false,
        z,
        transform: centered(
          Math.min(160, pageSize.w * 0.85),
          Math.min(120, pageSize.h * 0.4),
          0.55,
        ),
      });
    } else if (type === 'shape') {
      node = createDecorNode({
        shape: 'rect',
        fill: style?.palette.accentSoft ?? '#fde68a',
        radiusMm: 3,
        z,
        transform: centered(Math.min(70, pageSize.w * 0.4), 40, 0.25),
      });
    } else if (type === 'emoji') {
      node = createEmojiNode({
        glyph: '✨',
        fontSizePt: 72,
        color: style?.palette.accent ?? '#111827',
        z,
        transform: centered(30, 30, 0.3),
      });
    } else if (type === 'table') {
      node = createTableNode({
        rows: 3,
        cols: 3,
        fontFamily: STYLE_FONT,
        fontSizePt: 10,
        color: style?.palette.ink ?? '#111827',
        headerFill: style?.palette.accentSoft ?? '#f1f5f9',
        borderColor: style?.palette.line ?? '#cbd5e1',
        fill: style?.palette.bg ?? '#ffffff',
        z,
        transform: centered(Math.min(120, pageSize.w * 0.65), 60, 0.5),
      });
    } else {
      node = createPhotoNode({
        photoId: photos[0]?.id ?? PLACEHOLDER_PHOTO_ID,
        crop: 'cover',
        border: { widthMm: 0, color: '#ffffff', radiusMm: 2 },
        z,
        transform: centered(Math.min(100, pageSize.w * 0.5), 70, 0.2),
      });
    }
    node = { ...node, transform: clampTransformToPage(node.transform, pageSize) };
    setCustomObjects((current) => {
      const next = current ?? {};
      return { ...next, [key]: [...(next[key] ?? []), node] };
    });
  };

  useEffect(
    () => () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  const movePosterOffset = (key: string, dx: number, dy: number) => {
    if (!profile) return;
    const size = profile.pageTrimMm;
    setPosterOffsets((current) => {
      const previous = current?.[key] ?? { dx: 0, dy: 0 };
      return {
        ...(current ?? {}),
        [key]: { dx: previous.dx + dx * size.w, dy: previous.dy + dy * size.h },
      };
    });
  };

  const resetPosterOffset = (key: string) => {
    setPosterOffsets((current) => {
      if (!current) return current;
      const next = { ...current };
      delete next[key];
      return next;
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
    window.scrollTo({ top: 0 });
  }, [step]);

  useEffect(() => {
    if (photoSource === 'own' || demoImportStarted.current) return;
    demoImportStarted.current = true;
    if (photos.length) return;
    demoPromiseRef.current = importDemoPhotos(DEMO_SOURCES.slice(0, DEMO_PHOTO_COUNT));
    void demoPromiseRef.current.then((added) => {
      setDemoLoaded(true);
      if (!added.length) return;
      if (ownChosenRef.current) {
        for (const photo of added) {
          if (!isDemoPhotoId(photo.id)) void photoManager.removePhoto(photo.id);
        }
        return;
      }
      setPhotos(added);
      const keys = slotKeysFor(profileIdRef.current ? getProfile(profileIdRef.current) : null);
      if (keys.length) {
        setSlotState((current) =>
          Object.keys(current).length ? current : buildSlotState(keys, added),
        );
      }
      snapshotRef.current = null;
      historyGuard.current = false;
      setPast([]);
      setFuture([]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoSource]);

  useEffect(() => {
    if (step < 2) return;
    let cancelled = false;
    const pending = photos.filter((photo) => !contentRectsRef.current[photo.id]);
    if (!pending.length) return;
    void (async () => {
      const found: Record<string, ContentRect> = {};
      for (const photo of pending) {
        const url = await photoThumbUrl(photo.id);
        if (!url) continue;
        const rect = await detectPhotoContent(url);
        if (rect) found[photo.id] = rect;
      }
      if (cancelled || !Object.keys(found).length) return;
      contentRectsRef.current = { ...contentRectsRef.current, ...found };
      setContentRects(contentRectsRef.current);
    })();
    return () => {
      cancelled = true;
    };
  }, [photos, step]);

  useEffect(() => {
    if (step < 2 || !doc) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(`${DRAFT_KEY}.${doc.id}`, JSON.stringify(doc));
      } catch {
        /* storage may be unavailable */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [step, doc]);

  useEffect(() => {
    const next: EditorSnapshot = {
      typeId,
      profileId,
      photos,
      photoSource,
      styleId,
      calendarLayout,
      title,
      year,
      birthdays,
      holidays,
      captions,
      slotState,
      focusById,
      objectEdits,
      customObjects,
      coverTexts,
      coverPhoto,
      posterOffsets,
    };
    const previous = snapshotRef.current;
    snapshotRef.current = next;
    if (!previous || sameSnapshot(previous, next)) return;
    if (historyGuard.current) {
      historyGuard.current = false;
      return;
    }
    const keys = (Object.keys(next) as Array<keyof EditorSnapshot>)
      .filter((key) => previous[key] !== next[key])
      .join(',');
    const now = Date.now();
    const structural = structuralSignature(previous) !== structuralSignature(next);
    const burst =
      !structural &&
      keys === lastHistoryPush.current.keys &&
      now - lastHistoryPush.current.at < HISTORY_MERGE_MS;
    lastHistoryPush.current = structural ? { at: 0, keys: '' } : { at: now, keys };
    if (burst) return;
    setPast((items) => [...items.slice(-29), previous]);
    setFuture([]);
  }, [
    typeId,
    profileId,
    photos,
    photoSource,
    styleId,
    calendarLayout,
    title,
    year,
    birthdays,
    holidays,
    captions,
    slotState,
    focusById,
    objectEdits,
    customObjects,
    coverTexts,
    coverPhoto,
    posterOffsets,
  ]);

  const applySnapshot = (snapshot: EditorSnapshot) => {
    historyGuard.current = true;
    lastHistoryPush.current = { at: 0, keys: '' };
    snapshotRef.current = snapshot;
    setTypeId(snapshot.typeId);
    setProfileId(snapshot.profileId);
    setPhotos(snapshot.photos);
    setPhotoSource(snapshot.photoSource);
    setStyleId(snapshot.styleId);
    setCalendarLayout(snapshot.calendarLayout);
    setTitle(snapshot.title);
    setYear(snapshot.year);
    setBirthdays(snapshot.birthdays);
    setHolidays(snapshot.holidays);
    setCaptions(snapshot.captions);
    setSlotState(snapshot.slotState);
    setFocusById(snapshot.focusById);
    setObjectEdits(snapshot.objectEdits);
    setCustomObjects(snapshot.customObjects);
    setCoverTexts(snapshot.coverTexts);
    setCoverPhoto(snapshot.coverPhoto);
    setPosterOffsets(snapshot.posterOffsets);
    setEditingTextIndex(null);
    setTextSelection({ start: 0, end: 0 });
  };

  const stepBack = () => {
    const previous = past[past.length - 1];
    if (!previous) return;
    const current = snapshotRef.current;
    setPast((items) => items.slice(0, -1));
    if (current) setFuture((items) => [...items.slice(-29), current]);
    applySnapshot(previous);
  };

  const stepForward = () => {
    const next = future[future.length - 1];
    if (!next) return;
    const current = snapshotRef.current;
    setFuture((items) => items.slice(0, -1));
    if (current) setPast((items) => [...items.slice(-29), current]);
    applySnapshot(next);
  };

  const historyBack = useEffectEvent(stepBack);
  const historyForward = useEffectEvent(stepForward);

  const editorKey = useEffectEvent((event: KeyboardEvent) => {
    if (photoEditorKey || objectPhotoEdit) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
      return;
    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (modifier && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) historyForward();
      else historyBack();
      return;
    }
    if (modifier && key === 'y') {
      event.preventDefault();
      historyForward();
      return;
    }
    if (step !== 2 || !doc) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (editingTextIndex !== null) editTextObject(null);
      else selectObject(null);
      return;
    }
    if (objectSelection === null || editingTextIndex !== null) return;
    const page = doc.pages[pageIndex];
    const node = page?.objects[objectSelection];
    if (!page || !node || node.kind === 'background') return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteObjectAt(objectSelection);
      return;
    }
    if (modifier && key === 'd') {
      event.preventDefault();
      duplicateObjectAt(objectSelection);
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[event.key];
    if (!move || node.locked) return;
    event.preventDefault();
    const pageSize = objectPageSizeFor(pageIndex);
    const amount = event.shiftKey ? 10 : 1;
    const transform = clampTransformToPage(
      {
        ...node.transform,
        x: node.transform.x + move[0] * amount,
        y: node.transform.y + move[1] * amount,
      },
      pageSize,
    );
    if (transform.x === node.transform.x && transform.y === node.transform.y) return;
    const custom = Object.values(doc.meta.customObjects ?? {})
      .flat()
      .some((item) => item.id === node.id);
    patchObject(pageIndex, objectSelection, node, { transform }, custom);
  });

  useEffect(() => {
    if (step === 1) return;
    const onKey = (event: KeyboardEvent) => editorKey(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step]);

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
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
    setBanner(null);
    assignDemoSlots(nextProfileId, photos);
  };

  const chooseProfile = (next: PrintProfile) => {
    const parent = TYPES.find((type) => type.profileIds.includes(next.id));
    if (parent && typeId !== parent.id) chooseType(parent.id);
    setProfileId(next.id);
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
    setBanner(null);
  };

  const chooseStyle = (next: StyleDef) => {
    setStyleId(next.id);
    setCalendarLayout(styleCalendarLayout(next.id));
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
  };

  const openUpload = (target: string | 'all') => {
    uploadTarget.current = target;
    fileRef.current?.click();
  };

  const onUpload = async (files: File[]) => {
    const target = uploadTarget.current;
    uploadTarget.current = null;
    if (!target || !files.length) return;
    ownChosenRef.current = true;
    setBusy(true);
    try {
      const result = await photoManager.importFiles(files);
      if (!result.added.length) {
        setBanner(
          result.rejected.length
            ? t('create.importRejected', { count: result.rejected.length })
            : t('create.failed'),
        );
        return;
      }
      setBanner(
        result.rejected.length
          ? t('create.importPartial', { count: result.rejected.length })
          : null,
      );
      if (target === 'all') {
        const demoImport = demoPromiseRef.current;
        void (async () => {
          if (!demoImport) return;
          const imported = await demoImport.catch(() => [] as PhotoRef[]);
          for (const photo of imported) {
            if (!isDemoPhotoId(photo.id)) await photoManager.removePhoto(photo.id);
          }
        })();
        slotKeys.forEach((key) => clearSlotPhotoEdits(key));
        setPhotos(result.added);
        setPhotoSource('own');
        setSlotState(
          buildSlotState(slotKeysFor(profileId ? getProfile(profileId) : null), result.added),
        );
      } else {
        const picked = result.added[0]!;
        clearSlotPhotoEdits(target);
        setPhotos((current) =>
          current.some((photo) => photo.id === picked.id) ? current : [...current, picked],
        );
        setSlotState((current) => ({
          ...current,
          [target]: {
            ...(current[target] ?? { mode: 'auto' as const }),
            photoId: picked.id,
            crop: undefined,
            rotation: undefined,
          },
        }));
      }
    } catch {
      setBanner(t('create.failed'));
    } finally {
      setBusy(false);
    }
  };

  const clearSlotPhotoEdits = (key: string) => {
    const pageIndex = pageIndexForSlot(key);
    const node = photoNodeForSlot(key);
    if (!doc || pageIndex < 0 || !node) return;
    const page = doc.pages[pageIndex];
    const objectIndex = page ? page.objects.indexOf(node) : -1;
    if (!page || objectIndex < 0) return;
    const pageKey = pageKeyFor(doc, pageIndex);
    const objectKey = objectKeyFor(node, objectIndex);
    setObjectEdits((current) => {
      const pageEdits = current?.[pageKey];
      const edit = pageEdits?.[objectKey];
      if (!pageEdits || !edit?.patch) return current;
      const patch = { ...edit.patch } as Record<string, unknown>;
      let changed = false;
      for (const field of PHOTO_PATCH_FIELDS) {
        if (field in patch) {
          delete patch[field];
          changed = true;
        }
      }
      if (!changed) return current;
      const nextPage = { ...pageEdits };
      const nextEdit: ObjectEdit = { ...edit };
      if (Object.keys(patch).length) nextEdit.patch = patch as ObjectEdit['patch'];
      else delete nextEdit.patch;
      if (Object.keys(nextEdit).length) nextPage[objectKey] = nextEdit;
      else delete nextPage[objectKey];
      return { ...current, [pageKey]: nextPage };
    });
  };

  const updateSlot = (key: string, patch: Partial<SlotConfig>) => {
    clearSlotPhotoEdits(key);
    setSlotState((current) => ({
      ...current,
      [key]: { ...(current[key] ?? { mode: 'auto' as const }), ...patch },
    }));
  };

  const setSlotMode = (key: string, mode: SlotMode) => {
    clearSlotPhotoEdits(key);
    setSlotState((current) => ({
      ...current,
      [key]: {
        ...(current[key] ?? { mode }),
        mode,
        ...(mode === 'auto' ? { crop: undefined } : {}),
      },
    }));
  };

  const openPhotoEditor = (key: string) => {
    if (slotState[key]?.photoId) setPhotoEditorKey(key);
  };

  const openObjectPhotoEditor = (index: number) => {
    if (doc) setObjectPhotoEdit({ pageIndex, objectIndex: index });
  };
  const applyObjectPhotoEdit = (value: PhotoEditValue) => {
    if (!doc || !objectPhotoEdit) return;
    const page = doc.pages[objectPhotoEdit.pageIndex];
    const node = page?.objects[objectPhotoEdit.objectIndex];
    if (!page || !node || node.kind !== 'photo') return;
    const neutral = (amount: number) => (Math.abs(amount - 1) < 0.001 ? undefined : amount);
    const neutralZero = (amount: number) => (Math.abs(amount) < 0.001 ? undefined : amount);
    const turned = ((((value.rotation + 180) % 360) + 360) % 360) - 180;
    const adjusted =
      value.brightness !== 1 ||
      value.contrast !== 1 ||
      value.saturation !== 1 ||
      value.blur !== 0 ||
      value.grayscale !== 0 ||
      value.sepia !== 0 ||
      value.hueRotate !== 0;
    const filters = adjusted
      ? {
          ...defaultPhotoFilters(),
          brightness: value.brightness,
          contrast: value.contrast,
          saturation: value.saturation,
          blur: value.blur,
          grayscale: value.grayscale,
          sepia: value.sepia,
          hueRotate: value.hueRotate,
        }
      : undefined;
    const photoIndex =
      page.objects.slice(0, objectPhotoEdit.objectIndex + 1).filter((item) => item.kind === 'photo')
        .length - 1;
    const slotKey =
      page.role === 'poster'
        ? `month-${photoIndex}`
        : page.role === 'cover' && photoIndex === 0
          ? 'cover'
          : (page.role === 'month' || page.role === 'ribbon') &&
              page.month !== undefined &&
              photoIndex === 0
            ? `month-${page.month}`
            : null;
    if (slotKey && slotState[slotKey]?.photoId === node.photoId) {
      setSlotState((current) => {
        const slot = current[slotKey];
        if (!slot || slot.photoId !== node.photoId) return current;
        return {
          ...current,
          [slotKey]: {
            ...slot,
            mode: value.crop ? 'auto' : slot.mode,
            crop: value.crop,
            rotation: Math.abs(turned) < 0.001 ? undefined : turned,
            brightness: neutral(value.brightness),
            contrast: neutral(value.contrast),
            saturation: neutral(value.saturation),
            blur: neutralZero(value.blur),
            grayscale: neutralZero(value.grayscale),
            sepia: neutralZero(value.sepia),
            hueRotate: neutralZero(value.hueRotate),
          },
        };
      });
    }
    const custom = Object.values(doc.meta.customObjects ?? {})
      .flat()
      .some((item) => item.id === node.id);
    patchObject(
      objectPhotoEdit.pageIndex,
      objectPhotoEdit.objectIndex,
      node,
      {
        patch: {
          ...(value.crop
            ? { crop: 'cover' as const, cropRect: value.crop, cropAuto: false }
            : { cropRect: undefined, cropAuto: false }),
          contentRotation: Math.abs(turned) < 0.001 ? undefined : turned,
          filters,
        },
      },
      custom,
    );
    setObjectPhotoEdit(null);
  };

  const applyPhotoEdit = (key: string, value: PhotoEditValue) => {
    const neutral = (amount: number) => (Math.abs(amount - 1) < 0.001 ? undefined : amount);
    const neutralZero = (amount: number) => (Math.abs(amount) < 0.001 ? undefined : amount);
    const turned = ((((value.rotation + 180) % 360) + 360) % 360) - 180;
    clearSlotPhotoEdits(key);
    setSlotState((current) => {
      const slot = current[key] ?? { mode: 'auto' as const };
      return {
        ...current,
        [key]: {
          ...slot,
          mode: value.crop ? 'auto' : slot.mode,
          crop: value.crop,
          rotation: Math.abs(turned) < 0.001 ? undefined : turned,
          brightness: neutral(value.brightness),
          contrast: neutral(value.contrast),
          saturation: neutral(value.saturation),
          blur: neutralZero(value.blur),
          grayscale: neutralZero(value.grayscale),
          sepia: neutralZero(value.sepia),
          hueRotate: neutralZero(value.hueRotate),
        },
      };
    });
    setPhotoEditorKey(null);
  };

  const clearSlot = (key: string) => {
    clearSlotPhotoEdits(key);
    setSlotState((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const updateCalendarLayout = (patch: Partial<CalendarLayout>) =>
    setCalendarLayout((current) => ({ ...current, ...patch, offsetLimited: true }));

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

  const addHoliday = () => {
    setHolidays((current) => [...current, { id: uid('holiday'), label: '', month: 0, day: 1 }]);
  };

  const updateHoliday = (id: string, patch: Partial<HolidayDraft>) => {
    setHolidays((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeHoliday = (id: string) => {
    setHolidays((current) => current.filter((item) => item.id !== id));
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
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
    setBirthdays([]);
    setCaptions([]);
    setPhotoSource('demo');
    setPhotos(demoPhotoRefs(DEMO_SOURCES.slice(0, DEMO_PHOTO_COUNT)));
    setDemoLoaded(true);
    ownChosenRef.current = false;
    demoImportStarted.current = true;
    demoPromiseRef.current = null;
    setTitle('');
    setBanner(null);
    setFocusById({});
    setSlotState({});
    setYear(2027);
    setPast([]);
    setFuture([]);
    setPrintMargins('bleed');
    setCoverTexts(undefined);
    setCoverPhoto(undefined);
    setPosterOffsets(undefined);
    setPreviewZoom(1);
    snapshotRef.current = null;
    historyGuard.current = true;
  };

  const onExport = async () => {
    if (!doc) return;
    setBusy(true);
    setBanner(t('create.exporting', { done: 0, total: doc.pages.length }));
    try {
      const dpi = flags.paymentsEnabled ? 300 : 96;
      const { exportDocumentPdf } = await import('@/core/export/exportDocument');
      const result = await exportDocumentPdf(doc, {
        dpi,
        withCropMarks: false,
        marginless: printMargins === 'none',
        bleedOnly: printMargins === 'bleed',
        loadImage: loadPhotoImage,
      });
      const exportProfile = getProfile(doc.printProfileId);
      const caption = (doc.meta.title || doc.meta.author || doc.meta.studio || '').trim();
      downloadFile(
        pdfFileName(t(exportProfile.nameKey), caption, doc.calendar.year),
        result.bytes,
        'application/pdf',
      );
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

  /** Scrolls the sticky side panel only, so opening a block never jumps the page. */

  const canVisit = (target: number): boolean => {
    if (target === 1) return true;
    if (target === 2) {
      if (step === 2) return true;
      if (step === 3) return Boolean(typeId || profileId);
      return Boolean(profileId);
    }
    if (target === 3) return Boolean(doc);
    return Boolean(doc);
  };

  const goTo = (target: number) => {
    if (!canVisit(target)) return;
    if (target < 3) setLoadedDoc(null);
    if (target === 3) {
      saveDraft();
      selectObject(null);
    }
    setStep(target);
  };

  const nextFromPhotos = () => {
    saveDraft();
    selectObject(null);
    setStep(3);
  };

  const totalPages = doc?.pages.length ?? 0;
  const currentPage = doc?.pages[Math.min(pageIndex, Math.max(0, totalPages - 1))];
  const canUndo = past.length > 0;
  const canRedo = future.length > 0;

  const historyButtons = (
    <div className="flex items-center gap-1" role="group" aria-label={t('create.history')}>
      <button
        type="button"
        onClick={stepBack}
        disabled={!canUndo}
        title={`${t('create.undo')} (Ctrl+Z)`}
        className={cn('pcs-btn text-sm', !canUndo && 'cursor-not-allowed opacity-45')}
      >
        <Undo2 size={15} />
        {t('create.undo')}
      </button>
      <button
        type="button"
        onClick={stepForward}
        disabled={!canRedo}
        title={`${t('create.redo')} (Ctrl+Shift+Z)`}
        aria-label={t('create.redo')}
        className={cn('pcs-btn text-sm', !canRedo && 'cursor-not-allowed opacity-45')}
      >
        <Redo2 size={15} />
        {t('create.redo')}
      </button>
    </div>
  );

  const currentSlotKey = doc
    ? (slotKeys.find((key) => pageIndexForSlot(key) === pageIndex) ?? null)
    : null;
  const currentSlotPhotoId = currentSlotKey ? slotState[currentSlotKey]?.photoId : undefined;
  const currentPageLabel = currentPage ? pageLabel(currentPage, locale, t) : '';
  const photoUses = Object.values(slotState).reduce<Record<string, number>>((acc, slot) => {
    if (slot?.photoId) acc[slot.photoId] = (acc[slot.photoId] ?? 0) + 1;
    return acc;
  }, {});

  const goToPage = (index: number) => {
    if (!doc) return;
    setPageIndex(Math.max(0, Math.min(doc.pages.length - 1, index)));
    selectObject(null);
  };

  const placePhotoOnCurrentPage = (photoId: string) => {
    if (!currentSlotKey) return;
    updateSlot(currentSlotKey, { photoId, crop: undefined });
  };

  const distributePhotos = () => {
    if (!photos.length || !slotKeys.length) return;
    for (const key of slotKeys) clearSlotPhotoEdits(key);
    setSlotState(buildSlotState(slotKeys, photos));
    showHint(t('create.distributedPhotos'));
  };

  const selectedNode =
    doc && objectSelection !== null ? doc.pages[pageIndex]?.objects[objectSelection] : undefined;
  const selectedIsCustom = selectedNode
    ? Object.values(doc?.meta.customObjects ?? {})
        .flat()
        .some((item) => item.id === selectedNode.id)
    : false;
  const canApplyToAllMonths =
    Boolean(selectedNode) &&
    !selectedIsCustom &&
    selectedNode?.kind !== 'background' &&
    currentPage?.role === 'month';

  const applySelectionToAllMonths = () => {
    if (!doc || objectSelection === null || !selectedNode) return;
    const objectKey = objectKeyFor(selectedNode, objectSelection);
    const transform = selectedNode.transform;
    setObjectEdits((current) => {
      const next: ObjectEdits = { ...(current ?? {}) };
      doc.pages.forEach((page, index) => {
        if (page.role !== 'month' || index === pageIndex) return;
        const target = page.objects[objectSelection];
        if (!target || target.kind !== selectedNode.kind) return;
        const pageKey = pageKeyFor(doc, index);
        const pageEdits = next[pageKey] ?? {};
        next[pageKey] = {
          ...pageEdits,
          [objectKey]: { ...(pageEdits[objectKey] ?? {}), transform },
        };
      });
      return next;
    });
    showHint(t('create.appliedToAllMonths'));
  };

  const calendarDesignFields = (
    <>
      <SelectField
        label={t('create.calendarLayer')}
        value={calendarLayout.layerOrder ?? 'calendar-front'}
        onChange={(value) =>
          updateCalendarLayout({ layerOrder: value as CalendarLayout['layerOrder'] })
        }
      >
        <option value="calendar-front">{t('create.calendarLayerCalendar')}</option>
        <option value="photo-front">{t('create.calendarLayerPhoto')}</option>
      </SelectField>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionFont')}</p>
        <RangeField
          label={t('create.calendarFontSize')}
          value={Math.round((calendarLayout.fontScale ?? 1) * 100)}
          min={40}
          max={500}
          step={5}
          suffix="%"
          onChange={(value) => updateCalendarLayout({ fontScale: value / 100 })}
        />
        <SelectField
          label={t('create.calendarFont')}
          value={calendarLayout.fontFamily ?? CALENDAR_FONTS[0].value}
          onChange={(value) => updateCalendarLayout({ fontFamily: value })}
        >
          {CALENDAR_FONTS.map((font) => (
            <option key={font.value} value={font.value}>
              {font.label}
            </option>
          ))}
        </SelectField>
        <div className="flex flex-wrap items-center gap-3">
          <CheckField
            label={t('create.calendarBold')}
            checked={calendarLayout.fontBold ?? false}
            onChange={(checked) => updateCalendarLayout({ fontBold: checked })}
          />
          <CheckField
            label={t('create.calendarItalic')}
            checked={calendarLayout.fontItalic ?? false}
            onChange={(checked) => updateCalendarLayout({ fontItalic: checked })}
          />
        </div>
        <SelectField
          label={t('create.calendarAlign')}
          value={calendarLayout.numberAlign ?? 'center'}
          onChange={(value) =>
            updateCalendarLayout({
              numberAlign: value as CalendarLayout['numberAlign'],
            })
          }
        >
          <option value="left">{t('create.calendarAlignLeft')}</option>
          <option value="center">{t('create.calendarAlignCenter')}</option>
        </SelectField>
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionGrid')}</p>
        <CheckField
          label={t('create.calendarGrid')}
          checked={calendarLayout.showGridLines ?? style?.id === 'classic'}
          onChange={(checked) => updateCalendarLayout({ showGridLines: checked })}
        />
        <ColorField
          label={t('create.calendarTextColor')}
          value={calendarLayout.textColor ?? style?.palette.ink ?? '#1f2430'}
          onChange={(value) => updateCalendarLayout({ textColor: value })}
        />
        <ColorField
          label={t('create.calendarWeekendColor')}
          value={calendarLayout.weekendColor ?? style?.palette.accent2 ?? '#e11d48'}
          onChange={(value) => updateCalendarLayout({ weekendColor: value })}
        />
        <ColorField
          label={t('create.calendarGridColor')}
          value={calendarLayout.gridLineColor ?? style?.palette.line ?? '#e5e7eb'}
          onChange={(value) => updateCalendarLayout({ gridLineColor: value })}
        />
        <CheckField
          label={t('create.calendarOutlineEvents')}
          checked={calendarLayout.outlineEvents ?? false}
          onChange={(checked) => updateCalendarLayout({ outlineEvents: checked })}
        />
        <ColorField
          label={t('create.calendarEventColor')}
          value={calendarLayout.eventColor ?? style?.palette.accent2 ?? '#e11d48'}
          onChange={(value) => updateCalendarLayout({ eventColor: value })}
        />
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionSpacing')}</p>
        <RangeField
          label={t('create.calendarRowGap')}
          value={calendarLayout.rowGapMm ?? 0}
          min={0}
          max={8}
          step={0.5}
          suffix={' ' + t('common.mm')}
          onChange={(value) => updateCalendarLayout({ rowGapMm: value })}
        />
        <RangeField
          label={t('create.calendarColumnGap')}
          value={calendarLayout.columnGapMm ?? 0}
          min={0}
          max={8}
          step={0.5}
          suffix={' ' + t('common.mm')}
          onChange={(value) => updateCalendarLayout({ columnGapMm: value })}
        />
      </div>
      <div className="space-y-1 border-t border-[var(--border)] pt-3">
        <CheckField
          label={t('create.calendarAdjacent')}
          checked={calendarLayout.showAdjacentDays ?? false}
          onChange={(checked) => updateCalendarLayout({ showAdjacentDays: checked })}
        />
        <CheckField
          label={t('create.calendarToday')}
          checked={calendarLayout.highlightToday ?? false}
          onChange={(checked) => updateCalendarLayout({ highlightToday: checked })}
        />
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionPage')}</p>
        <CheckField
          label={t('create.calendarBackground')}
          checked={calendarLayout.backgroundVisible ?? false}
          onChange={(checked) =>
            updateCalendarLayout({
              backgroundVisible: checked,
              backgroundColor: calendarLayout.backgroundColor ?? style?.palette.bg ?? '#fff6ec',
            })
          }
        />
        <ColorField
          label={t('create.calendarBackgroundColor')}
          value={calendarLayout.backgroundColor ?? style?.palette.bg ?? '#fff6ec'}
          onChange={(value) =>
            updateCalendarLayout({ backgroundColor: value, backgroundVisible: true })
          }
        />
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionOutline')}</p>
        <CheckField
          label={t('create.blockOutline')}
          checked={calendarLayout.blockOutline ?? false}
          onChange={(checked) => updateCalendarLayout({ blockOutline: checked })}
        />
        <ColorField
          label={t('create.blockOutlineColor')}
          value={calendarLayout.blockOutlineColor ?? '#111827'}
          onChange={(value) => updateCalendarLayout({ blockOutlineColor: value })}
        />
        <RangeField
          label={t('create.blockOutlineWidth')}
          value={calendarLayout.blockOutlineWidthMm ?? 0.5}
          min={0.1}
          max={5}
          step={0.1}
          suffix={' ' + t('common.mm')}
          onChange={(value) => updateCalendarLayout({ blockOutlineWidthMm: value })}
        />
      </div>
    </>
  );

  const badgeDesignFields = (
    <>
      <CheckField
        label={t('create.badgeHidden')}
        checked={calendarLayout.badgeHidden ?? false}
        onChange={(checked) => updateCalendarLayout({ badgeHidden: checked })}
      />
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionBadgeLook')}</p>
        <SelectField
          label={t('create.calendarBadgeStyle')}
          value={
            calendarLayout.badgeStyle ??
            (style?.decor === 'brush' ? 'brush' : style?.decor === 'bar' ? 'bar' : 'pill')
          }
          onChange={(value) =>
            updateCalendarLayout({ badgeStyle: value as CalendarLayout['badgeStyle'] })
          }
        >
          {CALENDAR_BADGE_STYLES.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </SelectField>
        <ColorField
          label={t('create.calendarBadgeColor')}
          value={calendarLayout.badgeColor ?? style?.palette.accent ?? '#d97742'}
          onChange={(value) => updateCalendarLayout({ badgeColor: value })}
        />
        <ColorField
          label={t('create.calendarBadgeTextColor')}
          value={calendarLayout.badgeTextColor ?? style?.palette.onAccent ?? '#ffffff'}
          onChange={(value) => updateCalendarLayout({ badgeTextColor: value })}
        />
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionFont')}</p>
        <RangeField
          label={t('create.calendarBadgeFontSize')}
          value={Math.round((calendarLayout.badgeFontScale ?? 1) * 100)}
          min={50}
          max={700}
          step={5}
          suffix="%"
          onChange={(value) => updateCalendarLayout({ badgeFontScale: value / 100 })}
        />
        <SelectField
          label={t('create.calendarBadgeFont')}
          value={
            calendarLayout.badgeFontFamily ?? calendarLayout.fontFamily ?? CALENDAR_FONTS[0].value
          }
          onChange={(value) => updateCalendarLayout({ badgeFontFamily: value })}
        >
          {CALENDAR_FONTS.map((font) => (
            <option key={font.value} value={font.value}>
              {font.label}
            </option>
          ))}
        </SelectField>
        <div className="flex flex-wrap items-center gap-3">
          <CheckField
            label={t('create.calendarBadgeBold')}
            checked={calendarLayout.badgeBold ?? true}
            onChange={(checked) => updateCalendarLayout({ badgeBold: checked })}
          />
          <CheckField
            label={t('create.calendarBadgeItalic')}
            checked={calendarLayout.badgeItalic ?? false}
            onChange={(checked) => updateCalendarLayout({ badgeItalic: checked })}
          />
        </div>
      </div>
    </>
  );

  const notesTextFields = (
    <>
      <p className="pcs-label">{t('create.sectionNotesText')}</p>
      <SelectField
        label={t('create.calendarFont')}
        value={calendarLayout.notesFontFamily ?? CALENDAR_FONTS[0].value}
        onChange={(value) => updateCalendarLayout({ notesFontFamily: value })}
      >
        {CALENDAR_FONTS.map((font) => (
          <option key={font.value} value={font.value}>
            {font.label}
          </option>
        ))}
      </SelectField>
      <RangeField
        label={t('create.calendarFontSize')}
        value={Math.round((calendarLayout.notesFontScale ?? 1) * 100)}
        min={60}
        max={200}
        step={5}
        suffix="%"
        onChange={(value) => updateCalendarLayout({ notesFontScale: value / 100 })}
      />
      <ColorField
        label={t('create.calendarTextColor')}
        value={calendarLayout.notesColor ?? style?.palette.ink ?? '#1f2430'}
        onChange={(value) => updateCalendarLayout({ notesColor: value })}
      />
      <div className="flex flex-wrap items-center gap-3">
        <CheckField
          label={t('create.calendarBold')}
          checked={calendarLayout.notesBold ?? false}
          onChange={(checked) => updateCalendarLayout({ notesBold: checked })}
        />
        <CheckField
          label={t('create.calendarItalic')}
          checked={calendarLayout.notesItalic ?? false}
          onChange={(checked) => updateCalendarLayout({ notesItalic: checked })}
        />
        <CheckField
          label={t('create.calendarUnderline')}
          checked={calendarLayout.notesUnderline ?? false}
          onChange={(checked) => updateCalendarLayout({ notesUnderline: checked })}
        />
      </div>
    </>
  );

  const eventsFields = (
    <>
      <details className="rounded-lg border border-[var(--border)] p-2" open>
        <summary className="cursor-pointer text-sm font-bold">{t('create.birthdaysTitle')}</summary>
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
                    onChange={(event) => updateBirthday(item.id, { person: event.target.value })}
                  />
                  {!item.person.trim() ? (
                    <p className="text-xs text-[var(--muted)]">{t('create.personRequired')}</p>
                  ) : null}
                  <div className="flex gap-1">
                    <select
                      className="pcs-input"
                      value={item.month}
                      aria-label={t('create.month')}
                      onChange={(event) => {
                        const month = Number(event.target.value);
                        updateBirthday(item.id, {
                          month,
                          day: Math.min(item.day, daysInMonth(year, month)),
                        });
                      }}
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
                      max={daysInMonth(year, item.month)}
                      className="pcs-input w-16"
                      value={item.day}
                      aria-label={t('create.day')}
                      onChange={(event) => {
                        const limit = daysInMonth(year, item.month);
                        updateBirthday(item.id, {
                          day: Math.min(limit, Math.max(1, Number(event.target.value) || 1)),
                        });
                      }}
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
      <details className="rounded-lg border border-[var(--border)] p-2" open>
        <summary className="cursor-pointer text-sm font-bold">{t('create.holidaysTitle')}</summary>
        <div className="mt-2">
          <button type="button" className="pcs-btn text-xs" onClick={addHoliday}>
            <Plus size={14} /> {t('create.addHoliday')}
          </button>
          {holidays.length ? (
            <ul className="mt-2 space-y-2">
              {holidays.map((item) => (
                <li key={item.id} className="space-y-1">
                  <input
                    className="pcs-input"
                    value={item.label}
                    maxLength={32}
                    placeholder={t('create.holidayLabel')}
                    aria-label={t('create.holidayLabel')}
                    onChange={(event) => updateHoliday(item.id, { label: event.target.value })}
                  />
                  {!item.label.trim() ? (
                    <p className="text-xs text-[var(--muted)]">{t('create.holidayRequired')}</p>
                  ) : null}
                  <div className="flex gap-1">
                    <select
                      className="pcs-input"
                      value={item.month}
                      aria-label={t('create.month')}
                      onChange={(event) => {
                        const month = Number(event.target.value);
                        updateHoliday(item.id, {
                          month,
                          day: Math.min(item.day, daysInMonth(year, month)),
                        });
                      }}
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
                      max={daysInMonth(year, item.month)}
                      className="pcs-input w-16"
                      value={item.day}
                      aria-label={t('create.day')}
                      onChange={(event) => {
                        const limit = daysInMonth(year, item.month);
                        updateHoliday(item.id, {
                          day: Math.min(limit, Math.max(1, Number(event.target.value) || 1)),
                        });
                      }}
                    />
                    <button
                      type="button"
                      className="pcs-btn pcs-btn--ghost px-2"
                      aria-label={t('common.delete')}
                      onClick={() => removeHoliday(item.id)}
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
      <details className="rounded-lg border border-[var(--border)] p-2" open>
        <summary className="cursor-pointer text-sm font-bold">{t('create.captionsTitle')}</summary>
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
                    onChange={(event) => updateCaption(item.id, { text: event.target.value })}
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
    </>
  );

  return (
    <div
      ref={contentRef}
      className={cn('mx-auto w-full px-4 sm:px-6 lg:px-8 2xl:px-10', step === 2 ? 'py-4' : 'py-8')}
    >
      <header className={step === 2 ? 'sr-only' : 'mb-6'}>
        <h1 className="pcs-display text-3xl md:text-4xl">{t('create.title')}</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">{t('create.subtitle')}</p>
      </header>

      <nav
        aria-label={t('create.stepsNav')}
        className={cn(
          'flex flex-wrap items-center justify-between gap-3',
          step === 2 ? 'mb-4' : 'mb-7',
        )}
      >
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
                      'inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                      active ? 'bg-white/20' : 'bg-[var(--surface-2)]',
                    )}
                  >
                    {done ? <Check size={12} /> : item.n}
                  </span>
                  <span className={cn(!active && 'hidden sm:inline')}>{t(item.key)}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {step > 1 ? historyButtons : null}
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
          </div>

          <h3 className="pcs-label mt-7">{t('create.typeTitle')}</h3>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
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
                      {type.id === 'desk' ? (
                        <img
                          src={assetPath('/previews/desk-calendar.webp')}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      ) : preview ? (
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
                                {item.construction === 'desk-tent'
                                  ? `${t('create.printBlock')}: `
                                  : ''}
                                {formatLabel(item.pageTrimMm)} {t('common.mm')}
                              </span>
                              <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">
                                {t('create.printMarginsShort', {
                                  bleed: item.bleedMm,
                                  safe: item.safeMm,
                                })}
                                {item.bindingEdgeMm
                                  ? ' · ' +
                                    t(
                                      item.construction === 'desk-tent'
                                        ? 'create.printSpring'
                                        : 'create.printSpine',
                                    ) +
                                    '\u00A0' +
                                    item.bindingEdgeMm +
                                    '\u00A0' +
                                    t('common.mm')
                                  : ''}
                                {item.bindingSafeMm &&
                                item.bindingEdgeMm &&
                                item.bindingSafeMm > item.bindingEdgeMm
                                  ? ' · ' +
                                    t('create.printBindingSafe') +
                                    '\u00A0' +
                                    item.bindingSafeMm +
                                    '\u00A0' +
                                    t('common.mm')
                                  : ''}
                              </span>
                              <span className="block text-xs text-[var(--muted)]">
                                {t('create.printPdf')}: {formatLabel(mediaSize(item))}{' '}
                                {t('common.mm')}
                              </span>
                              {item.construction === 'desk-tent' && item.productMm ? (
                                <span className="block text-xs text-[var(--muted)]">
                                  {t('create.printStand')}:{' '}
                                  {formatLabel({
                                    w: item.productMm.w,
                                    h: item.productMm.h,
                                  })}
                                  ×{item.productMm.d} {t('common.mm')}
                                </span>
                              ) : null}
                            </span>
                            {selected ? (
                              <Check size={16} className="ml-auto shrink-0 text-[var(--primary)]" />
                            ) : null}
                          </button>
                        );
                      },
                    )}
                  </div>
                  {typeId === type.id && profile ? (
                    <div className="mx-3 mt-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 text-xs">
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        <label className="flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="radio"
                            name={'print-margins-' + type.id}
                            checked={printMargins === 'bleed'}
                            onChange={() => setPrintMargins('bleed')}
                            className="accent-[var(--primary)]"
                          />
                          {t('create.printMarginsBleed', { bleed: profile.bleedMm })}
                        </label>
                        <label className="flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="radio"
                            name={'print-margins-' + type.id}
                            checked={printMargins === 'none'}
                            onChange={() => setPrintMargins('none')}
                            className="accent-[var(--primary)]"
                          />
                          {t('create.printMarginsNone')}
                        </label>
                      </div>
                      <p className="mt-1 leading-snug text-[var(--muted)]">
                        {printMargins === 'none'
                          ? t('create.printMarginsNoneHint', {
                              size: formatLabel(profile.pageTrimMm),
                            })
                          : t('create.printMarginsBleedHint', {
                              sheet: formatLabel(mediaSize(profile)),
                              trim: formatLabel(profile.pageTrimMm),
                              bleed: profile.bleedMm,
                            })}
                      </p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex justify-end border-t border-[var(--border)] pt-5">
            <button
              type="button"
              className="pcs-btn pcs-btn--primary px-6"
              onClick={() => goTo(2)}
              disabled={!typeId || !profileId}
            >
              {t('create.next')} <ArrowRight size={15} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section aria-labelledby="create-editor" data-testid="editor">
          <h2 id="create-editor" className="sr-only">
            {t('create.stepEditor')}
          </h2>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            data-testid="photo-input"
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files ? Array.from(event.target.files) : [];
              event.target.value = '';
              void onUpload(picked);
            }}
          />

          <div
            className={cn(
              'grid gap-4',
              isPoster
                ? 'lg:grid-cols-[300px_minmax(0,1fr)]'
                : 'lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_320px]',
            )}
          >
            <aside
              className="pcs-card h-fit overflow-hidden p-0 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain"
              aria-label={t('create.settings')}
            >
              <div
                role="tablist"
                aria-label={t('create.settings')}
                className="sticky top-0 z-10 grid grid-cols-3 border-b border-[var(--border)] bg-[var(--surface)]"
              >
                {EDITOR_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={editorTab === tab.id}
                    data-testid={`editor-tab-${tab.id}`}
                    onClick={() => setEditorTab(tab.id)}
                    className={cn(
                      'h-12 border-b-[3px] text-sm font-bold transition',
                      editorTab === tab.id
                        ? 'border-[var(--primary)] text-[var(--primary)]'
                        : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]',
                    )}
                  >
                    {t(tab.key)}
                  </button>
                ))}
              </div>

              {editorTab === 'photos' ? (
                <div className="space-y-3 p-3" role="tabpanel">
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--primary w-full"
                    onClick={() => openUpload('all')}
                    aria-label={t('create.uploadAll')}
                    data-testid="upload-all"
                    disabled={busy}
                  >
                    {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                    {t('create.uploadAll')}
                  </button>
                  <p className="text-xs leading-snug text-[var(--muted)]">
                    <b className="text-[var(--text)]">
                      {t('create.photoCount', { count: photos.length })}
                    </b>
                    {' · '}
                    {!photos.length && photoSource === 'demo' && !demoLoaded
                      ? t('create.loadingDemo')
                      : isPoster
                        ? t('create.trayHintPoster')
                        : t('create.trayHint', { page: currentPageLabel })}
                  </p>
                  {photos.length ? (
                    <div className="grid grid-cols-3 gap-2" data-testid="photo-tray">
                      {photos.map((photo) => (
                        <TrayPhoto
                          key={photo.id}
                          photo={photo}
                          active={currentSlotPhotoId === photo.id}
                          uses={photoUses[photo.id] ?? 0}
                          label={t('create.trayPlace', { page: currentPageLabel })}
                          disabled={isPoster || !currentSlotKey}
                          onPick={() => placePhotoOnCurrentPage(photo.id)}
                        />
                      ))}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className="pcs-btn w-full text-xs"
                    onClick={distributePhotos}
                    disabled={!photos.length || busy}
                  >
                    <Shuffle size={14} /> {t('create.distributePhotos')}
                  </button>
                  <p className="text-xs text-[var(--muted)]">{slotHint}</p>
                </div>
              ) : null}

              {editorTab === 'design' ? (
                <div className="space-y-3 p-3" role="tabpanel">
                  <p className="text-xs leading-snug text-[var(--muted)]">
                    {t('create.designScopeHint')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {CALENDAR_STYLES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => chooseStyle(item)}
                        aria-pressed={styleId === item.id}
                        className={cn(
                          'pcs-btn justify-start text-xs',
                          styleId === item.id && 'ring-2 ring-[var(--primary)]',
                        )}
                      >
                        <span
                          aria-hidden
                          className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ background: item.palette.accent }}
                        />
                        {t(item.nameKey)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="pcs-btn w-full text-xs"
                    onClick={applyGeneratedDesign}
                    title={t('create.aiDesignHint')}
                  >
                    <Sparkles size={14} /> {t('create.aiDesign')}
                  </button>
                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
                    <SelectField
                      label={t('create.yearLabel')}
                      value={String(year)}
                      onChange={(value) => {
                        setYear(Number(value));
                        selectObject(null);
                      }}
                    >
                      {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </SelectField>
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
                  </div>
                  <details className="rounded-lg border border-[var(--border)] p-2">
                    <summary className="cursor-pointer text-sm font-bold">
                      {t('create.panelCalendar')}
                    </summary>
                    <div className="mt-3 space-y-4">{calendarDesignFields}</div>
                  </details>
                  <details className="rounded-lg border border-[var(--border)] p-2">
                    <summary className="cursor-pointer text-sm font-bold">
                      {t('create.panelBadge')}
                    </summary>
                    <div className="mt-3 space-y-4">{badgeDesignFields}</div>
                  </details>
                </div>
              ) : null}

              {editorTab === 'events' ? (
                <div className="space-y-3 p-3" role="tabpanel">
                  <p className="text-xs leading-snug text-[var(--muted)]">
                    {t('create.notesHint')}
                  </p>
                  {eventsFields}
                  <details className="rounded-lg border border-[var(--border)] p-2">
                    <summary className="cursor-pointer text-sm font-bold">
                      {t('create.sectionNotesText')}
                    </summary>
                    <div className="mt-3 space-y-2">{notesTextFields}</div>
                  </details>
                </div>
              ) : null}
            </aside>

            <div className="order-first min-w-0 space-y-3 lg:order-none">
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
                    posterKey={
                      slotKeys.includes(posterFocusKey)
                        ? posterFocusKey
                        : (slotKeys[0] ?? 'month-0')
                    }
                    busy={busy}
                    modeLabel={modeLabel}
                    modeIcon={modeIcon}
                    cropRectFor={slotCropRect}
                    onEditPhoto={openPhotoEditor}
                    onSelectPoster={setPosterFocusKey}
                    onUpload={(key) => openUpload(key)}
                    onMode={setSlotMode}
                    onRemove={clearSlot}
                    onMoveOffset={movePosterOffset}
                    onResetOffset={resetPosterOffset}
                  />
                ) : null
              ) : doc && currentPage ? (
                <>
                  <ObjectEditor
                    doc={doc}
                    pageIndex={pageIndex}
                    locale={locale}
                    zoom={previewZoom}
                    selectedIndex={objectSelection}
                    editingTextIndex={editingTextIndex}
                    textSelection={textSelection}
                    onSelect={selectObject}
                    onEditText={editTextObject}
                    onEditPhoto={openObjectPhotoEditor}
                    onTextSelection={setTextSelection}
                    onPatch={patchObject}
                    onInsert={insertObject}
                    onDuplicate={duplicateObjectAt}
                    onDelete={deleteObjectAt}
                    onZoomChange={setPreviewZoom}
                    onBoundary={() => showHint(t('objectEditor.boundary'))}
                    onReplacePhoto={() => {
                      setEditorTab('photos');
                      showHint(t('create.replaceFromTray'));
                    }}
                  />
                  <nav
                    aria-label={t('create.pagesNav')}
                    data-testid="page-strip"
                    className="pcs-card flex items-end gap-2 overflow-x-auto p-2"
                  >
                    <button
                      type="button"
                      className="pcs-btn pcs-btn--ghost pcs-btn--icon shrink-0 self-center"
                      aria-label={t('create.prevPage')}
                      title={t('create.prevPage')}
                      disabled={pageIndex <= 0}
                      onClick={() => goToPage(pageIndex - 1)}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    {doc.pages.map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => goToPage(index)}
                        aria-current={index === pageIndex ? 'page' : undefined}
                        className={cn(
                          'flex shrink-0 flex-col items-center gap-1 rounded-lg p-1 text-[11px] font-bold transition',
                          index === pageIndex
                            ? 'text-[var(--primary)] ring-2 ring-[var(--primary)]'
                            : 'text-[var(--muted)] hover:bg-[var(--surface-2)]',
                        )}
                      >
                        <span className="block w-14 overflow-hidden rounded-sm shadow-sm ring-1 ring-[var(--border)]">
                          <PageThumb doc={doc} pageIndex={index} widthPx={64} />
                        </span>
                        {pageLabel(item, locale, t)}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="pcs-btn pcs-btn--ghost pcs-btn--icon shrink-0 self-center"
                      aria-label={t('create.nextPage')}
                      title={t('create.nextPage')}
                      disabled={pageIndex >= totalPages - 1}
                      onClick={() => goToPage(pageIndex + 1)}
                    >
                      <ChevronRight size={18} />
                    </button>
                  </nav>
                </>
              ) : null}
            </div>

            {!isPoster && doc ? (
              <div className="flex flex-col gap-3 lg:col-span-2 xl:col-span-1">
                <div className="pcs-card space-y-2 p-3 text-xs" data-testid="scope-card">
                  <p className="font-bold text-sm">{currentPageLabel}</p>
                  <p className="leading-snug text-[var(--muted)]">{t('create.pageScopeHint')}</p>
                  {canApplyToAllMonths ? (
                    <button
                      type="button"
                      className="pcs-btn w-full text-xs"
                      onClick={applySelectionToAllMonths}
                    >
                      <Copy size={14} /> {t('create.applyToAllMonths')}
                    </button>
                  ) : null}
                </div>
                <ObjectInspector
                  doc={doc}
                  pageIndex={pageIndex}
                  selectedIndex={objectSelection}
                  selection={textSelection}
                  onSelectionChange={setTextSelection}
                  onEditText={editTextObject}
                  onSelect={selectObject}
                  onEditPhoto={openObjectPhotoEditor}
                  onPatch={patchObject}
                  onDelete={deleteObject}
                />
              </div>
            ) : null}
          </div>

          {(() => {
            if (!photoEditorKey) return null;
            const slot = slotState[photoEditorKey];
            const photo = photos.find((item) => item.id === slot?.photoId);
            const node = photoNodeForSlot(photoEditorKey);
            if (!slot || !photo || !node) return null;
            return (
              <PhotoEditorDialog
                key={photoEditorKey + ':' + photo.id}
                photo={photo}
                frameMm={{ w: node.transform.w, h: node.transform.h }}
                value={{
                  crop: slot.crop,
                  rotation: slot.rotation ?? 0,
                  brightness: slot.brightness ?? 1,
                  contrast: slot.contrast ?? 1,
                  saturation: slot.saturation ?? 1,
                  blur: slot.blur ?? 0,
                  grayscale: slot.grayscale ?? 0,
                  sepia: slot.sepia ?? 0,
                  hueRotate: slot.hueRotate ?? 0,
                }}
                startCrop={slotCropRect(photoEditorKey)}
                onApply={(value) => applyPhotoEdit(photoEditorKey, value)}
                onCancel={() => setPhotoEditorKey(null)}
              />
            );
          })()}

          {(() => {
            if (!objectPhotoEdit || !doc) return null;
            const page = doc.pages[objectPhotoEdit.pageIndex];
            const node = page?.objects[objectPhotoEdit.objectIndex];
            if (!page || !node || node.kind !== 'photo') return null;
            const photo = photos.find((item) => item.id === node.photoId);
            if (!photo) return null;
            return (
              <PhotoEditorDialog
                key={`object:${node.id}:${photo.id}`}
                photo={photo}
                frameMm={{ w: node.transform.w, h: node.transform.h }}
                value={{
                  crop: node.cropRect && !node.cropAuto ? node.cropRect : undefined,
                  rotation: node.contentRotation ?? 0,
                  brightness: node.filters?.brightness ?? 1,
                  contrast: node.filters?.contrast ?? 1,
                  saturation: node.filters?.saturation ?? 1,
                  blur: node.filters?.blur ?? 0,
                  grayscale: node.filters?.grayscale ?? 0,
                  sepia: node.filters?.sepia ?? 0,
                  hueRotate: node.filters?.hueRotate ?? 0,
                }}
                startCrop={node.cropRect}
                onApply={applyObjectPhotoEdit}
                onCancel={() => setObjectPhotoEdit(null)}
              />
            );
          })()}

          <div className="sticky bottom-0 z-20 -mx-4 mt-5 flex items-center gap-2 border-t border-[var(--border)] bg-[var(--bg)]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4">
            <button type="button" className="pcs-btn" onClick={() => goTo(1)} disabled={busy}>
              <ArrowLeft size={15} /> {t('create.stepFormat')}
            </button>
            <span className="ml-auto hidden text-xs text-[var(--muted)] sm:inline">
              {t('create.autosaved')}
            </span>
            <button
              type="button"
              className="pcs-btn pcs-btn--primary ml-auto sm:ml-0"
              onClick={nextFromPhotos}
              disabled={busy}
              data-testid="to-download"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : null}
              {t('create.toDownload')} <ArrowRight size={15} />
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 && doc ? (
        <section aria-labelledby="create-download" data-testid="download">
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0">
              <h2 id="create-download" className="pcs-display text-2xl">
                {t('create.downloadTitle')}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{t('create.downloadSubtitle')}</p>
              <ul className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-4">
                {doc.pages.map((item, index) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="group flex w-full flex-col gap-2 text-left text-xs font-bold"
                      onClick={() => {
                        goToPage(index);
                        setStep(2);
                      }}
                      title={t('create.editThisPage')}
                    >
                      <span className="block overflow-hidden rounded-sm shadow-md ring-1 ring-[var(--border)] transition group-hover:ring-2 group-hover:ring-[var(--primary)]">
                        <PageThumb doc={doc} pageIndex={index} widthPx={260} />
                      </span>
                      {pageLabel(item, locale, t)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <aside className="pcs-card space-y-4 p-5 lg:sticky lg:top-20">
              <div>
                <p className="text-lg font-bold">
                  {typeId ? t(`typeName.${typeId}`) : ''}
                  {profile ? ` · ${formatLabel(profile.pageTrimMm)} ${t('common.mm')}` : ''}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {t('create.downloadSummary', {
                    pages: totalPages,
                    style: style ? t(style.nameKey) : '',
                    year,
                  })}
                </p>
              </div>

              <div className="rounded-xl bg-[var(--surface-2)] p-3 text-xs leading-snug">
                <p className="font-bold">
                  {flags.paymentsEnabled ? t('create.qualityPrint') : t('create.qualityProof')}
                </p>
                <p className="mt-1 text-[var(--muted)]">
                  {flags.paymentsEnabled
                    ? t('create.exportPrintHint')
                    : t('create.exportProofHint')}
                </p>
              </div>

              {profile ? (
                <details className="rounded-xl border border-[var(--border)] p-3 text-xs">
                  <summary className="cursor-pointer text-sm font-bold">
                    {t('create.printTitle')}
                  </summary>
                  <fieldset className="mt-3 space-y-2">
                    <legend className="sr-only">{t('create.printTitle')}</legend>
                    <label className="flex items-start gap-2">
                      <input
                        type="radio"
                        name="print-margins"
                        checked={printMargins === 'bleed'}
                        onChange={() => setPrintMargins('bleed')}
                        className="mt-0.5 accent-[var(--primary)]"
                      />
                      <span>
                        <b>{t('create.printMarginsBleed', { bleed: profile.bleedMm })}</b>
                        <br />
                        <span className="text-[var(--muted)]">
                          {t('create.printMarginsBleedHint', {
                            sheet: formatLabel(mediaSize(profile)),
                            trim: formatLabel(profile.pageTrimMm),
                            bleed: profile.bleedMm,
                          })}
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2">
                      <input
                        type="radio"
                        name="print-margins"
                        checked={printMargins === 'none'}
                        onChange={() => setPrintMargins('none')}
                        className="mt-0.5 accent-[var(--primary)]"
                      />
                      <span>
                        <b>{t('create.printMarginsNone')}</b>
                        <br />
                        <span className="text-[var(--muted)]">
                          {t('create.printMarginsNoneHint', {
                            size: formatLabel(profile.pageTrimMm),
                          })}
                        </span>
                      </span>
                    </label>
                  </fieldset>
                  <p className="mt-2 text-[var(--muted)]">
                    {t('create.printMarginsShort', {
                      bleed: profile.bleedMm,
                      safe: profile.safeMm,
                    })}
                    {profile.bindingEdgeMm
                      ? ` · ${t(profile.construction === 'desk-tent' ? 'create.printSpring' : 'create.printSpine')} ${profile.bindingEdgeMm} ${t('common.mm')}`
                      : ''}
                  </p>
                </details>
              ) : null}

              <button
                type="button"
                className="pcs-btn pcs-btn--primary h-12 w-full text-base"
                onClick={() => void onExport()}
                disabled={busy}
                data-testid="export-pdf"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />}
                {t('create.export')}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <button type="button" className="pcs-btn text-xs" onClick={() => setStep(2)}>
                  <ArrowLeft size={14} /> {t('create.backToEditor')}
                </button>
                <button
                  type="button"
                  className="text-xs font-semibold text-[var(--primary)]"
                  onClick={() => {
                    if (window.confirm(t('create.restartConfirm'))) restart();
                  }}
                >
                  {t('create.restart')}
                </button>
              </div>
            </aside>
          </div>
        </section>
      ) : null}

      {hint ? (
        <p
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--surface)] px-4 py-2 text-sm shadow-lg ring-1 ring-[var(--border)]"
        >
          {hint}
        </p>
      ) : null}

      {banner ? (
        <p role="status" className="mt-5 rounded-xl bg-[var(--surface-2)] px-4 py-2 text-sm">
          {banner}
        </p>
      ) : null}
    </div>
  );
}
