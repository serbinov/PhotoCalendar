/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Lock,
  Loader2,
  Image as ImageIcon,
  Palette,
  Shapes,
  SlidersHorizontal,
  Pencil,
  Redo2,
  Undo2,
  Plus,
  Crop,
  Shuffle,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react';
import type {
  CoverPhotoSpec,
  CoverTextSpec,
  CustomObjects,
  ObjNode,
  TextNode,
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
  artistPlaceholder,
  badgeTextColor,
  CALENDAR_STYLES,
  FAMILY_HAND,
  FAMILY_MONO,
  FAMILY_SERIF,
  findStyle,
  isArtistCaption,
  STYLE_FONT,
  styleCalendarLayout,
  type StyleDef,
} from '@/core/templates/styles';
import { daysInMonth } from '@/core/calendar/calendarEngine';
import {
  PRINT_PROFILES,
  componentTrimMm,
  findProfile,
  getProfile,
} from '@/core/print/printProfiles';
import { createStoredZip } from '@/lib/zip';
import { EXPORT_SKU, createCheckout } from '@/core/payment';
import { hasEntitlement } from '@/core/payment/entitlement';
import {
  isPrintTarget,
  PRINT_TARGETS,
  targetBleedMm,
  targetColor,
  type PrintTarget,
} from '@/core/print/printShops';
import { DEFAULT_FORMAT, FORMAT_CATALOG, FAMILIES_BY_SIZE } from '@/core/print/formatCatalog';
import { FormatStep } from './FormatStep';
import { PosterLayoutPicker } from './PosterLayoutPicker';
import { StylePicker, type StylePreviews } from './StylePicker';
import { formatLabel } from '@/core/print/formats';
import { createDraftProject } from './draftProject';
import { applyCoverEdits } from './coverEdits';
import { applyPosterOffsets } from '@/core/templates/posterEdits';
import { syncedCellEdits } from '@/core/editor/cellSync';
import {
  dropPlacement,
  hasSharedLook,
  isMonthPage,
  resetEditsAcrossMonths,
  syncEditsAcrossMonths,
  withoutPlacement,
} from '@/core/editor/monthSync';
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
  clampNodeTransform,
  clampTransformToPage,
  findObjectByKey,
  maxZ,
  objectKeyFor,
  pageKeyFor,
} from '@/core/editor/objectRules';
import { detectPhotoContent } from '@/lib/photoContent';
import { formatDate, monthNameCapitalized } from '@/lib/dateFormat';
import { loadPhotoImage, photoThumbUrl } from '@/lib/photoImages';
import { flags } from '@/lib/flags';
import { cn, uid } from '@/lib/utils';
import { PageThumb } from './PageThumb';
import { StandPanels, StandThumb } from './StandStrip';
import { fillRepeatedSlots, onlyNewPhotos } from '@/core/photos/photoSlots';
import {
  badgeTitleEdits,
  badgeTitleIndex,
  dropBadgeVisibility,
  dropPatchFields,
  isBadgePart,
  isBadgePlate,
  repairBadgeVisibility,
} from '@/core/editor/badgeEdits';
import {
  editForCopy,
  keepOnOneMonth,
  sameMonthGroup,
  spreadAcrossMonths,
} from '@/core/editor/monthGroup';
import { layerMove, type LayerStep } from '@/core/editor/layerOrder';
import { effectiveCropAspect, refitCrop, turnCrop } from '@/core/photos/cropModel';
import { PhotoEditorDialog, type PhotoEditValue } from './PhotoEditorDialog';
import { BadgeStylePicker } from './BadgeStylePicker';
import { PhotoModeControl, type PhotoMode } from './PhotoModeControl';
import { isLowResolution, photoPrintDpi } from '@/core/photos/printResolution';
import { ObjectEditor, PHOTO_DRAG_TYPE, type ObjectInsertType } from './ObjectEditor';
import { ObjectInspector } from './ObjectInspector';
import { AddObjectGrid } from './AddObjectMenu';
import { PanelSection } from './PanelSection';
import { DraftNumberInput } from './DraftNumberInput';
import { FREE_WATERMARK } from '@/core/export/watermark';
import { holidaysOf } from '@/core/events/holidays';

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
type PosterLayout = NonNullable<CalendarLayout['posterLayout']>;

/** Posters saved before the choice existed keep their twelve photos; new ones start with one. */
function startLayout(project: ProjectDoc | null | undefined, styleId: string): CalendarLayout {
  const saved = project?.calendar.layout ?? styleCalendarLayout(styleId);
  const savedPoster = project?.pages.some((page) => page.role === 'poster');
  return { ...saved, posterLayout: saved.posterLayout ?? (savedPoster ? 'months' : 'single') };
}

interface TypeDef {
  id: TypeId;
  family: PrintFamily;
  profileIds: string[];
}

const TYPES: TypeDef[] = FAMILIES_BY_SIZE.map((family) => ({
  id: family as TypeId,
  family,
  profileIds: [...FORMAT_CATALOG[family]],
}));

const STEPS = [
  { n: 1, key: 'create.stepFormat' },
  { n: 2, key: 'create.stepEditor' },
  { n: 3, key: 'create.stepDownload' },
] as const;

type EditorTab = 'photos' | 'styles' | 'elements';

const EDITOR_TABS: { id: EditorTab; key: string }[] = [
  { id: 'photos', key: 'create.tabPhotos' },
  { id: 'styles', key: 'create.tabStyles' },
  { id: 'elements', key: 'create.tabElements' },
];

const PREVIEW_STYLE = 'classic';
/** Saved projects without a style were made when this one was the default. */
const UNSTYLED_PROJECT_STYLE = 'warm';

function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000);
}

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
  hiddenHolidays: string[];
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
  if (a.hiddenHolidays !== b.hiddenHolidays) return false;
  if (a.slotState !== b.slotState || a.focusById !== b.focusById) return false;
  if (a.objectEdits !== b.objectEdits || a.customObjects !== b.customObjects) return false;
  if (a.coverTexts !== b.coverTexts || a.coverPhoto !== b.coverPhoto) return false;
  if (a.posterOffsets !== b.posterOffsets) return false;
  return true;
}

function rememberDraftInUrl(id: string | null): void {
  const query = id ? `?project=${id}` : '';
  if (window.location.search === query) return;
  const step = historyStep(window.history.state);
  window.history.replaceState(
    step ? { [STEP_STATE]: step } : null,
    '',
    `${window.location.pathname}${query}`,
  );
}

/** The wizard step kept in the browser history, so Back returns to the previous step. */
const STEP_STATE = 'pcsStep';

function historyStep(state: unknown): number | null {
  const step = (state as Record<string, unknown> | null)?.[STEP_STATE];
  return typeof step === 'number' ? step : null;
}

function keepStepInHistory(step: number, mode: 'push' | 'replace'): void {
  const state = { [STEP_STATE]: step };
  if (mode === 'push') window.history.pushState(state, '', window.location.href);
  else window.history.replaceState(state, '', window.location.href);
}

const DEFAULT_PROFILE = DEFAULT_FORMAT.flip;

const CALENDAR_FONTS = [
  { value: STYLE_FONT, label: 'Raleway' },
  { value: FAMILY_MONO, label: 'Spline Sans Mono' },
  { value: FAMILY_SERIF, label: 'Playfair Display' },
  { value: FAMILY_HAND, label: 'Caveat' },
  { value: "'PCS Caveat', 'Comic Sans MS', cursive", label: 'Caveat Classic' },
  { value: 'Nunito, Segoe UI, Arial, sans-serif', label: 'Nunito' },
  { value: "'PCS Lora', Georgia, serif", label: 'Lora' },
  { value: "'PCS Montserrat', 'Segoe UI', sans-serif", label: 'Montserrat' },
  { value: "'PCS Rubik', 'Segoe UI', sans-serif", label: 'Rubik' },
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

const SLOT_MODES: Record<PhotoMode, SlotMode> = {
  cover: 'auto',
  contain: 'fit',
  stretch: 'stretch',
};

function slotFromPhotoEdit(photoId: string, value: PhotoEditValue): SlotConfig {
  const changed = (amount: number, neutral: number) =>
    Math.abs(amount - neutral) < 0.001 ? undefined : amount;
  const turned = ((((value.rotation + 180) % 360) + 360) % 360) - 180;
  return {
    photoId,
    mode: SLOT_MODES[value.mode],
    crop: value.crop,
    rotation: changed(turned, 0),
    brightness: changed(value.brightness, 1),
    contrast: changed(value.contrast, 1),
    saturation: changed(value.saturation, 1),
    blur: changed(value.blur, 0),
    grayscale: changed(value.grayscale, 0),
    sepia: changed(value.sepia, 0),
    hueRotate: changed(value.hueRotate, 0),
  };
}

function photoEditFromNode(node: PhotoNode): PhotoEditValue {
  return {
    mode: node.crop,
    crop: node.cropRect && !node.cropAuto ? node.cropRect : undefined,
    rotation: node.contentRotation ?? 0,
    brightness: node.filters?.brightness ?? 1,
    contrast: node.filters?.contrast ?? 1,
    saturation: node.filters?.saturation ?? 1,
    blur: node.filters?.blur ?? 0,
    grayscale: node.filters?.grayscale ?? 0,
    sepia: node.filters?.sepia ?? 0,
    hueRotate: node.filters?.hueRotate ?? 0,
  };
}

function patchFromPhotoEdit(value: PhotoEditValue): ObjectEdit['patch'] {
  const slot = slotFromPhotoEdit('', value);
  const adjusted =
    slot.brightness ??
    slot.contrast ??
    slot.saturation ??
    slot.blur ??
    slot.grayscale ??
    slot.sepia ??
    slot.hueRotate;
  return {
    crop: value.mode,
    cropRect: value.crop,
    cropAuto: false,
    contentRotation: slot.rotation,
    panX: 0,
    panY: 0,
    zoom: 1,
    filters:
      adjusted === undefined
        ? undefined
        : {
            ...defaultPhotoFilters(),
            brightness: value.brightness,
            contrast: value.contrast,
            saturation: value.saturation,
            blur: value.blur,
            grayscale: value.grayscale,
            sepia: value.sepia,
            hueRotate: value.hueRotate,
          },
  };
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
    if (slot.mode !== 'auto') {
      return {
        ...base,
        crop: slot.mode === 'fit' ? ('contain' as const) : ('stretch' as const),
        cropRect: slot.crop,
        cropAuto: false,
        panX: 0,
        panY: 0,
        zoom: 1,
      };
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
      if (page.role === 'poster' || page.role === 'backing' || page.role === 'final') {
        let monthIndex = 0;
        return {
          ...page,
          objects: page.objects.map((node) => {
            if (node.kind !== 'photo') return node;
            const next = applyNode(node, slotKeyForMonth(node.cell?.index ?? monthIndex));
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

function typeForProfile(id: string | null | undefined): TypeId | null {
  if (!id) return null;
  const family = findProfile(id)?.family;
  return family === 'flip' || family === 'desk' || family === 'poster' ? family : null;
}

function profilesFor(type: TypeId | null): PrintProfile[] {
  const def = TYPES.find((item) => item.id === type);
  if (!def) return [];
  return def.profileIds
    .map((id) => PRINT_PROFILES.find((profile) => profile.id === id))
    .filter((profile): profile is PrintProfile => Boolean(profile));
}

const PROFILES_BY_TYPE: Record<TypeId, PrintProfile[]> = {
  flip: profilesFor('flip'),
  desk: profilesFor('desk'),
  poster: profilesFor('poster'),
};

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
  if (page.role === 'backing') return t('create.base');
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

type MobilePanel = EditorTab | 'properties';

const MOBILE_PANELS: Array<{ id: MobilePanel; key: string; icon: typeof ImageIcon }> = [
  { id: 'photos', key: 'create.tabPhotos', icon: ImageIcon },
  { id: 'styles', key: 'create.tabStyles', icon: Palette },
  { id: 'elements', key: 'create.tabElements', icon: Shapes },
  { id: 'properties', key: 'create.tabProperties', icon: SlidersHorizontal },
];

function EventGroup({
  id,
  title,
  addLabel,
  onAdd,
  children,
}: {
  id: string;
  title: string;
  addLabel: string;
  onAdd: () => void;
  children: ReactNode;
}) {
  return (
    <section data-testid={`events-${id}`} aria-label={title}>
      <div className="flex min-h-12 items-center justify-between gap-2">
        <h3 className="text-[0.9375rem] font-medium">{title}</h3>
        <button
          type="button"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] text-[var(--primary)] transition hover:bg-[var(--surface-3)] pointer-coarse:size-11"
          aria-label={addLabel}
          title={addLabel}
          onClick={onAdd}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      {children}
    </section>
  );
}

const PAGE_DRAG_TYPE = 'application/x-pcal-page';

function TrayPhoto({
  photo,
  active,
  uses,
  label,
  disabled,
  onPick,
  lowRes,
  lowResLabel,
  onRemove,
  removeLabel,
}: {
  photo: PhotoRef;
  active: boolean;
  uses: number;
  lowRes?: boolean;
  lowResLabel?: string;
  label: string;
  disabled: boolean;
  onPick: () => void;
  onRemove?: () => void;
  removeLabel?: string;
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
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (!disabled) onPick();
        }}
        aria-disabled={disabled}
        aria-label={uses === 1 ? label : `${label} · ×${uses}`}
        aria-pressed={active}
        title={label}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(PHOTO_DRAG_TYPE, photo.id);
          event.dataTransfer.effectAllowed = 'copy';
        }}
        className={cn(
          'relative block aspect-square w-full cursor-grab overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-2)] ring-offset-2 ring-offset-[var(--surface)] transition active:cursor-grabbing',
          active ? 'ring-2 ring-[var(--primary)]' : 'hover:ring-2 hover:ring-[var(--primary)]/50',
          disabled && 'opacity-60',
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
        {lowRes ? (
          <span
            data-testid="tray-low-res"
            title={lowResLabel}
            className="absolute left-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow"
          >
            <TriangleAlert size={12} />
          </span>
        ) : null}
        {active ? (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 grid size-5.5 place-items-center rounded-full bg-[var(--primary)] text-[var(--primary-contrast)]"
          >
            <Check size={13} strokeWidth={3} />
          </span>
        ) : null}
        {uses !== 1 ? (
          <span
            aria-hidden="true"
            className="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 text-[11px] font-bold text-white"
          >
            ×{uses}
          </span>
        ) : null}
      </button>
      {onRemove ? (
        <button
          type="button"
          aria-label={`${removeLabel}: ${photo.fileName}`}
          title={removeLabel}
          onClick={onRemove}
          className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow)] hover:text-[var(--primary)]"
        >
          <Trash2 size={14} />
        </button>
      ) : null}
    </div>
  );
}

export interface CreateWizardProps {
  initialProject?: ProjectDoc | null;
}

export function CreateWizard({ initialProject = null }: CreateWizardProps) {
  const { t, locale } = useT();
  const stripRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const initialStyle = searchParams?.get('style') ?? '';
  const initialFormat = (() => {
    const value = searchParams?.get('format') ?? '';
    return findProfile(value) ? value : '';
  })();
  const initialHasStyle = CALENDAR_STYLES.some((style) => style.id === initialStyle);
  const savedStyle = initialProject?.meta.styleId ?? '';
  const initialProjectStyle = CALENDAR_STYLES.some((style) => style.id === savedStyle)
    ? savedStyle
    : initialHasStyle
      ? initialStyle
      : initialProject
        ? UNSTYLED_PROJECT_STYLE
        : PREVIEW_STYLE;

  const [savedBadge] = useState(() =>
    repairBadgeVisibility(
      initialProject?.meta.objectEdits,
      startLayout(initialProject, initialProjectStyle),
    ),
  );
  const [step, setStep] = useState<number>(initialProject ? 2 : initialHasStyle ? 2 : 1);
  const firstStep = useRef(step);
  useEffect(() => {
    keepStepInHistory(firstStep.current, 'replace');
  }, []);
  const [typeId, setTypeId] = useState<TypeId | null>(
    initialProject
      ? typeForProfile(initialProject.printProfileId)
      : (typeForProfile(initialFormat) ?? 'flip'),
  );
  const [profileId, setProfileId] = useState<string | null>(
    initialProject?.printProfileId ?? (initialFormat ? initialFormat : DEFAULT_PROFILE),
  );
  const [styleId, setStyleId] = useState<string>(initialProjectStyle);
  const [printMargins, setPrintMargins] = useState<PrintTarget>(() => {
    const saved = initialProject?.meta.printMargins;
    return isPrintTarget(saved) ? saved : 'bleed';
  });
  const [coverTexts, setCoverTexts] = useState<CoverTextSpec[] | undefined>(
    initialProject?.meta.coverTexts,
  );
  const [coverPhoto, setCoverPhoto] = useState<CoverPhotoSpec | undefined>(
    initialProject?.meta.coverPhoto,
  );
  const [posterOffsets, setPosterOffsets] = useState<PosterOffsets | undefined>(
    initialProject?.meta.posterOffsets,
  );
  const [objectEdits, setObjectEdits] = useState<ObjectEdits | undefined>(savedBadge.edits);
  const [customObjects, setCustomObjects] = useState<CustomObjects | undefined>(
    initialProject?.meta.customObjects,
  );
  const [photos, setPhotos] = useState<PhotoRef[]>(() =>
    initialProject ? initialProject.photos : demoPhotoRefs(DEMO_SOURCES.slice(0, DEMO_PHOTO_COUNT)),
  );
  const [photoSource, setPhotoSource] = useState<'demo' | 'own'>(() =>
    initialProject &&
    !(
      initialProject.photos.length &&
      initialProject.photos.every((photo) => isDemoPhotoId(photo.id))
    )
      ? 'own'
      : 'demo',
  );
  const [title, setTitle] = useState(() => {
    const saved = initialProject?.meta.title ?? '';
    return saved === String(initialProject?.calendar.year) ? '' : saved;
  });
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
  const [hiddenHolidays, setHiddenHolidays] = useState<string[]>(
    initialProject?.meta.hiddenHolidays ?? [],
  );
  const [captions, setCaptions] = useState<CaptionDraft[]>(() => {
    const saved = initialProject?.meta.captions;
    if (saved) return saved.map((item) => ({ ...item, id: uid('caption') }));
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
  const [draftId, setDraftId] = useState(() => initialProject?.id ?? uid('project'));
  const [banner, setBanner] = useState<string | null>(null);
  useEffect(() => {
    if (!banner || busy) return;
    const timer = window.setTimeout(() => setBanner(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [banner, busy]);
  const [hint, setHint] = useState<string | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [editorTab, setEditorTab] = useState<EditorTab>('photos');
  const [mobilePanel, setMobilePanel] = useState<MobilePanel | null>(null);
  const [entitled, setEntitled] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntitled(hasEntitlement(EXPORT_SKU)));
    return () => cancelAnimationFrame(frame);
  }, [step]);
  const toggleMobilePanel = (panel: MobilePanel) => {
    if (panel !== 'properties') setEditorTab(panel);
    setMobilePanel((current) => (current === panel ? null : panel));
  };
  const [objectPhotoEdit, setObjectPhotoEdit] = useState<{
    pageIndex: number;
    objectIndex: number;
  } | null>(null);
  const [objectSelection, setObjectSelection] = useState<number | null>(null);
  const [editingTextIndex, setEditingTextIndex] = useState<number | null>(null);
  const [textSelection, setTextSelection] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [demoLoaded, setDemoLoaded] = useState(true);
  const [focusById, setFocusById] = useState<Record<string, FocusPoint>>({});
  const [year, setYear] = useState(initialProject?.calendar.year ?? 2027);
  const [calendarLayout, setCalendarLayout] = useState<CalendarLayout>(savedBadge.layout);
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

  useEffect(() => {
    profileIdRef.current = profileId;
  }, [profileId]);

  useEffect(() => {
    const strip = stripRef.current;
    const current = strip?.children[pageIndex];
    if (!strip || !current) return;
    const box = current.getBoundingClientRect();
    const view = strip.getBoundingClientRect();
    strip.scrollLeft += box.left + box.width / 2 - (view.left + view.width / 2);
  }, [pageIndex, step]);

  const profile = profileId ? getProfile(profileId) : null;
  const style = styleId ? findStyle(styleId) : null;
  const isPoster = profile?.components.some((component) => component.kind === 'poster') ?? false;
  const slotKeys = useMemo(() => slotKeysFor(profile), [profile]);
  const slots = slotKeys.length;
  const singlePhotoPoster = isPoster && calendarLayout.posterLayout === 'single';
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
  const builtInHolidays = useMemo(() => {
    if (!CALENDAR_STYLES.find((style) => style.id === styleId)?.holidays) return [];
    const own = new Set(
      holidays.filter((item) => item.label.trim()).map((item) => `${item.month}-${item.day}`),
    );
    return holidaysOf(year, locale).filter((item) => !own.has(`${item.month}-${item.day}`));
  }, [styleId, holidays, year, locale]);
  const draftCaptions = useMemo(
    () => captions.map((item) => ({ text: item.text, month: item.month })),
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

  const templateDoc = useMemo(() => {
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
      hiddenHolidays,
      captions: draftCaptions,
      calendarLayout,
      objectEdits,
      customObjects,
    });
    return applyPosterOffsets(
      applyCoverEdits(
        applySlotCrops({ ...base, id: draftId }, slotState, photos, focusById, contentRects),
        coverTexts,
        coverPhoto,
        { year, title: title.trim() },
      ),
      posterOffsets,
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
    hiddenHolidays,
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

  const generatedDoc = useMemo(() => {
    if (!templateDoc || !profileId) return null;
    const buildProfile = getProfile(profileId);
    return applyObjectEdits(
      templateDoc,
      buildProfile.pageTrimMm,
      objectEdits,
      customObjects,
      (page) =>
        buildProfile.components.find((component) => component.kind === page.components.kind)
          ?.trimMm ?? buildProfile.pageTrimMm,
    );
  }, [templateDoc, profileId, objectEdits, customObjects]);

  const doc = loadedDoc ?? generatedDoc;
  const templatePages = (loadedDoc ? undefined : templateDoc?.pages) ?? doc?.pages ?? [];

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

  /** Part of the photo the sheet shows now, also when nobody picked it by hand. */
  const shownCropRect = (node: PhotoNode): PhotoCropRect | undefined => {
    if (node.cropRect) return node.cropRect;
    const photo = photos.find((item) => item.id === node.photoId);
    if (!photo || node.crop !== 'cover' || node.contentRotation) return undefined;
    return computeCrop({
      photo: analyzeDimensions(node.photoId, photo.width, photo.height),
      frameAspect: node.transform.w / node.transform.h,
      frameWidthMm: node.transform.w,
      frameHeightMm: node.transform.h,
      focus: focusById[node.photoId],
    }).rect;
  };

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
      seed: randomSeed(),
      landscapePhotoShare,
      photoCount: photos.length,
    });
    applyStyle(design.styleId);
    setCalendarLayout((current) => ({
      ...design.calendarLayout,
      posterLayout: current.posterLayout,
    }));
    selectObject(null);
    showHint(t('create.aiDesignDone', { name: t(`styleName.${design.styleId}`) }));
  };

  /** Edits are stored under the template name, so renaming an object keeps them attached. */
  const templateKeyFor = (pageIndex: number, objectIndex: number, node: ObjNode): string => {
    const objects = templatePages[pageIndex]?.objects ?? [];
    const source = objects[objectIndex];
    return source && source.kind === node.kind
      ? objectKeyFor(source, objectIndex, objects)
      : objectKeyFor(node, objectIndex, doc?.pages[pageIndex]?.objects ?? []);
  };

  const setBadgeHidden = (hidden: boolean) => {
    setObjectEdits(dropBadgeVisibility);
    setCalendarLayout((current) => ({ ...current, badgeHidden: hidden }));
  };

  const editTextObject = (index: number | null) => {
    if (index === null) {
      setEditingTextIndex(null);
      return;
    }
    setMobilePanel(null);
    setObjectSelection(index);
    setEditingTextIndex(index);
    const node = doc?.pages[pageIndex]?.objects[index];
    const { prefix, name } = artistPlaceholder(locale);
    setTextSelection(
      node && isArtistCaption(node) && node.text === prefix + name
        ? { start: prefix.length, end: node.text.length }
        : { start: 0, end: 0 },
    );
  };

  const signMonth = (month: number, text: string) => {
    setCaptions((current) => {
      const signed = current.find((item) => item.month === month);
      return signed
        ? current.map((item) => (item === signed ? { ...item, text } : item))
        : [...current, { id: uid('caption'), text, month }];
    });
  };

  const patchObject = (
    pageIndex: number,
    objectIndex: number,
    node: ObjNode,
    edit: ObjectEdit,
    custom: boolean,
  ) => {
    if (!doc) return;
    const signedMonth = doc.pages[pageIndex]?.month ?? node.cell?.index;
    if (!custom && isArtistCaption(node) && signedMonth !== undefined) {
      const { text, ...look } = (edit.patch ?? {}) as Partial<TextNode>;
      if (text !== undefined) {
        signMonth(signedMonth, text);
        edit = { ...edit, patch: Object.keys(look).length ? look : undefined };
      }
    }
    const key = pageKeyFor(doc, pageIndex);
    const pageSize = objectPageSizeFor(pageIndex);
    if (custom) {
      setCustomObjects((current) => {
        const next = current ?? {};
        const patchList = (list: ObjNode[]) =>
          list.map((item) => {
            if (!sameMonthGroup(item, node)) return item;
            const own = editForCopy(node, item, edit);
            const patched = own.patch as { photoId?: string } | undefined;
            const photoId = item.kind === 'photo' ? (patched?.photoId ?? item.photoId) : undefined;
            const ref = photoId ? photos.find((photo) => photo.id === photoId) : undefined;
            return applyObjectEdit(
              item,
              own,
              pageSize,
              ref && ref.height > 0 ? ref.width / ref.height : undefined,
            );
          });
        if (!node.monthGroup) return { ...next, [key]: patchList(next[key] ?? []) };
        return Object.fromEntries(
          Object.entries(next).map(([pageKey, list]) => [pageKey, patchList(list)]),
        );
      });
      return;
    }
    if (isBadgePart(node) && edit.visible !== undefined) {
      const showing = edit.visible && calendarLayout.badgeHidden;
      if (showing || (!edit.visible && isBadgePlate(node))) {
        setBadgeHidden(!edit.visible);
        return;
      }
    }
    const pageObjects = doc.pages[pageIndex]?.objects ?? [];
    const updates = [
      { key: templateKeyFor(pageIndex, objectIndex, node), edit },
      ...badgeTitleEdits(pageObjects, node, edit),
      ...syncedCellEdits(pageObjects, objectIndex, edit).map((item) => ({
        key: objectKeyFor(item.node, item.index, pageObjects),
        edit: item.edit,
      })),
    ];
    setObjectEdits((current) => {
      const next = current ?? {};
      const pageEdits = { ...(next[key] ?? {}) };
      for (const update of updates) {
        const previous = pageEdits[update.key] ?? {};
        const change = update.edit;
        pageEdits[update.key] = {
          ...previous,
          ...(change.transform ? { transform: change.transform } : {}),
          ...(change.visible !== undefined ? { visible: change.visible } : {}),
          ...(change.locked !== undefined ? { locked: change.locked } : {}),
          ...(change.opacity !== undefined ? { opacity: change.opacity } : {}),
          ...(change.z !== undefined ? { z: change.z } : {}),
          ...(change.patch ? { patch: { ...(previous.patch ?? {}), ...change.patch } } : {}),
        };
      }
      return syncEditsAcrossMonths(
        { ...next, [key]: pageEdits },
        templatePages,
        pageIndex,
        updates,
      );
    });
  };

  const deleteObject = (pageIndex: number, objectIndex: number, node: ObjNode, custom: boolean) => {
    if (!doc) return;
    if (
      !custom &&
      node.kind === 'calendar' &&
      !window.confirm(
        t(
          isMonthPage(doc.pages[pageIndex])
            ? 'objectEditor.confirmDeleteCalendars'
            : 'objectEditor.confirmDeleteCalendar',
        ),
      )
    ) {
      return;
    }
    const key = pageKeyFor(doc, pageIndex);
    if (custom) {
      setCustomObjects((current) => {
        const next = current ?? {};
        const others = (list: ObjNode[]) => list.filter((item) => !sameMonthGroup(item, node));
        if (!node.monthGroup) return { ...next, [key]: others(next[key] ?? []) };
        return Object.fromEntries(
          Object.entries(next).map(([pageKey, list]) => [pageKey, others(list)]),
        );
      });
    } else {
      patchObject(pageIndex, objectIndex, node, { visible: false }, false);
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

  const moveObjectLayer = (objectIndex: number, step: LayerStep) => {
    const objects = doc?.pages[pageIndex]?.objects;
    if (!doc || !objects) return;
    const customIds = new Set(
      Object.values(doc.meta.customObjects ?? {})
        .flat()
        .map((item) => item.id),
    );
    for (const move of layerMove(objects, objectIndex, step)) {
      const node = objects[move.index]!;
      patchObject(pageIndex, move.index, node, { z: move.z }, customIds.has(node.id));
    }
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
    delete duplicate.monthGroup;
    const key = pageKeyFor(doc, pageIndex);
    const custom = customObjects?.[key]?.some((item) => item.id === node.id) ?? false;
    const everywhere =
      isMonthPage(page) && (custom ? Boolean(node.monthGroup) : hasSharedLook(node));
    setCustomObjects((current) => {
      if (everywhere) {
        return spreadAcrossMonths(current, doc.pages, pageIndex, duplicate, {
          monthName: (month) => monthNameCapitalized(month, locale),
          original: (index) =>
            custom
              ? doc.pages[index]?.objects.find((item) => sameMonthGroup(item, node))
              : originalOnPage(pageIndex, objectIndex, index),
        });
      }
      const next = current ?? {};
      return { ...next, [key]: [...(next[key] ?? []), duplicate] };
    });
    selectObject(page.objects.length);
    showHint(t('objectEditor.duplicated'));
  };

  /** The same template object on another page, with that page's own wording. */
  const originalOnPage = (from: number, objectIndex: number, to: number): ObjNode | undefined => {
    const source = templatePages[from]?.objects ?? [];
    const target = templatePages[to]?.objects ?? [];
    const node = source[objectIndex];
    if (!node) return undefined;
    const index = findObjectByKey(target, objectKeyFor(node, objectIndex, source));
    return doc?.pages[to]?.objects[index];
  };

  const setOnAllMonths = (objectIndex: number, everywhere: boolean) => {
    const node = doc?.pages[pageIndex]?.objects[objectIndex];
    if (!doc || !node) return;
    setCustomObjects((current) =>
      everywhere
        ? spreadAcrossMonths(current, doc.pages, pageIndex, node, {
            monthName: (month) => monthNameCapitalized(month, locale),
          })
        : keepOnOneMonth(current, node),
    );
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
        fill: style?.palette.accent ?? '#d97742',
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

  const stylePreviews = useMemo(() => {
    if (!profile || step !== 2 || editorTab !== 'styles') return null;
    const previewSlots = photos.length
      ? {
          cover: photos[0],
          months: MONTH_KEYS.map((_, month) => photos[(month + 1) % photos.length]),
        }
      : undefined;
    const result: StylePreviews = {};
    for (const item of CALENDAR_STYLES) {
      result[item.id] = createDraftProject({
        profile,
        year,
        firstMonth: 0,
        weekStartsOn: 1,
        locale,
        auto: false,
        photos,
        slotPhotos: isPoster ? slotPhotos : previewSlots,
        styleId: item.id,
        calendarLayout: {
          ...styleCalendarLayout(item.id),
          posterLayout: calendarLayout.posterLayout,
        },
      });
    }
    return result;
  }, [
    step,
    editorTab,
    profile,
    photos,
    year,
    locale,
    calendarLayout.posterLayout,
    isPoster,
    slotPhotos,
  ]);

  const posterPreviews = useMemo(() => {
    if (!profile || !isPoster || step !== 2 || editorTab !== 'styles') return null;
    const build = (posterLayout: PosterLayout) =>
      createDraftProject({
        profile,
        year,
        firstMonth: 0,
        weekStartsOn: 1,
        locale,
        auto: false,
        photos,
        slotPhotos,
        styleId,
        calendarLayout: { ...styleCalendarLayout(styleId), posterLayout },
      });
    return { months: build('months'), single: build('single') };
  }, [step, editorTab, profile, isPoster, photos, slotPhotos, year, locale, styleId]);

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
        rememberDraftInUrl(doc.id);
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
      hiddenHolidays,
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
    const restored = historyGuard.current;
    historyGuard.current = false;
    if (!previous || restored || sameSnapshot(previous, next)) return;
    const keys = (Object.keys(next) as Array<keyof EditorSnapshot>)
      .filter((key) => previous[key] !== next[key])
      .join(',');
    const now = Date.now();
    const structural = structuralSignature(previous) !== structuralSignature(next);
    const burst =
      !structural &&
      previous.slotState === next.slotState &&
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
    hiddenHolidays,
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
    setHiddenHolidays(snapshot.hiddenHolidays);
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
    if (objectPhotoEdit) return;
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
    const transform = clampNodeTransform(
      {
        ...node,
        transform: {
          ...node.transform,
          x: node.transform.x + move[0] * amount,
          y: node.transform.y + move[1] * amount,
        },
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
    const nextProfileId = DEFAULT_FORMAT[next];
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
    const parent = typeForProfile(next.id);
    if (parent && typeId !== parent) chooseType(parent);
    setProfileId(next.id);
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
    setBanner(null);
  };

  const applyStyle = (nextId: string): boolean => {
    const roles: Array<Page['role']> = nextId === styleId ? [] : ['cover', 'month', 'ribbon'];
    const kept = dropPlacement(objectEdits, roles);
    setStyleId(nextId);
    setObjectEdits(kept);
    return kept !== objectEdits;
  };

  const chooseStyle = (next: StyleDef) => {
    const moved = applyStyle(next.id);
    setCalendarLayout((current) => ({
      ...styleCalendarLayout(next.id),
      badgeHidden: current.badgeHidden,
      posterLayout: current.posterLayout,
    }));
    selectObject(null);
    if (moved) showHint(t('create.styleResetsPlacement'));
    else if (objectEdits && Object.keys(objectEdits).length) showHint(t('create.styleKeepsEdits'));
  };

  const choosePosterLayout = (posterLayout: PosterLayout) => {
    if (posterLayout === (calendarLayout.posterLayout ?? 'months')) return;
    setObjectEdits(dropPlacement(objectEdits, ['poster']));
    setPosterOffsets(undefined);
    setSlotState((current) => ({ ...buildSlotState(slotKeys, photos), ...current }));
    setCalendarLayout((current) => ({ ...current, posterLayout }));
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
      if (target === 'all' && photoSource === 'own' && photos.length) {
        const fresh = onlyNewPhotos(photos, result.added);
        if (fresh.length) {
          setPhotos((current) => [...current, ...fresh]);
          setSlotState((current) => fillRepeatedSlots(current, slotKeys, fresh));
        }
        showHint(
          t(fresh.length ? 'create.photosAdded' : 'create.photosKnown', { count: fresh.length }),
        );
      } else if (target === 'all') {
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

  const clearSlotPhotoEdits = (key: string, reveal = false) => {
    const pageIndex = pageIndexForSlot(key);
    const node = photoNodeForSlot(key);
    if (!doc || pageIndex < 0 || !node) return;
    const page = doc.pages[pageIndex];
    const objectIndex = page ? page.objects.indexOf(node) : -1;
    if (!page || objectIndex < 0) return;
    const pageKey = pageKeyFor(doc, pageIndex);
    const objectKey = objectKeyFor(node, objectIndex, doc.pages[pageIndex]?.objects ?? []);
    setObjectEdits((current) => {
      const pageEdits = current?.[pageKey];
      const edit = pageEdits?.[objectKey];
      if (!pageEdits || !edit) return current;
      const patch = { ...edit.patch } as Record<string, unknown>;
      let changed = reveal && edit.visible === false;
      for (const field of PHOTO_PATCH_FIELDS) {
        if (field in patch) {
          delete patch[field];
          changed = true;
        }
      }
      if (!changed) return current;
      const nextPage = { ...pageEdits };
      const nextEdit: ObjectEdit = { ...edit };
      if (reveal) delete nextEdit.visible;
      if (Object.keys(patch).length) nextEdit.patch = patch as ObjectEdit['patch'];
      else delete nextEdit.patch;
      if (Object.keys(nextEdit).length) nextPage[objectKey] = nextEdit;
      else delete nextPage[objectKey];
      return { ...current, [pageKey]: nextPage };
    });
  };

  const updateSlot = (key: string, patch: Partial<SlotConfig>) => {
    clearSlotPhotoEdits(key, Boolean(patch.photoId));
    setSlotState((current) => ({
      ...current,
      [key]: { ...(current[key] ?? { mode: 'auto' as const }), ...patch },
    }));
  };

  const openObjectPhotoEditor = (index: number) => {
    if (doc) setObjectPhotoEdit({ pageIndex, objectIndex: index });
  };
  const editPhotoAt = (index: number, objectIndex: number, value: PhotoEditValue) => {
    const node = doc?.pages[index]?.objects[objectIndex];
    if (!doc || node?.kind !== 'photo') return;
    const key = slotKeyForObject(index, objectIndex);
    if (key) {
      clearSlotPhotoEdits(key);
      setSlotState((current) => ({ ...current, [key]: slotFromPhotoEdit(node.photoId, value) }));
      return;
    }
    const custom = Object.values(doc.meta.customObjects ?? {})
      .flat()
      .some((item) => item.id === node.id);
    patchObject(index, objectIndex, node, { patch: patchFromPhotoEdit(value) }, custom);
  };

  const applyObjectPhotoEdit = (value: PhotoEditValue) => {
    if (!objectPhotoEdit) return;
    editPhotoAt(objectPhotoEdit.pageIndex, objectPhotoEdit.objectIndex, value);
    setObjectPhotoEdit(null);
  };

  const photoNodeAt = (objectIndex: number): PhotoNode | undefined => {
    const node = doc?.pages[pageIndex]?.objects[objectIndex];
    return node?.kind === 'photo' ? node : undefined;
  };

  const setPhotoMode = (objectIndex: number, mode: PhotoMode) => {
    const node = photoNodeAt(objectIndex);
    if (!node || node.crop === mode) return;
    editPhotoAt(pageIndex, objectIndex, { ...photoEditFromNode(node), mode, crop: undefined });
  };

  const turnPhoto = (objectIndex: number) => {
    const node = photoNodeAt(objectIndex);
    const photo = photos.find((item) => item.id === node?.photoId);
    if (!node || !photo) return;
    const value = photoEditFromNode(node);
    const rotation = value.rotation + 90;
    editPhotoAt(pageIndex, objectIndex, {
      ...value,
      rotation,
      crop: value.crop
        ? turnCrop(
            value.crop,
            { w: photo.width, h: photo.height },
            value.rotation,
            rotation,
            value.mode === 'cover' ? node.transform.w / node.transform.h : undefined,
          )
        : undefined,
    });
  };

  const copyPhotoLookToAll = (objectIndex: number) => {
    const node = photoNodeAt(objectIndex);
    if (!node) return;
    const look = slotFromPhotoEdit('', photoEditFromNode(node));
    for (const key of slotKeys) clearSlotPhotoEdits(key);
    setSlotState((current) =>
      Object.fromEntries(
        slotKeys.map((key) => {
          const slot = current[key] ?? { mode: 'auto' as const };
          return [
            key,
            {
              ...look,
              photoId: slot.photoId,
              rotation: slot.rotation,
              crop: slot.mode === look.mode ? slot.crop : undefined,
            },
          ];
        }),
      ),
    );
    showHint(t('objectEditor.photoToAllDone'));
  };

  const updateCalendarLayout = (patch: Partial<CalendarLayout>) =>
    setCalendarLayout((current) => ({ ...current, ...patch, offsetLimited: true }));

  const addBirthday = () => {
    const page = doc?.pages[pageIndex];
    const month = page?.month ?? 0;
    setBirthdays((current) => [...current, { id: uid('bday'), person: '', month, day: 1 }]);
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
    const month = doc?.pages[pageIndex]?.month ?? 0;
    setHolidays((current) => [...current, { id: uid('holiday'), label: '', month, day: 1 }]);
  };

  const updateHoliday = (id: string, patch: Partial<HolidayDraft>) => {
    setHolidays((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeHoliday = (id: string) => {
    setHolidays((current) => current.filter((item) => item.id !== id));
  };

  const toggleBuiltInHoliday = (id: string, shown: boolean) => {
    setHiddenHolidays((current) =>
      shown ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const addCaption = () => {
    const month = doc?.pages[pageIndex]?.month ?? 0;
    setCaptions((current) => [...current, { id: uid('caption'), text: '', month }]);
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
    setDraftId(uid('project'));
    rememberDraftInUrl(null);
    keepStepInHistory(1, 'push');
    setLoadedDoc(null);
    setTypeId(null);
    setProfileId(null);
    setStyleId(PREVIEW_STYLE);
    setCalendarLayout(startLayout(null, PREVIEW_STYLE));
    setObjectEdits(undefined);
    setCustomObjects(undefined);
    selectObject(null);
    setBirthdays([]);
    setHolidays([]);
    setHiddenHolidays([]);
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

  const onExport = async (kind: 'free' | 'print' | 'raster' | 'spec') => {
    if (!doc) return;
    setBusy(true);
    setBanner(t(kind === 'raster' ? 'create.exportingImages' : 'create.exporting'));
    try {
      if (kind !== 'free' && !flags.testDownloads && !hasEntitlement(EXPORT_SKU)) {
        const checkout = await createCheckout(doc.id);
        if (checkout.status === 'redirect' && checkout.redirectUrl) {
          window.location.assign(checkout.redirectUrl);
          return;
        }
        if (!hasEntitlement(EXPORT_SKU)) {
          setBanner(t('create.offerUnavailable'));
          return;
        }
        setEntitled(true);
      }
      const dpi = 300;
      const exportProfile = getProfile(doc.printProfileId);
      const caption = (doc.meta.title || doc.meta.author || doc.meta.studio || '').trim();
      const baseName = pdfFileName(t(exportProfile.nameKey), caption, doc.calendar.year).replace(
        /\.pdf$/,
        '',
      );
      const printFile = `${baseName}${kind === 'free' ? ` - ${t('create.pdfFreeSuffix')}` : ''}.pdf`;
      if (kind === 'raster') {
        const { exportDocumentPngs } = await import('@/core/export/exportDocument');
        const rendered = await exportDocumentPngs(doc, {
          dpi,
          bleedMm: targetBleedMm(printMargins, exportProfile),
          loadImage: loadPhotoImage,
        });
        const entries = await Promise.all(
          rendered.map(async (item, index) => ({
            name: `${baseName} - ${String(index + 1).padStart(2, '0')}.png`,
            data: new Uint8Array(await item.blob.arrayBuffer()),
          })),
        );
        downloadFile(`${baseName}.zip`, createStoredZip(entries), 'application/zip');
      } else if (kind !== 'spec') {
        const { exportDocumentPdf } = await import('@/core/export/exportDocument');
        const result = await exportDocumentPdf(doc, {
          dpi,
          withCropMarks: false,
          bleedMm: targetBleedMm(printMargins, exportProfile),
          marginless: targetBleedMm(printMargins, exportProfile) === 0,
          bleedOnly: true,
          color: targetColor(printMargins),
          watermark: kind === 'free' ? FREE_WATERMARK : undefined,
          loadImage: loadPhotoImage,
        });
        downloadFile(printFile, result.bytes, 'application/pdf');
      }
      if (kind === 'print' || kind === 'spec') {
        const { exportSpecPdf } = await import('@/core/export/spec/exportSpec');
        const spec = await exportSpecPdf({
          doc,
          profile: exportProfile,
          target: printMargins,
          dpi,
          fileName: printFile,
          locale,
          t,
          loadImage: loadPhotoImage,
        });
        downloadFile(`${baseName} - ${t('spec.fileSuffix')}.pdf`, spec, 'application/pdf');
      }
      setBanner(t(kind === 'raster' ? 'create.exportedImages' : 'create.exported'));
    } catch {
      setBanner(t('create.failed'));
    } finally {
      setBusy(false);
    }
  };

  const paidOpen = entitled || flags.testDownloads;
  const paidAvailable = paidOpen || flags.paymentsEnabled;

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

  const openStep = (target: number) => {
    if (target === step) return;
    setMobilePanel(null);
    setStep(target);
    keepStepInHistory(target, 'push');
  };

  const onHistoryBack = useEffectEvent((state: unknown) => {
    if (objectPhotoEdit || mobilePanel) {
      setObjectPhotoEdit(null);
      setMobilePanel(null);
      keepStepInHistory(step, 'push');
      return;
    }
    const target = historyStep(state);
    if (!target || target === step) return;
    selectObject(null);
    if (target < 3) setLoadedDoc(null);
    if (doc && step > 1) saveDraft();
    setStep(canVisit(target) ? target : 1);
  });

  useEffect(() => {
    const onPop = (event: PopStateEvent) => onHistoryBack(event.state);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const goTo = (target: number) => {
    if (!canVisit(target)) return;
    if (target < 3) setLoadedDoc(null);
    if (target === 3) {
      saveDraft();
      selectObject(null);
    }
    openStep(target);
  };

  const nextFromPhotos = () => {
    saveDraft();
    selectObject(null);
    openStep(3);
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
        aria-label={t('create.undo')}
        className={cn('pcs-btn text-sm', !canUndo && 'cursor-not-allowed opacity-45')}
      >
        <Undo2 size={15} />
        <span className="hidden sm:inline">{t('create.undo')}</span>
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
        <span className="hidden sm:inline">{t('create.redo')}</span>
      </button>
    </div>
  );

  const toolbarHistory = (
    <div className="flex items-center gap-0.5" role="group" aria-label={t('create.history')}>
      <button
        type="button"
        onClick={stepBack}
        disabled={!canUndo}
        title={`${t('create.undo')} (Ctrl+Z)`}
        aria-label={t('create.undo')}
        className="pcs-btn pcs-btn--ghost pcs-btn--icon"
      >
        <Undo2 size={16} />
      </button>
      <button
        type="button"
        onClick={stepForward}
        disabled={!canRedo}
        title={`${t('create.redo')} (Ctrl+Shift+Z)`}
        aria-label={t('create.redo')}
        className="pcs-btn pcs-btn--ghost pcs-btn--icon"
      >
        <Redo2 size={16} />
      </button>
    </div>
  );

  const posterPhotoIndex = (() => {
    if (!isPoster || objectSelection === null || !currentPage) return -1;
    const node = currentPage.objects[objectSelection];
    if (node?.kind !== 'photo') return -1;
    return currentPage.objects.slice(0, objectSelection).filter((item) => item.kind === 'photo')
      .length;
  })();
  const currentSlotKey = !doc
    ? null
    : singlePhotoPoster
      ? 'month-0'
      : isPoster
        ? posterPhotoIndex >= 0 && posterPhotoIndex < 12
          ? `month-${posterPhotoIndex}`
          : null
        : (slotKeys.find((key) => pageIndexForSlot(key) === pageIndex) ?? null);
  const currentSlotPhotoId = currentSlotKey ? slotState[currentSlotKey]?.photoId : undefined;
  const currentPageLabel =
    isPoster && !singlePhotoPoster && posterPhotoIndex >= 0
      ? monthNameCapitalized(posterPhotoIndex, locale)
      : currentPage
        ? pageLabel(currentPage, locale, t)
        : '';
  const photoUses = Object.values(slotState).reduce<Record<string, number>>((acc, slot) => {
    if (slot?.photoId) acc[slot.photoId] = (acc[slot.photoId] ?? 0) + 1;
    return acc;
  }, {});

  const goToPage = (index: number) => {
    if (!doc) return;
    setPageIndex(Math.max(0, Math.min(doc.pages.length - 1, index)));
    selectObject(null);
  };

  const slotKeyForPage = (index: number): string | null =>
    singlePhotoPoster
      ? 'month-0'
      : isPoster
        ? null
        : (slotKeys.find((key) => pageIndexForSlot(key) === index) ?? null);

  const slotKeyForObject = (index: number, objectIndex: number): string | null => {
    const page = doc?.pages[index];
    const node = page?.objects[objectIndex];
    if (!page || node?.kind !== 'photo') return null;
    if (isPoster) {
      const ordinal = page.objects
        .slice(0, objectIndex)
        .filter((item) => item.kind === 'photo').length;
      return ordinal < (singlePhotoPoster ? 1 : 12) ? `month-${ordinal}` : null;
    }
    const key = slotKeyForPage(index);
    return key && photoNodeForSlot(key) === node ? key : null;
  };

  const dropPhotoOnCanvas = (objectIndex: number | null, photoId: string) => {
    if (!doc) return;
    const page = doc.pages[pageIndex];
    const node = objectIndex !== null ? page?.objects[objectIndex] : undefined;
    const key =
      objectIndex !== null ? slotKeyForObject(pageIndex, objectIndex) : slotKeyForPage(pageIndex);
    if (key) {
      updateSlot(key, { photoId, crop: undefined, rotation: undefined });
      return;
    }
    if (node?.kind === 'photo' && objectIndex !== null) {
      const custom = Object.values(doc.meta.customObjects ?? {})
        .flat()
        .some((item) => item.id === node.id);
      const patch = { photoId, cropRect: undefined, contentRotation: undefined };
      patchObject(pageIndex, objectIndex, node, { patch }, custom);
    }
  };

  const swapPagePhotos = (from: number, to: number) => {
    const a = slotKeyForPage(from);
    const b = slotKeyForPage(to);
    if (!a || !b || a === b) return;
    clearSlotPhotoEdits(a);
    clearSlotPhotoEdits(b);
    setSlotState((current) => ({
      ...current,
      [a]: {
        ...(current[a] ?? { mode: 'auto' as const }),
        photoId: current[b]?.photoId,
        crop: undefined,
      },
      [b]: {
        ...(current[b] ?? { mode: 'auto' as const }),
        photoId: current[a]?.photoId,
        crop: undefined,
      },
    }));
    showHint(t('create.photosSwapped'));
  };

  const dropOnPageThumb = (index: number, data: DataTransfer) => {
    const photoId = data.getData(PHOTO_DRAG_TYPE);
    if (photoId) {
      const key = slotKeyForPage(index);
      if (key) updateSlot(key, { photoId, crop: undefined, rotation: undefined });
      return;
    }
    const from = Number(data.getData(PAGE_DRAG_TYPE));
    if (data.getData(PAGE_DRAG_TYPE) !== '' && Number.isFinite(from)) swapPagePhotos(from, index);
  };

  const placeholderArtist = artistPlaceholder(locale);
  const standComponent = profile?.components.find((item) => item.foldBottomMm);
  const unsignedPage =
    doc?.pages.findIndex((page) =>
      page.objects.some(
        (node) =>
          isArtistCaption(node) &&
          node.visible !== false &&
          node.text === placeholderArtist.prefix + placeholderArtist.name,
      ),
    ) ?? -1;
  const lowResPhotoIds = new Set<string>();
  if (doc && photoSource !== 'demo') {
    for (const page of doc.pages) {
      for (const node of page.objects) {
        if (node.kind !== 'photo' || node.visible === false) continue;
        const photo = doc.photos.find((item) => item.id === node.photoId);
        if (photo && isLowResolution(photoPrintDpi(node, photo))) lowResPhotoIds.add(photo.id);
      }
    }
  }

  const placePhotoOnCurrentPage = (photoId: string) => {
    if (!currentSlotKey) return;
    updateSlot(currentSlotKey, { photoId, crop: undefined, rotation: undefined });
  };

  const openPhotoTray = () => {
    setEditorTab('photos');
    setMobilePanel('photos');
    showHint(t('create.replaceFromTray'));
  };

  const currentPhotoIndex =
    currentPage && currentSlotKey
      ? currentPage.objects.findIndex((node) => node === photoNodeForSlot(currentSlotKey))
      : -1;
  const currentPhotoNode = photoNodeAt(currentPhotoIndex);

  const distributePhotos = () => {
    if (!photos.length || !slotKeys.length) return;
    for (const key of slotKeys) clearSlotPhotoEdits(key, true);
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
  const selectedEditKey =
    doc && selectedNode && objectSelection !== null && !selectedIsCustom
      ? templateKeyFor(pageIndex, objectSelection, selectedNode)
      : null;
  const selectedPageKey = doc ? pageKeyFor(doc, pageIndex) : null;
  const selectedHasPageEdits = Boolean(
    selectedEditKey && selectedPageKey && objectEdits?.[selectedPageKey]?.[selectedEditKey],
  );
  const resetSelectionEdits = () => {
    if (!doc || !selectedNode || objectSelection === null) return;
    if (!selectedEditKey || !selectedPageKey) return;
    setObjectEdits((current) => {
      const pageEdits = current?.[selectedPageKey];
      if (!pageEdits?.[selectedEditKey]) return current;
      const nextPage = { ...pageEdits };
      delete nextPage[selectedEditKey];
      const reset = resetEditsAcrossMonths(
        { ...current, [selectedPageKey]: nextPage },
        templatePages,
        pageIndex,
        selectedNode,
        objectSelection,
      );
      const pageObjects = doc.pages[pageIndex]?.objects ?? [];
      const titleIndex = badgeTitleIndex(pageObjects, selectedNode);
      const title = pageObjects[titleIndex];
      if (!title) return reset;
      const titleKey = objectKeyFor(title, titleIndex, pageObjects);
      const withTitle = { ...(reset?.[selectedPageKey] ?? {}) };
      const titleRest = withTitle[titleKey] ? withoutPlacement(withTitle[titleKey]) : null;
      if (titleRest) withTitle[titleKey] = titleRest;
      else delete withTitle[titleKey];
      return resetEditsAcrossMonths(
        { ...reset, [selectedPageKey]: withTitle },
        templatePages,
        pageIndex,
        title,
        titleIndex,
        true,
      );
    });
    showHint(t('create.pageEditsReset'));
  };
  const openYearSetting = () => {
    selectObject(null);
    setMobilePanel((current) => (current ? 'properties' : current));
    requestAnimationFrame(() => {
      const section = document.querySelector<HTMLDetailsElement>('[data-section="calendar"]');
      if (section) section.open = true;
      document.querySelector<HTMLSelectElement>('[data-year-field] select')?.focus();
    });
  };

  const insertElement = (type: ObjectInsertType) => {
    if (!doc) return;
    const nextIndex = doc.pages[pageIndex]?.objects.length ?? 0;
    insertObject(pageIndex, type);
    selectObject(nextIndex);
    setMobilePanel((current) => (current ? null : current));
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
      </div>
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionGrid')}</p>
        <CheckField
          label={t('create.calendarGrid')}
          checked={calendarLayout.showGridLines ?? false}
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
        <CheckField
          label={t('create.photoGrayscale')}
          checked={calendarLayout.photoGrayscale ?? false}
          onChange={(checked) => updateCalendarLayout({ photoGrayscale: checked })}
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

  /** Look of the month plate for every page; earlier single-page changes of it give way. */
  const updateBadge = (patch: Partial<CalendarLayout>, fields: string[]) => {
    setObjectEdits((current) => dropPatchFields(current, 'month-badge-', fields));
    updateCalendarLayout(patch);
  };

  const badgeDesignFields = (
    <>
      <CheckField
        label={t('create.badgeHidden')}
        checked={calendarLayout.badgeHidden ?? false}
        onChange={setBadgeHidden}
      />
      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="pcs-label">{t('create.sectionBadgeLook')}</p>
        {style ? (
          <BadgeStylePicker
            style={style}
            layout={calendarLayout}
            onChange={(badgeStyle) =>
              updateBadge({ badgeStyle }, ['shape', 'stroke', 'strokeWidthMm', 'radiusMm'])
            }
          />
        ) : null}
        <ColorField
          label={t('create.calendarBadgeColor')}
          value={calendarLayout.badgeColor ?? style?.palette.accent ?? '#d97742'}
          onChange={(value) => updateBadge({ badgeColor: value }, ['fill', 'stroke'])}
        />
        <ColorField
          label={t('create.calendarBadgeTextColor')}
          value={style ? badgeTextColor(style, calendarLayout) : '#ffffff'}
          onChange={(value) => updateBadge({ badgeTextColor: value }, ['color'])}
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
          onChange={(value) => updateBadge({ badgeFontScale: value / 100 }, ['fontSizePt'])}
        />
        <SelectField
          label={t('create.calendarBadgeFont')}
          value={
            calendarLayout.badgeFontFamily ?? calendarLayout.fontFamily ?? CALENDAR_FONTS[0].value
          }
          onChange={(value) => updateBadge({ badgeFontFamily: value }, ['fontFamily'])}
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
            onChange={(checked) => updateBadge({ badgeBold: checked }, ['bold'])}
          />
          <CheckField
            label={t('create.calendarBadgeItalic')}
            checked={calendarLayout.badgeItalic ?? false}
            onChange={(checked) => updateBadge({ badgeItalic: checked }, ['italic'])}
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
      <EventGroup
        id="birthdays"
        title={t('create.birthdaysTitle')}
        addLabel={t('create.addBirthday')}
        onAdd={addBirthday}
      >
        {birthdays.length ? (
          <ul className="space-y-3 pb-3">
            {birthdays.map((item) => (
              <li key={item.id} className="space-y-1">
                <input
                  className="pcs-input"
                  value={item.person}
                  maxLength={40}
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
                  <DraftNumberInput
                    label={t('create.day')}
                    min={1}
                    max={daysInMonth(year, item.month)}
                    className="pcs-input w-16"
                    value={item.day}
                    onChange={(day) => updateBirthday(item.id, { day })}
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
      </EventGroup>
      <EventGroup
        id="holidays"
        title={t('create.holidaysTitle')}
        addLabel={t('create.addHoliday')}
        onAdd={addHoliday}
      >
        {holidays.length ? (
          <ul className="space-y-3 pb-3">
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
                  <DraftNumberInput
                    label={t('create.day')}
                    min={1}
                    max={daysInMonth(year, item.month)}
                    className="pcs-input w-16"
                    value={item.day}
                    onChange={(day) => updateHoliday(item.id, { day })}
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
        {builtInHolidays.length ? (
          <details className="group/built-in" data-testid="built-in-holidays">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm [&::-webkit-details-marker]:hidden">
              {t('create.builtInHolidays')}
              <ChevronDown
                size={18}
                aria-hidden="true"
                className="mr-2.5 text-[var(--muted)] transition-transform group-open/built-in:rotate-180"
              />
            </summary>
            <ul className="pb-3">
              {builtInHolidays.map((item) => (
                <li key={item.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] py-1 text-sm hover:bg-[var(--surface-2)] pointer-coarse:min-h-11">
                    <input
                      type="checkbox"
                      className="shrink-0 accent-[var(--primary)]"
                      checked={!hiddenHolidays.includes(item.id)}
                      onChange={(event) => toggleBuiltInHoliday(item.id, event.target.checked)}
                    />
                    <span className="min-w-0 flex-1">{item.name}</span>
                    <span className="shrink-0 text-[var(--muted)]">
                      {formatDate(item.day, item.month, undefined, locale)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </EventGroup>
      <EventGroup
        id="captions"
        title={t('create.captionsTitle')}
        addLabel={t('create.addCaption')}
        onAdd={addCaption}
      >
        {captions.length ? (
          <ul className="space-y-3 pb-3">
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
      </EventGroup>
    </>
  );

  const pageTrim =
    profile && currentPage ? componentTrimMm(profile, currentPage.components.kind) : null;

  const closePanelButton = (
    <button
      type="button"
      className="pcs-btn pcs-btn--ghost pcs-btn--icon shrink-0 rounded-full! lg:hidden!"
      aria-label={t('create.closePanel')}
      title={t('create.closePanel')}
      data-testid="close-panel"
      onClick={() => setMobilePanel(null)}
    >
      <X size={18} />
    </button>
  );

  const inEditor = step === 2;
  const pageIsWide = Boolean(pageTrim && pageTrim.w > pageTrim.h);
  const stepList = (
    <ol className="flex flex-wrap gap-1 sm:gap-2">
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
                'pcs-btn rounded-full! px-2.5! text-[0.8125rem] sm:px-3.5! sm:text-sm',
                inEditor &&
                  'min-w-11 whitespace-nowrap text-[var(--inverse-text)]! hover:bg-white/10! max-[23rem]:min-w-9 max-[23rem]:px-2!',
                active &&
                  (inEditor
                    ? 'border-[var(--outline)]! bg-white/10!'
                    : 'border-transparent! bg-[var(--primary)]! text-[var(--primary-contrast)]!'),
                !active && 'pcs-btn--ghost',
                !reachable && 'cursor-not-allowed opacity-45',
              )}
            >
              <span
                className={cn(
                  'inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                  inEditor && active && 'max-[23rem]:hidden',
                  inEditor
                    ? 'bg-white/15'
                    : active
                      ? 'bg-[var(--primary-contrast)]/20'
                      : 'bg-[var(--surface-2)]',
                )}
              >
                {done ? <Check size={12} /> : item.n}
              </span>
              <span className={cn(inEditor && !active && 'max-sm:sr-only')}>{t(item.key)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );

  return (
    <>
      {inEditor ? (
        <div className="bg-[var(--inverse-surface)] text-[var(--inverse-text)]">
          <div className="pcs-wrap pcs-wrap--wide flex h-15 items-center justify-between gap-2 lg:grid lg:h-20 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div data-testid="project-summary" className="min-w-0 max-sm:sr-only sm:max-lg:flex-1">
              <h1 className="pcs-display truncate text-lg leading-tight xl:text-[1.375rem]">
                {profile
                  ? `${typeId ? `${t(`typeName.${typeId}`)}, ` : ''}${formatLabel(profile.pageTrimMm)} ${t('common.mm')}`
                  : t('create.title')}
              </h1>
              <p className="mt-0.5 text-[0.8125rem] opacity-80 max-lg:hidden lg:truncate">
                {t(totalPages === 1 ? 'create.downloadSummaryOne' : 'create.downloadSummary', {
                  pages: totalPages,
                  style: style ? t(style.nameKey) : '',
                  year,
                })}
                <span className="hidden xl:inline"> · {t('create.autosavedShort')}</span>
              </p>
            </div>
            <nav aria-label={t('create.stepsNav')} className="[&>ol]:flex-nowrap">
              {stepList}
            </nav>
            <button
              type="button"
              className="pcs-btn pcs-btn--pill pcs-btn--on-primary shrink-0 px-3.5! sm:px-4.5! text-[0.9375rem]! lg:justify-self-end lg:px-6!"
              onClick={nextFromPhotos}
              disabled={busy}
              aria-label={t('create.toDownload')}
              data-testid="to-download"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}
              <span className="sm:hidden">{t('create.next')}</span>
              <span className="max-sm:hidden">{t('create.toDownload')}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <h1 className="sr-only">{t('create.title')}</h1>
      )}
      <div
        ref={contentRef}
        className={cn('pcs-wrap pcs-wrap--wide', inEditor ? 'max-lg:pt-3 lg:py-4' : 'py-8')}
      >
        {inEditor ? null : (
          <nav
            aria-label={t('create.stepsNav')}
            className={cn('flex flex-wrap items-center justify-between gap-3', 'mb-7')}
          >
            {stepList}
            {step === 3 ? <div className="ml-auto">{historyButtons}</div> : null}
          </nav>
        )}

        {step === 1 ? (
          <FormatStep
            categories={TYPES.map((type) => type.family)}
            profilesByCategory={PROFILES_BY_TYPE}
            category={typeId}
            profile={profile}
            onCategory={chooseType}
            onProfile={chooseProfile}
            onNext={() => goTo(2)}
          />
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

            <div className="pcs-editor grid gap-3 lg:grid-cols-[236px_minmax(0,1fr)_256px] lg:gap-4 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
              <aside
                data-testid="editor-sidebar"
                className={cn(
                  'pcs-panel min-h-0 lg:h-full lg:overflow-y-auto lg:overscroll-contain',
                  mobilePanel && mobilePanel !== 'properties' ? 'pcs-phone-panel' : 'max-lg:hidden',
                )}
                aria-label={t('create.settings')}
              >
                <div className="sticky top-0 z-10 bg-[var(--surface)] p-3 pb-2 max-lg:py-1.5 xl:p-4 xl:pb-2">
                  <div className="flex items-center justify-between gap-2 lg:hidden">
                    <h2 className="pcs-display text-[1.375rem] leading-tight">
                      {t(EDITOR_TABS.find((tab) => tab.id === editorTab)!.key)}
                    </h2>
                    {closePanelButton}
                  </div>
                  <div
                    role="tablist"
                    aria-label={t('create.settings')}
                    className="grid grid-cols-3 max-lg:hidden rounded-full bg-[var(--surface-2)] p-[3px]"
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
                          'h-10 min-w-0 rounded-full text-sm font-semibold transition lg:max-xl:text-xs',
                          editorTab === tab.id
                            ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow)]'
                            : 'text-[var(--muted)] hover:text-[var(--text)]',
                        )}
                      >
                        {t(tab.key)}
                      </button>
                    ))}
                  </div>
                </div>

                {editorTab === 'photos' ? (
                  <div className="space-y-3 px-3 pb-4 pt-1 xl:px-4" role="tabpanel">
                    <button
                      type="button"
                      className="pcs-btn pcs-btn--primary min-h-11 w-full rounded-full! px-2! lg:max-xl:text-[0.8125rem]!"
                      onClick={() => openUpload('all')}
                      data-testid="upload-all"
                      disabled={busy}
                    >
                      {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                      {t(
                        photoSource === 'own' && photos.length
                          ? 'create.uploadMore'
                          : 'create.uploadAll',
                      )}
                    </button>
                    <p className="text-[0.8125rem] leading-snug text-[var(--muted)]">
                      <b className="text-[var(--text)]">
                        {t('create.photoCount', { count: photos.length })}
                      </b>
                      {' · '}
                      {!photos.length && photoSource === 'demo' && !demoLoaded
                        ? t('create.loadingDemo')
                        : singlePhotoPoster
                          ? t('create.trayHintSingle')
                          : isPoster && !currentSlotKey
                            ? t('create.trayHintPoster')
                            : currentPage?.role === 'backing' ||
                                (currentPage?.role === 'final' &&
                                  currentPage.objects.some((node) => node.kind === 'photo'))
                              ? t('create.trayHintStand')
                              : t('create.trayHint', { page: currentPageLabel })}
                    </p>
                    {currentPhotoNode && currentPhotoNode.visible !== false && photos.length ? (
                      <div
                        className="space-y-2 rounded-[var(--radius-lg)] border border-[var(--border)] p-2.5"
                        data-testid="page-photo-tools"
                      >
                        <button
                          type="button"
                          className="pcs-btn min-h-11 w-full rounded-full! text-[0.8125rem]"
                          onClick={() => openObjectPhotoEditor(currentPhotoIndex)}
                        >
                          <Crop size={14} />
                          {t('create.cropPagePhoto', { page: currentPageLabel })}
                        </button>
                        <PhotoModeControl
                          value={currentPhotoNode.crop}
                          onChange={(mode) => setPhotoMode(currentPhotoIndex, mode)}
                        />
                      </div>
                    ) : null}
                    {photos.length ? (
                      <div className="grid grid-cols-3 gap-2" data-testid="photo-tray">
                        {photos.map((photo) => (
                          <TrayPhoto
                            key={photo.id}
                            photo={photo}
                            active={currentSlotPhotoId === photo.id}
                            uses={photoUses[photo.id] ?? 0}
                            lowRes={lowResPhotoIds.has(photo.id)}
                            lowResLabel={t('create.trayLowRes')}
                            label={t('create.trayPlace', { page: currentPageLabel })}
                            disabled={!currentSlotKey}
                            onPick={() => placePhotoOnCurrentPage(photo.id)}
                            removeLabel={t('create.trayRemove')}
                            onRemove={
                              photoSource === 'own' &&
                              doc &&
                              !doc.pages.some((page) =>
                                page.objects.some(
                                  (node) => node.kind === 'photo' && node.photoId === photo.id,
                                ),
                              )
                                ? () =>
                                    setPhotos((current) =>
                                      current.filter((item) => item.id !== photo.id),
                                    )
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    ) : null}
                    {photos.length ? (
                      <p className="hidden text-xs leading-snug text-[var(--muted)] lg:block">
                        {t('create.dragHint')}
                      </p>
                    ) : null}
                    {singlePhotoPoster ? null : (
                      <>
                        <button
                          type="button"
                          className="pcs-btn min-h-11 w-full rounded-full! text-[0.8125rem]"
                          onClick={distributePhotos}
                          disabled={!photos.length || busy}
                        >
                          <Shuffle size={14} /> {t('create.distributePhotos')}
                        </button>
                        <p className="text-xs text-[var(--muted)]">{slotHint}</p>
                      </>
                    )}
                  </div>
                ) : null}

                {editorTab === 'elements' ? (
                  <div className="px-3 pb-4 pt-1 xl:px-4" role="tabpanel">
                    <AddObjectGrid
                      hint={t('create.elementsHint', { page: currentPageLabel })}
                      onInsert={insertElement}
                    />
                  </div>
                ) : null}
                {editorTab === 'styles' ? (
                  <div className="space-y-3 px-3 pb-4 pt-1 xl:px-4" role="tabpanel">
                    {posterPreviews ? (
                      <PosterLayoutPicker
                        value={calendarLayout.posterLayout ?? 'months'}
                        previews={posterPreviews}
                        onChange={choosePosterLayout}
                      />
                    ) : (
                      <p className="text-xs leading-snug text-[var(--muted)]">
                        {t('create.designScopeHint')}
                      </p>
                    )}
                    <StylePicker
                      styles={CALENDAR_STYLES}
                      styleId={styleId}
                      previews={stylePreviews}
                      sheet="month"
                      widthPx={140}
                      className="grid-cols-[repeat(auto-fill,minmax(max(7.5rem,22%),1fr))]"
                      onStyle={chooseStyle}
                    />
                    <button
                      type="button"
                      className="pcs-btn min-h-11 w-full rounded-full! text-[0.8125rem]"
                      onClick={applyGeneratedDesign}
                      title={t('create.aiDesignHint')}
                    >
                      <Shuffle size={14} /> {t('create.aiDesign')}
                    </button>
                  </div>
                ) : null}
              </aside>

              <div className="order-first flex min-h-0 min-w-0 flex-col gap-3 lg:order-none">
                {doc && currentPage ? (
                  <>
                    <div
                      className={cn(
                        'pcs-canvas lg:min-h-0 lg:flex-1',
                        doc.pages.length > 1 ? null : 'pcs-canvas--tall',
                      )}
                    >
                      <ObjectEditor
                        doc={doc}
                        bare={mobilePanel !== null}
                        pageIndex={pageIndex}
                        locale={locale}
                        zoom={previewZoom}
                        selectedIndex={objectSelection}
                        editingTextIndex={editingTextIndex}
                        textSelection={textSelection}
                        onSelect={selectObject}
                        onEditText={editTextObject}
                        onTextSelection={setTextSelection}
                        onPatch={patchObject}
                        toolbarStart={toolbarHistory}
                        onZoomChange={setPreviewZoom}
                        onBoundary={(edge) =>
                          showHint(
                            t(
                              edge === 'cell'
                                ? 'objectEditor.boundaryCell'
                                : 'objectEditor.boundary',
                            ),
                          )
                        }
                        onEditYear={openYearSetting}
                        onDropPhoto={dropPhotoOnCanvas}
                        onEditPhoto={openObjectPhotoEditor}
                        onPhotoMode={setPhotoMode}
                        onTurnPhoto={turnPhoto}
                        onReplacePhoto={openPhotoTray}
                        warnLowResolution={photoSource !== 'demo'}
                        className={cn('h-full', mobilePanel && 'pcs-canvas-live')}
                      />
                    </div>
                    {doc.pages.length > 1 ? (
                      <nav
                        aria-label={t('create.pagesNav')}
                        data-testid="page-strip"
                        className="pcs-panel flex shrink-0 items-stretch overflow-hidden max-sm:px-1.5 sm:px-1"
                      >
                        <button
                          type="button"
                          className="pcs-btn pcs-btn--ghost pcs-btn--icon shrink-0 self-center rounded-full! max-sm:hidden!"
                          aria-label={t('create.prevPage')}
                          title={t('create.prevPage')}
                          disabled={pageIndex <= 0}
                          onClick={() => goToPage(pageIndex - 1)}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <div
                          ref={stripRef}
                          className="pcs-strip flex min-w-0 flex-1 items-end gap-1 overflow-x-auto px-1 py-2"
                        >
                          {doc.pages.map((item, index) => (
                            <button
                              key={`${item.role}-${index}`}
                              type="button"
                              onClick={() => goToPage(index)}
                              draggable={Boolean(slotKeyForPage(index))}
                              onDragStart={(event) => {
                                event.dataTransfer.setData(PAGE_DRAG_TYPE, String(index));
                                event.dataTransfer.effectAllowed = 'move';
                              }}
                              onDragOver={(event) => {
                                const types = event.dataTransfer.types;
                                if (!slotKeyForPage(index)) return;
                                if (
                                  !types.includes(PHOTO_DRAG_TYPE) &&
                                  !types.includes(PAGE_DRAG_TYPE)
                                )
                                  return;
                                event.preventDefault();
                                event.currentTarget.dataset.dropping = 'true';
                              }}
                              onDragLeave={(event) => {
                                delete event.currentTarget.dataset.dropping;
                              }}
                              onDrop={(event) => {
                                event.preventDefault();
                                delete event.currentTarget.dataset.dropping;
                                dropOnPageThumb(index, event.dataTransfer);
                              }}
                              aria-current={index === pageIndex ? 'page' : undefined}
                              className={cn(
                                'flex shrink-0 flex-col items-center gap-1.5 rounded-[var(--radius)] p-1 text-xs font-semibold transition data-[dropping=true]:bg-[var(--primary)]/15 data-[dropping=true]:ring-2 data-[dropping=true]:ring-[var(--primary)]',
                                index === pageIndex
                                  ? 'font-bold text-[var(--primary)]'
                                  : 'text-[var(--muted)] hover:bg-[var(--surface-2)]',
                              )}
                            >
                              <span
                                className={cn(
                                  'block overflow-hidden rounded-[3px]',
                                  pageIsWide ? 'w-20' : 'w-[3.625rem]',
                                  index === pageIndex
                                    ? 'ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--surface)]'
                                    : 'ring-1 ring-[var(--border)]',
                                )}
                              >
                                {item.role === 'backing' ? (
                                  <StandThumb doc={doc} pageIndex={index} widthPx={64} />
                                ) : (
                                  <PageThumb doc={doc} pageIndex={index} widthPx={64} />
                                )}
                              </span>
                              {pageLabel(item, locale, t)}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="pcs-btn pcs-btn--ghost pcs-btn--icon shrink-0 self-center rounded-full! max-sm:hidden!"
                          aria-label={t('create.nextPage')}
                          title={t('create.nextPage')}
                          disabled={pageIndex >= totalPages - 1}
                          onClick={() => goToPage(pageIndex + 1)}
                        >
                          <ChevronRight size={18} />
                        </button>
                      </nav>
                    ) : null}
                  </>
                ) : null}
              </div>

              {doc ? (
                <div
                  data-testid="editor-inspector"
                  className={cn(
                    'pcs-panel min-h-0 lg:h-full lg:overflow-y-auto lg:overscroll-contain',
                    mobilePanel === 'properties' ? 'pcs-phone-panel' : 'max-lg:hidden',
                  )}
                >
                  <ObjectInspector
                    doc={doc}
                    pageIndex={pageIndex}
                    selectedIndex={objectSelection}
                    selection={textSelection}
                    onSelectionChange={setTextSelection}
                    onEditText={editTextObject}
                    onEditPhoto={openObjectPhotoEditor}
                    onPhotoMode={setPhotoMode}
                    onPlacePhoto={dropPhotoOnCanvas}
                    onPhotoLookToAll={copyPhotoLookToAll}
                    onSelect={selectObject}
                    onDuplicate={duplicateObjectAt}
                    onAllMonths={setOnAllMonths}
                    onLayer={moveObjectLayer}
                    onPatch={patchObject}
                    onDelete={deleteObject}
                    emptyTitle={currentPageLabel}
                    emptySubtitle={t(
                      currentPage?.role === 'backing'
                        ? 'create.standBackHint'
                        : 'create.wholeCalendar',
                    )}
                    onClose={() => selectObject(null)}
                    closePanel={closePanelButton}
                    onReplacePhoto={openPhotoTray}
                    onResetEdits={selectedHasPageEdits ? resetSelectionEdits : undefined}
                    calendarDesign={calendarDesignFields}
                    badgeDesign={badgeDesignFields}
                    emptyContent={
                      <>
                        <PanelSection title={t('create.panelCalendar')} sectionId="calendar">
                          <div
                            data-year-field
                            className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-end gap-2.5"
                          >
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
                        </PanelSection>
                        <PanelSection title={t('create.tabEvents')} testId="events-panel">
                          <div className="-mt-1 divide-y divide-[var(--hairline)]">
                            {eventsFields}
                            <details className="group/notes">
                              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-[0.9375rem] font-medium [&::-webkit-details-marker]:hidden">
                                {t('create.sectionNotesText')}
                                <ChevronDown
                                  size={18}
                                  aria-hidden="true"
                                  className="mr-2.5 text-[var(--muted)] transition-transform group-open/notes:rotate-180"
                                />
                              </summary>
                              <div className="space-y-2 pb-3">{notesTextFields}</div>
                            </details>
                          </div>
                          {birthdays.length || captions.length ? (
                            <p className="text-[0.8125rem] leading-snug text-[var(--muted)]">
                              {t('create.notesHint')}
                            </p>
                          ) : null}
                        </PanelSection>
                        <PanelSection
                          title={t('create.panelMonthsLook')}
                          testId="months-look"
                          defaultOpen={false}
                        >
                          <p className="text-xs leading-snug text-[var(--muted)]">
                            {t('objectEditor.calendarLookHint')}
                          </p>
                          <div className="space-y-4">{calendarDesignFields}</div>
                        </PanelSection>
                        {doc.pages.some((page) =>
                          page.objects.some((object) => object.name === 'month-badge-fill'),
                        ) ? (
                          <PanelSection
                            title={t('create.panelBadge')}
                            testId="badge-look"
                            defaultOpen={false}
                          >
                            <div className="space-y-4">{badgeDesignFields}</div>
                          </PanelSection>
                        ) : null}
                      </>
                    }
                    onEditYear={openYearSetting}
                  />
                </div>
              ) : null}
            </div>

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
                  value={photoEditFromNode(node)}
                  startCrop={shownCropRect(node)}
                  onApply={applyObjectPhotoEdit}
                  onCancel={() => setObjectPhotoEdit(null)}
                />
              );
            })()}

            <div
              data-testid="mobile-tabbar"
              className={cn(
                'pcs-tabbar z-40 grid grid-cols-4 gap-1 border-t border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 lg:hidden',
                mobilePanel ? 'fixed inset-x-0 bottom-0' : 'sticky bottom-0 -mx-4 mt-3',
              )}
              role="group"
              aria-label={t('create.settings')}
            >
              {MOBILE_PANELS.map((panel) => (
                <button
                  key={panel.id}
                  type="button"
                  aria-pressed={mobilePanel === panel.id}
                  onClick={() => toggleMobilePanel(panel.id)}
                  className={cn(
                    'flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-[var(--radius-lg)] text-xs font-semibold transition',
                    mobilePanel === panel.id
                      ? 'bg-[var(--primary-soft)] text-[var(--on-primary-soft)]'
                      : 'text-[var(--muted)]',
                  )}
                >
                  <panel.icon size={20} aria-hidden="true" />
                  {t(panel.key)}
                </button>
              ))}
            </div>
            {mobilePanel ? (
              <div aria-hidden="true" className="mt-3 h-[4.125rem] lg:hidden" />
            ) : null}
          </section>
        ) : null}

        {step === 3 && doc ? (
          <section aria-labelledby="create-download" data-testid="download">
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0">
                <h2 id="create-download" className="pcs-display pcs-h3">
                  {t('create.downloadTitle')}
                </h2>
                <p className="mt-2 text-[var(--muted)]">{t('create.downloadSubtitle')}</p>
                <div data-testid="download-preview">
                  {currentPage ? (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">
                        {currentPageLabel}
                        <span className="ml-2 font-normal text-[var(--muted)]">
                          {t('create.pageOf', { page: pageIndex + 1, total: totalPages })}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="pcs-btn pcs-btn--pill text-sm"
                        onClick={() => {
                          selectObject(null);
                          openStep(2);
                        }}
                      >
                        <Pencil size={14} /> {t('create.editThisPage')}
                      </button>
                    </div>
                  ) : null}
                  {currentPage?.role === 'backing' && standComponent ? (
                    <div className="mt-3" data-testid="stand-strip">
                      <StandPanels component={standComponent} className="gap-2" />
                    </div>
                  ) : null}
                  <ul
                    className={cn(
                      'mt-4 grid gap-3 sm:gap-4',
                      totalPages === 1
                        ? 'max-w-md grid-cols-1 max-lg:max-w-56'
                        : 'pcs-page-row grid-cols-[repeat(auto-fill,minmax(140px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))]',
                    )}
                  >
                    {doc.pages.map((item, index) => (
                      <li key={`${item.role}-${index}`}>
                        <button
                          type="button"
                          className="group flex w-full flex-col gap-1.5 text-left text-[0.8125rem] font-medium"
                          aria-current={index === pageIndex ? 'page' : undefined}
                          onClick={() => setPageIndex(index)}
                        >
                          <span
                            className={cn(
                              'block overflow-hidden rounded-sm shadow-sm ring-1 ring-[var(--hairline)] transition group-hover:ring-2 group-hover:ring-[color-mix(in_srgb,var(--text)_40%,transparent)]',
                              index === pageIndex && 'ring-2 ring-[var(--primary)]',
                            )}
                          >
                            {item.role === 'backing' ? (
                              <StandThumb
                                doc={doc}
                                pageIndex={index}
                                widthPx={totalPages === 1 ? 900 : 420}
                              />
                            ) : (
                              <PageThumb
                                eager
                                doc={doc}
                                pageIndex={index}
                                widthPx={totalPages === 1 ? 900 : 420}
                              />
                            )}
                          </span>
                          <span
                            className={cn(
                              index === pageIndex ? 'font-semibold' : 'text-[var(--muted)]',
                            )}
                          >
                            {pageLabel(item, locale, t)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <aside className="space-y-5 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 lg:sticky lg:top-20">
                <div>
                  <p className="pcs-display text-[1.375rem] leading-tight">
                    {typeId ? t(`typeName.${typeId}`) : ''}
                    {profile ? ` · ${formatLabel(profile.pageTrimMm)} ${t('common.mm')}` : ''}
                  </p>
                  <p className="mt-1 text-sm text-[var(--muted)]">
                    {t(totalPages === 1 ? 'create.downloadSummaryOne' : 'create.downloadSummary', {
                      pages: totalPages,
                      style: style ? t(style.nameKey) : '',
                      year,
                    })}
                  </p>
                </div>

                <div
                  className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]"
                  data-testid="download-offers"
                >
                  {unsignedPage >= 0 ? (
                    <div className="py-4" data-testid="unsigned-artist">
                      <p className="text-sm leading-relaxed">{t('create.unsignedArtist')}</p>
                      <button
                        type="button"
                        className="pcs-btn pcs-btn--pill mt-3 text-sm"
                        onClick={() => {
                          selectObject(null);
                          setPageIndex(unsignedPage);
                          openStep(2);
                        }}
                      >
                        <Pencil size={14} /> {t('create.signArtists')}
                      </button>
                    </div>
                  ) : null}
                  <div className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{t('create.pdfTitle')}</p>
                      <span className="text-[0.8125rem] font-semibold text-[var(--primary)]">
                        {t(entitled ? 'create.offerUnlocked' : 'landing.tierFreeBadge')}
                      </span>
                    </div>
                    <p
                      data-testid="pdf-quality"
                      className="mt-1 text-sm leading-relaxed text-[var(--muted)]"
                    >
                      {t(entitled ? 'create.pdfHintClean' : 'create.pdfHintFree')}
                    </p>
                    {entitled ? null : (
                      <button
                        type="button"
                        className="pcs-btn pcs-btn--primary pcs-btn--pill mt-4 w-full"
                        onClick={() => void onExport('free')}
                        disabled={busy}
                        data-testid="export-pdf"
                      >
                        {busy ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <FileDown size={16} />
                        )}
                        {t('create.pdfGetFree')}
                      </button>
                    )}
                    <button
                      type="button"
                      className={cn(
                        'pcs-btn pcs-btn--pill w-full',
                        entitled ? 'pcs-btn--primary mt-4' : 'pcs-btn--secondary mt-2',
                      )}
                      onClick={() => void onExport('print')}
                      disabled={busy || !paidAvailable}
                      data-testid="export-print"
                    >
                      {paidOpen ? <FileDown size={16} /> : <Lock size={16} />}
                      {t(
                        entitled
                          ? 'create.pdfGet'
                          : paidOpen
                            ? 'create.pdfGetClean'
                            : 'create.pdfBuyClean',
                      )}
                    </button>
                    {paidAvailable ? null : (
                      <p className="mt-2 text-center text-[0.8125rem] text-[var(--muted)]">
                        {t('create.pdfPaySoon')}
                      </p>
                    )}
                    {paidOpen ? (
                      <button
                        type="button"
                        className="pcs-text-link mx-auto mt-1 flex min-h-11 items-center text-sm font-medium"
                        onClick={() => void onExport('spec')}
                        disabled={busy}
                        data-testid="export-spec"
                      >
                        {t('create.specOnly')}
                      </button>
                    ) : null}
                  </div>

                  <div className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{t('landing.tier.raster.title')}</p>
                      <span className="text-[0.8125rem] font-semibold text-[var(--muted)]">
                        {t(
                          paidOpen
                            ? 'create.offerUnlocked'
                            : paidAvailable
                              ? 'landing.tierPaid'
                              : 'landing.tierSoon',
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                      {t('landing.tier.raster.text')} {t('landing.tier.raster.point1')}.
                    </p>
                    <button
                      type="button"
                      className="pcs-btn pcs-btn--secondary pcs-btn--pill mt-4 w-full"
                      onClick={() => void onExport('raster')}
                      disabled={busy || !paidAvailable}
                      data-testid="export-raster"
                    >
                      {paidOpen ? <FileDown size={16} /> : <Lock size={16} />}
                      {t(paidOpen ? 'create.offerGet.raster' : 'create.offerBuy.raster')}
                    </button>
                  </div>
                </div>

                {profile ? (
                  <details className="group text-sm">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 font-semibold [&::-webkit-details-marker]:hidden">
                      {t('create.printTitle')}
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className="text-[var(--muted)] transition-transform group-open:rotate-180"
                      />
                    </summary>
                    <label className="mt-3 block">
                      <span className="pcs-label">{t('create.shopLabel')}</span>
                      <select
                        className="pcs-input mt-1 w-full"
                        data-testid="print-shop"
                        value={printMargins}
                        onChange={(event) => {
                          if (isPrintTarget(event.target.value))
                            setPrintMargins(event.target.value);
                        }}
                      >
                        {PRINT_TARGETS.map((target) => (
                          <option key={target} value={target}>
                            {t(`create.shop.${target}.name`)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="mt-2 text-[var(--muted)]" data-testid="print-shop-note">
                      {t(`create.shop.${printMargins}.note`)}
                    </p>
                    <p className="mt-2 text-[var(--muted)]">
                      {t('create.printMarginsShort', {
                        bleed: targetBleedMm(printMargins, profile),
                        safe: profile.safeMm,
                      })}
                      {profile.bindingSafeMm
                        ? ` · ${t(profile.construction === 'desk-tent' ? 'create.printSpring' : 'create.printSpine')} ${profile.bindingSafeMm} ${t('common.mm')}`
                        : ''}
                    </p>
                  </details>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4">
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--pill text-sm"
                    onClick={() => openStep(2)}
                  >
                    <ArrowLeft size={14} /> {t('create.backToEditor')}
                  </button>
                  <button
                    type="button"
                    className="pcs-text-link min-h-11 text-sm font-medium text-[var(--muted)]"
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
            className="pcs-notice pointer-events-none fixed inset-x-4 bottom-6 z-50 mx-auto w-fit rounded-[1.25rem] bg-[var(--surface)] px-4 py-2 text-center text-sm shadow-lg ring-1 ring-[var(--border)]"
            data-place={step === 2 ? (mobilePanel ? 'panel' : 'tabbar') : undefined}
          >
            {hint}
          </p>
        ) : null}

        {banner ? (
          <div
            className={cn(
              'pcs-notice fixed inset-x-4 z-50 mx-auto flex w-fit max-w-xl items-center gap-2 rounded-xl bg-[var(--surface)] py-1 pl-4 pr-1 text-sm shadow-lg ring-1 ring-[var(--border)]',
              step === 2 ? 'bottom-56 lg:bottom-36' : 'bottom-20 lg:bottom-6',
            )}
            data-place={step === 2 && mobilePanel ? 'panel' : undefined}
          >
            <p role="status" data-testid="notice" className="min-w-0 py-2">
              {banner}
            </p>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label={t('common.close')}
              title={t('common.close')}
              className="pcs-btn pcs-btn--ghost pcs-btn--icon shrink-0"
            >
              <X size={16} />
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
