/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bold,
  Check,
  HelpCircle,
  Italic,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  TriangleAlert,
} from 'lucide-react';
import type { ObjNode, ObjectEdit, ObjectTransform, ProjectDoc, TextNode } from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { unfoldedStand } from '@/core/print/deskTentSpecs';
import { getProfile } from '@/core/print/printProfiles';
import { renderPageToBlob } from '@/core/export/renderPages';
import { clampTransformToPage, objectFrameMm, objectType } from '@/core/editor/objectRules';
import { clampTransformToRect } from '@/core/editor/cellSync';
import { shiftRuns } from '@/core/editor/textRuns';
import { objectLabelKey } from '@/core/editor/objectLabels';
import { monthName } from '@/lib/dateFormat';
import { textDisplayFrameMm, textTransformFromFrame } from '@/core/editor/textBounds';
import { loadPhotoImage } from '@/lib/photoImages';
import { isLowResolution, photoPrintDpi } from '@/core/photos/printResolution';
import { cn } from '@/lib/utils';
import { BoxDragOverlay, type DragBox } from './BoxDragOverlay';
import { useCanvasPinch } from './canvasPinch';
import { DraftNumberInput } from './DraftNumberInput';
import { EDITOR_FONTS } from './editorFonts';
import type { PhotoMode } from './PhotoModeControl';
import { PhotoToolbar, photoToolbarPlace } from './PhotoToolbar';
import { SheetDimensions } from './SheetDimensions';
import { StandCreases, StandPanels } from './StandStrip';
import { CanvasTextEditor, type CanvasTextSelection } from './CanvasTextEditor';

const MAX_ZOOM_PERCENT = 300;
const MAX_RENDER_PIXELS = 36_000_000;

/** Space the corner buttons need on each side of the sheet, in CSS pixels. */
const CORNER_BUTTONS_PX = 164;
const BARE_CORNER_PX = 100;
const SHEET_MARGIN_PX = 20;
/** Room for the size lines above and beside the sheet. */
const DIMENSIONS_PX = 28;
const BUTTON_ROW_PX = 60;
/** Room for the stand panel names beside the sheet. */
const PANEL_NAMES_PX = 156;

export const PHOTO_DRAG_TYPE = 'application/x-pcal-photo';

export type ObjectInsertType = 'text' | 'photo' | 'calendar' | 'table' | 'shape' | 'emoji';

export interface ObjectEditorProps {
  doc: ProjectDoc;
  pageIndex: number;
  locale: 'ru' | 'en';
  zoom: number;
  selectedIndex: number | null;
  editingTextIndex: number | null;
  textSelection: CanvasTextSelection;
  onSelect: (index: number | null) => void;
  onEditText: (index: number | null) => void;
  onTextSelection: (range: CanvasTextSelection) => void;
  onPatch: (
    pageIndex: number,
    objectIndex: number,
    node: ObjNode,
    edit: ObjectEdit,
    custom: boolean,
  ) => void;
  onZoomChange: (zoom: number) => void;
  onBoundary?: (edge: 'page' | 'cell') => void;
  toolbarStart?: ReactNode;
  className?: string;
  onEditYear?: () => void;
  onDropPhoto?: (objectIndex: number | null, photoId: string) => void;
  onEditPhoto?: (objectIndex: number) => void;
  onPhotoMode?: (objectIndex: number, mode: PhotoMode) => void;
  onTurnPhoto?: (objectIndex: number) => void;
  onReplacePhoto?: () => void;
  warnLowResolution?: boolean;
  /** Shows the sheet with undo only, above an open panel on a phone. */
  bare?: boolean;
}

function displayFrameMm(node: ObjNode): ObjectTransform {
  return node.kind === 'text' ? textDisplayFrameMm(node) : objectFrameMm(node);
}

function displayRotationOrigin(node: ObjNode, frame: ObjectTransform): { x: number; y: number } {
  if (frame.w <= 0 || frame.h <= 0) return { x: 50, y: 50 };
  return {
    x: ((node.transform.x + node.transform.w / 2 - frame.x) / frame.w) * 100,
    y: ((node.transform.y + node.transform.h / 2 - frame.y) / frame.h) * 100,
  };
}

function normalize(
  node: ObjNode,
  size: { w: number; h: number },
  frame: ObjectTransform = displayFrameMm(node),
): DragBox {
  return {
    x: frame.x / size.w,
    y: frame.y / size.h,
    w: frame.w / size.w,
    h: frame.h / size.h,
  };
}

/** Small decoration is caught before the photo it peeks out from. */
function hitLayer(node: ObjNode, page: { w: number; h: number }): number {
  const { w, h } = node.transform;
  const small = node.kind === 'decor' && w * h < page.w * page.h * 0.1;
  return Math.max(1, 1000 + Math.round(node.z * 100) + (small ? 10 : 0));
}

export function ObjectEditor({
  doc,
  pageIndex,
  locale,
  zoom,
  selectedIndex,
  editingTextIndex,
  textSelection,
  onSelect,
  onEditText,
  onTextSelection,
  onPatch,
  onZoomChange,
  onBoundary,
  toolbarStart,
  className,
  onEditYear,
  onDropPhoto,
  onEditPhoto,
  onPhotoMode,
  onTurnPhoto,
  onReplacePhoto,
  warnLowResolution,
  bare = false,
}: ObjectEditorProps) {
  const { t } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [helpOpen, setHelpOpen] = useState(false);
  const [dropTarget, setDropTarget] = useState<number | null | undefined>(undefined);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const zoomFocus = useRef<{ x: number; y: number; at?: { x: number; y: number } } | null>(null);
  const pressType = useRef('mouse');
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastRenderKey = useRef('');
  const urlRef = useRef<string | null>(null);
  const page = doc.pages[pageIndex];
  const monthNames = Array.from({ length: 12 }, (_, month) => monthName(month, locale));
  const profile = getProfile(doc.printProfileId);
  const component = profile.components.find((item) => item.kind === page?.components.kind);
  const pageSize = component?.trimMm ?? profile.pageTrimMm;
  const stand = component?.foldBottomMm ? component : undefined;
  const sheetSize = unfoldedStand(stand)?.trimMm ?? pageSize;
  const pageAspect = pageSize.w / Math.max(0.001, pageSize.h);
  const sheetAspect = sheetSize.w / Math.max(0.001, sheetSize.h);
  const freeHeight = area.h - SHEET_MARGIN_PX - DIMENSIONS_PX;
  const corners =
    area.w - freeHeight * sheetAspect >= (bare ? BARE_CORNER_PX : CORNER_BUTTONS_PX) * 2;
  const stackedTextBar = !corners && area.w < 460 && editingTextIndex !== null;
  const paddingTop = corners
    ? DIMENSIONS_PX
    : BUTTON_ROW_PX + SHEET_MARGIN_PX + (stackedTextBar ? BUTTON_ROW_PX - SHEET_MARGIN_PX : 0);
  const paddingSide = DIMENSIONS_PX;
  const paddingBottom = area.w < 480 ? 12 : SHEET_MARGIN_PX;
  const availableWidth = Math.max(0, area.w - paddingSide * 2);
  const availableHeight = Math.max(0, area.h - paddingTop - paddingBottom);
  const fitWidth =
    availableWidth > 0 && availableHeight > 0
      ? Math.max(40, Math.min(availableWidth, availableHeight * sheetAspect))
      : 0;
  const displayedWidth = fitWidth > 0 ? Math.round(fitWidth * zoom) : 0;
  const fitPercent = fitWidth > 0 ? (fitWidth / ((pageSize.w / 25.4) * 96)) * 100 : 100;
  const zoomPercent = Math.round(fitPercent * zoom);
  const maxZoom = Math.max(4, MAX_ZOOM_PERCENT / Math.max(1, fitPercent));
  const pageInches = (sheetSize.w / 25.4) * (sheetSize.h / 25.4);
  const renderDpi =
    zoom > 1
      ? Math.round(
          Math.max(
            150,
            Math.min(
              Math.sqrt(MAX_RENDER_PIXELS / Math.max(1, pageInches)),
              ((fitPercent * zoom) / 100) * 96 * 1.5,
            ),
          ),
        )
      : 110;
  const customIds = new Set(
    Object.values(doc.meta.customObjects ?? {})
      .flat()
      .map((node) => node.id),
  );
  const editingNode = editingTextIndex !== null ? page?.objects[editingTextIndex] : undefined;
  const editingText = editingNode?.kind === 'text' ? editingNode : null;
  const renderPage = useMemo(() => {
    if (!page || !editingText || editingTextIndex === null) return page;
    return {
      ...page,
      objects: page.objects.map((node, index) =>
        index === editingTextIndex ? { ...node, visible: false } : node,
      ),
    };
  }, [page, editingText, editingTextIndex]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      setArea({ w: element.offsetWidth, h: element.offsetHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!renderPage) return;
    const renderKey = `${doc.printProfileId}:${pageIndex}:${locale}:${zoom}:${renderDpi}:${pageSize.w}x${pageSize.h}:${
      editingTextIndex === null ? 'scene' : 'text-edit'
    }`;
    if (editingTextIndex !== null && urlRef.current && renderKey === lastRenderKey.current) return;
    lastRenderKey.current = renderKey;
    let cancelled = false;
    const run = async () => {
      try {
        const rendered = await renderPageToBlob(renderPage, profile, doc.calendar.year, locale, {
          dpi: renderDpi,
          loadImage: loadPhotoImage,
          bleedMm: 0,
          trimMm: pageSize,
          foldBottomMm: stand?.foldBottomMm,
        });
        if (cancelled) return;
        const created = URL.createObjectURL(rendered.blob);
        const previous = urlRef.current;
        urlRef.current = created;
        setUrl(created);
        if (previous) URL.revokeObjectURL(previous);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [
    doc,
    renderPage,
    profile,
    locale,
    zoom,
    renderDpi,
    pageSize,
    stand,
    pageIndex,
    editingTextIndex,
  ]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    },
    [],
  );

  const objects = page?.objects ?? [];
  const selectedPhoto = selectedIndex !== null ? objects[selectedIndex] : undefined;
  const zoomed = zoom > 1.001;
  const photoBar =
    !bare &&
    onEditPhoto &&
    selectedIndex !== null &&
    selectedPhoto?.kind === 'photo' &&
    selectedPhoto.visible !== false &&
    doc.photos.some((photo) => photo.id === selectedPhoto.photoId) &&
    displayedWidth > 0
      ? {
          node: selectedPhoto,
          index: selectedIndex,
          ...photoToolbarPlace(
            normalize(selectedPhoto, pageSize),
            {
              w: displayedWidth,
              h: displayedWidth / pageAspect,
            },
            zoomed ? 0 : Math.max(0, (area.w - displayedWidth) / 2),
          ),
        }
      : null;
  const isLinkedYear = (node: ObjNode) =>
    Boolean(onEditYear) &&
    node.kind === 'text' &&
    !customIds.has(node.id) &&
    page !== undefined &&
    objectLabelKey(node, page, monthNames) === 'year';
  useLayoutEffect(() => {
    const focus = zoomFocus.current;
    const container = containerRef.current;
    const wrapper = wrapperRef.current;
    if (!focus || !container || !wrapper) return;
    zoomFocus.current = null;
    const box = wrapper.getBoundingClientRect();
    const view = container.getBoundingClientRect();
    const at = focus.at ?? { x: view.left + view.width / 2, y: view.top + view.height / 2 };
    container.scrollLeft += box.left + focus.x * box.width - at.x;
    container.scrollTop += box.top + focus.y * box.height - at.y;
  }, [displayedWidth]);
  useCanvasPinch(containerRef, wrapperRef, ({ scale, focus, at }) => {
    const wanted = Math.min(maxZoom, zoom * scale);
    const next = wanted < 1.05 ? 1 : wanted;
    if (Math.round(fitWidth * next) !== displayedWidth) {
      zoomFocus.current = { ...focus, at };
      onZoomChange(next);
      return;
    }
    const container = containerRef.current;
    const box = wrapperRef.current?.getBoundingClientRect();
    if (!container || !box) return;
    container.scrollLeft += box.left + focus.x * box.width - at.x;
    container.scrollTop += box.top + focus.y * box.height - at.y;
  });
  const canZoomOut = zoom > 1.001;
  const canZoomIn = zoom < maxZoom - 0.001;
  const fontPx =
    editingText && displayedWidth > 0
      ? editingText.fontSizePt * 0.3527777778 * (displayedWidth / pageSize.w)
      : 0;
  const photoIndexAt = (clientX: number, clientY: number): number | null => {
    const bounds = wrapperRef.current?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0) return null;
    const x = ((clientX - bounds.left) / bounds.width) * pageSize.w;
    const y = ((clientY - bounds.top) / bounds.height) * sheetSize.h;
    let best: number | null = null;
    objects.forEach((node, index) => {
      if (node.kind !== 'photo' || node.visible === false) return;
      const frame = objectFrameMm(node);
      const inside =
        x >= frame.x && x <= frame.x + frame.w && y >= frame.y && y <= frame.y + frame.h;
      if (inside && (best === null || node.z >= (objects[best]?.z ?? 0))) best = index;
    });
    return best;
  };

  const zoomTo = (next: number) => {
    const container = containerRef.current;
    const wrapper = wrapperRef.current;
    if (container && wrapper) {
      const box = wrapper.getBoundingClientRect();
      const view = container.getBoundingClientRect();
      const node = selectedIndex !== null ? objects[selectedIndex] : undefined;
      if (node && box.width > 0) {
        const frame = objectFrameMm(node);
        zoomFocus.current = {
          x: (frame.x + frame.w / 2) / pageSize.w,
          y: (frame.y + frame.h / 2) / sheetSize.h,
        };
      } else if (box.width > 0 && box.height > 0) {
        zoomFocus.current = {
          x: Math.min(1, Math.max(0, (view.left + view.width / 2 - box.left) / box.width)),
          y: Math.min(1, Math.max(0, (view.top + view.height / 2 - box.top) / box.height)),
        };
      }
    }
    onZoomChange(next);
  };

  const iconBtn =
    'pcs-btn pcs-btn--ghost pcs-btn--icon rounded-full! size-9! pointer-coarse:size-10!';
  const pill =
    'pointer-events-auto flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] p-0.5';
  const patchEditingText = (patch: Partial<TextNode>) => {
    if (!editingText || editingTextIndex === null) return;
    onPatch(pageIndex, editingTextIndex, editingText, { patch }, customIds.has(editingText.id));
  };
  const labelFor = (node: ObjNode): string => {
    const known = page ? objectLabelKey(node, page, monthNames) : null;
    return known ? t(`objectEditor.label.${known}`) : t(`objectEditor.type.${objectType(node)}`);
  };

  const pressBlank = (event: { target: EventTarget; currentTarget: EventTarget }) => {
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && target.dataset.canvasBlank === undefined) return;
    setHelpOpen(false);
    onSelect(null);
  };

  const zoomControls = (
    <div className={pill}>
      <button
        type="button"
        className={iconBtn}
        onClick={() => zoomTo(zoom / 1.25 < 1.05 ? 1 : zoom / 1.25)}
        disabled={!canZoomOut}
        aria-label={t('common.zoomOut')}
        title={t('common.zoomOut')}
      >
        <Minus size={16} />
      </button>
      <span
        data-testid="page-zoom-percent"
        className={cn(
          'min-w-[44px] text-center font-mono text-xs font-semibold tabular-nums',
          area.w < 420 && 'hidden',
        )}
      >
        {zoomPercent}%
      </span>
      <button
        type="button"
        className={iconBtn}
        onClick={() => zoomTo(Math.min(maxZoom, zoom * 1.25))}
        disabled={!canZoomIn}
        aria-label={t('common.zoomIn')}
        title={t('common.zoomIn')}
      >
        <Plus size={16} />
      </button>
    </div>
  );

  const extraControls = (
    <div className={cn(pill, 'relative')}>
      <button
        type="button"
        className={iconBtn}
        onClick={() => onZoomChange(1)}
        disabled={!canZoomOut}
        aria-label={t('objectEditor.fit')}
        title={t('objectEditor.fit')}
      >
        <Maximize2 size={16} />
      </button>
      <button
        type="button"
        className={iconBtn}
        onClick={() => setHelpOpen((value) => !value)}
        aria-expanded={helpOpen}
        aria-label={t('objectEditor.help')}
        title={t('objectEditor.help')}
      >
        <HelpCircle size={16} />
      </button>
      {helpOpen ? (
        <div
          role="note"
          className={cn(
            'absolute right-0 w-72 max-w-[calc(100vw-3rem)] space-y-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-3 text-[0.8125rem] leading-snug text-[var(--muted)] shadow-[var(--shadow-lift)]',
            corners ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <div className="space-y-2 pointer-coarse:hidden">
            <p>{t('objectEditor.frameHint')}</p>
            <p>{t('objectEditor.hotkeysHint')}</p>
          </div>
          <div className="hidden space-y-2 pointer-coarse:block">
            <p>{t('objectEditor.touchSelectHint')}</p>
            <p>{t('objectEditor.touchZoomHint')}</p>
          </div>
        </div>
      ) : null}
    </div>
  );

  const photoToolbar = photoBar ? (
    <PhotoToolbar
      node={photoBar.node}
      left={photoBar.left}
      top={photoBar.top}
      compact={photoBar.compact || (zoomed && area.w < 640)}
      docked={zoomed}
      onCrop={() => onEditPhoto?.(photoBar.index)}
      onMode={(mode) => onPhotoMode?.(photoBar.index, mode)}
      onTurn={() => onTurnPhoto?.(photoBar.index)}
      onReplace={onReplacePhoto && !customIds.has(photoBar.node.id) ? onReplacePhoto : undefined}
    />
  ) : null;

  const editedCenter = editingText
    ? (editingText.transform.y + editingText.transform.h / 2) / sheetSize.h
    : 1;

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[var(--radius-card)] bg-[var(--surface-3)]',
        className,
      )}
    >
      <div
        data-testid="canvas-toolbar"
        className={cn(
          'pointer-events-none absolute z-10',
          corners
            ? bare
              ? 'inset-1'
              : 'inset-3'
            : 'inset-x-2 top-2 flex items-center justify-between gap-1.5',
        )}
      >
        {editingTextIndex !== null ? (
          <div
            data-testid="text-format-bar"
            className={cn(
              pill,
              'min-w-0 gap-1 pl-2',
              corners
                ? 'absolute left-1/2 w-max max-w-full -translate-x-1/2 shadow-[var(--shadow-lift)]'
                : 'flex-1',
              stackedTextBar && 'flex-wrap rounded-[1.375rem]! p-1.5',
              corners && (editedCenter > 0.5 ? 'top-0' : 'bottom-0'),
            )}
          >
            {editingText ? (
              <>
                <select
                  aria-label={t('objectEditor.font')}
                  value={editingText.fontFamily}
                  onChange={(event) => patchEditingText({ fontFamily: event.target.value })}
                  className={cn(
                    'h-9 min-w-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 text-[0.8125rem]',
                    stackedTextBar ? 'basis-full' : 'max-w-[10rem]',
                  )}
                >
                  {!EDITOR_FONTS.some((font) => font.value === editingText.fontFamily) ? (
                    <option value={editingText.fontFamily}>—</option>
                  ) : null}
                  {EDITOR_FONTS.map((font) => (
                    <option key={font.value} value={font.value}>
                      {font.label}
                    </option>
                  ))}
                </select>
                <DraftNumberInput
                  label={t('objectEditor.sizePt')}
                  min={4}
                  max={400}
                  value={Math.round(editingText.fontSizePt)}
                  onChange={(value) => patchEditingText({ fontSizePt: value })}
                  className="h-9 w-14 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 text-[0.8125rem] tabular-nums"
                />
                <input
                  type="color"
                  aria-label={t('objectEditor.colorAll')}
                  value={editingText.color}
                  onChange={(event) =>
                    patchEditingText({ color: event.target.value, runs: undefined })
                  }
                  className="h-9 w-9 shrink-0 cursor-pointer rounded-full border border-[var(--border)] bg-transparent p-0.5"
                />
                <button
                  type="button"
                  className={cn(
                    iconBtn,
                    editingText.bold && 'bg-[var(--surface-2)] text-[var(--primary)]',
                  )}
                  aria-label={t('objectEditor.bold')}
                  title={t('objectEditor.bold')}
                  aria-pressed={editingText.bold}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => patchEditingText({ bold: !editingText.bold })}
                >
                  <Bold size={14} />
                </button>
                <button
                  type="button"
                  className={cn(
                    iconBtn,
                    editingText.italic && 'bg-[var(--surface-2)] text-[var(--primary)]',
                  )}
                  aria-label={t('objectEditor.italic')}
                  title={t('objectEditor.italic')}
                  aria-pressed={editingText.italic}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => patchEditingText({ italic: !editingText.italic })}
                >
                  <Italic size={14} />
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="pcs-btn pcs-btn--primary ml-auto shrink-0 rounded-full! text-[0.8125rem]"
              onClick={() => onEditText(null)}
            >
              <Check size={14} />
              {t('objectEditor.done')}
            </button>
          </div>
        ) : (
          <>
            {toolbarStart ? (
              <div className={cn(pill, corners && 'absolute left-0 top-0')}>{toolbarStart}</div>
            ) : null}
            {bare ? null : corners ? (
              <>
                <div className="absolute right-0 top-0">{zoomControls}</div>
                <div className="absolute bottom-0 right-0">{extraControls}</div>
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                {zoomControls}
                {extraControls}
              </div>
            )}
          </>
        )}
      </div>

      <div
        ref={containerRef}
        className={cn(
          'relative isolate flex h-full touch-pan-x touch-pan-y overflow-auto',
          zoom > 1.001 ? 'items-start justify-start' : 'items-center justify-center',
        )}
        style={{
          padding: `${paddingTop}px ${paddingSide}px ${paddingBottom}px`,
        }}
        data-testid="canvas-area"
        onPointerDownCapture={(event) => {
          pressType.current = event.pointerType;
          const active = document.activeElement;
          if (
            active instanceof HTMLElement &&
            active !== document.body &&
            !event.currentTarget.contains(active) &&
            active.matches('input, textarea, select, [contenteditable="true"]')
          ) {
            active.blur();
          }
        }}
        onPointerDown={(event) => {
          if (event.pointerType !== 'touch') pressBlank(event);
        }}
        onClick={(event) => {
          if (pressType.current === 'touch') pressBlank(event);
        }}
      >
        {url && page ? (
          <div
            ref={wrapperRef}
            className={cn(
              'relative shrink-0',
              zoom > 1.001 && 'mx-auto',
              displayedWidth <= 0 && 'invisible',
            )}
            style={displayedWidth > 0 ? { width: displayedWidth } : undefined}
            onDragOver={(event) => {
              if (!onDropPhoto || !event.dataTransfer.types.includes(PHOTO_DRAG_TYPE)) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
              const next = photoIndexAt(event.clientX, event.clientY);
              if (next !== dropTarget) setDropTarget(next);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setDropTarget(undefined);
              }
            }}
            onDrop={(event) => {
              const photoId = event.dataTransfer.getData(PHOTO_DRAG_TYPE);
              setDropTarget(undefined);
              if (!onDropPhoto || !photoId) return;
              event.preventDefault();
              onDropPhoto(photoIndexAt(event.clientX, event.clientY), photoId);
            }}
          >
            <img
              src={url}
              alt=""
              data-testid="page-preview"
              data-canvas-blank=""
              className="pcs-sheet-shadow block h-auto w-full"
            />
            {stand ? <StandCreases component={stand} /> : <SheetDimensions size={pageSize} />}
            {stand && (area.w - displayedWidth) / 2 >= PANEL_NAMES_PX ? (
              <StandPanels
                component={stand}
                className="pointer-events-none absolute inset-y-0 left-full ml-3 w-max"
              />
            ) : null}
            <div
              className="absolute inset-x-0 top-0"
              style={{ height: `${(pageSize.h / sheetSize.h) * 100}%` }}
              data-canvas-blank=""
            >
              {objects.map((node, index) => {
                if (node.kind === 'background' || node.visible === false) return null;
                const custom = customIds.has(node.id);
                const active = selectedIndex === index && editingTextIndex !== index;
                const frame = displayFrameMm(node);
                const rect = normalize(node, pageSize, frame);
                const rotationOrigin = displayRotationOrigin(node, frame);
                const cellBounds = node.cell?.bounds;
                const clampRect = (next: DragBox): DragBox => {
                  const wanted = {
                    ...frame,
                    x: next.x * pageSize.w,
                    y: next.y * pageSize.h,
                    w: next.w * pageSize.w,
                    h: next.h * pageSize.h,
                  };
                  const clamped = cellBounds
                    ? clampTransformToRect(wanted, cellBounds)
                    : clampTransformToPage(wanted, pageSize);
                  return {
                    x: clamped.x / pageSize.w,
                    y: clamped.y / pageSize.h,
                    w: clamped.w / pageSize.w,
                    h: clamped.h / pageSize.h,
                  };
                };
                return (
                  <BoxDragOverlay
                    key={`${node.id}:${index}`}
                    objectIndex={index}
                    rect={rect}
                    active={active}
                    rotation={node.transform.rotation ?? 0}
                    rotationOrigin={rotationOrigin}
                    zIndex={active ? 100000 : hitLayer(node, pageSize)}
                    moveOnly={node.locked}
                    locked={node.locked}
                    clampRect={clampRect}
                    touchPans={
                      zoomed &&
                      (rect.w * displayedWidth > area.w ||
                        (rect.h * displayedWidth) / pageAspect > area.h)
                    }
                    label={labelFor(node)}
                    resizeLabel={t('objectEditor.resize')}
                    onSelect={() => onSelect(index)}
                    onDoubleClick={
                      node.kind === 'photo' && onEditPhoto
                        ? () => onEditPhoto(index)
                        : node.kind !== 'text'
                          ? undefined
                          : isLinkedYear(node)
                            ? onEditYear
                            : () => onEditText(index)
                    }
                    onBoundary={
                      onBoundary ? () => onBoundary(cellBounds ? 'cell' : 'page') : undefined
                    }
                    onChange={(next) => {
                      if (node.kind === 'text') {
                        const sx = next.w / Math.max(0.0001, rect.w);
                        const sy = next.h / Math.max(0.0001, rect.h);
                        const scale = Math.abs(sx - 1) >= Math.abs(sy - 1) ? sx : sy;
                        const transform = textTransformFromFrame(
                          node.transform,
                          frame,
                          { x: next.x * pageSize.w, y: next.y * pageSize.h },
                          scale,
                        );
                        onPatch(
                          pageIndex,
                          index,
                          node,
                          {
                            transform,
                            patch: {
                              fontSizePt: Math.max(1, Math.min(400, node.fontSizePt * scale)),
                            },
                          },
                          custom,
                        );
                        return;
                      }
                      const transform = clampTransformToPage(
                        {
                          ...frame,
                          x: next.x * pageSize.w,
                          y: next.y * pageSize.h,
                          w: next.w * pageSize.w,
                          h: next.h * pageSize.h,
                        },
                        pageSize,
                      );
                      onPatch(pageIndex, index, node, { transform }, custom);
                    }}
                  />
                );
              })}
              {warnLowResolution
                ? objects.map((node, index) => {
                    if (node.kind !== 'photo' || node.visible === false) return null;
                    const photo = doc.photos.find((item) => item.id === node.photoId);
                    if (!photo) return null;
                    const dpi = photoPrintDpi(node, photo);
                    if (!isLowResolution(dpi)) return null;
                    const box = normalize(node, pageSize);
                    return (
                      <span
                        key={`lowres-${node.id}-${index}`}
                        data-testid="low-res-badge"
                        title={t('objectEditor.lowResHint', { dpi: Math.round(dpi) })}
                        className="pointer-events-none absolute z-[99999] inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 shadow"
                        style={{
                          left: `${(box.x + box.w) * 100}%`,
                          top: `${box.y * 100}%`,
                          transform: 'translate(calc(-100% - 4px), 4px)',
                        }}
                      >
                        <TriangleAlert size={11} />
                        {t('objectEditor.lowRes', { dpi: Math.round(dpi) })}
                      </span>
                    );
                  })
                : null}
              {zoomed ? null : photoToolbar}
              {dropTarget !== undefined ? (
                <div
                  data-testid="drop-target"
                  className="pointer-events-none absolute z-[100002] rounded-md border-[3px] border-dashed border-[var(--primary)] bg-[var(--primary)]/15"
                  style={(() => {
                    const target = dropTarget !== null ? objects[dropTarget] : undefined;
                    const box = target ? normalize(target, pageSize) : { x: 0, y: 0, w: 1, h: 1 };
                    return {
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                    };
                  })()}
                />
              ) : null}
              {editingText && editingTextIndex !== null && displayedWidth > 0 ? (
                <CanvasTextEditor
                  node={editingText}
                  rect={normalize(editingText, pageSize, editingText.transform)}
                  fontPx={fontPx}
                  selection={textSelection}
                  onSelectionChange={onTextSelection}
                  onTextChange={(text) => {
                    onPatch(
                      pageIndex,
                      editingTextIndex,
                      editingText,
                      {
                        patch: {
                          text,
                          runs: shiftRuns(editingText.runs, editingText.text, text),
                        },
                      },
                      customIds.has(editingText.id),
                    );
                  }}
                  onClose={() => onEditText(null)}
                />
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
            {loading ? <Loader2 size={16} className="animate-spin" /> : null}
          </div>
        )}
        {loading && url ? (
          <Loader2
            size={18}
            className="absolute bottom-3 left-1/2 -ml-2 animate-spin text-[var(--muted)]"
          />
        ) : null}
      </div>
      {zoomed ? photoToolbar : null}
    </div>
  );
}
