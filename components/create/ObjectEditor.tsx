/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BringToFront,
  CalendarDays,
  Check,
  Copy,
  CopyCheck,
  HelpCircle,
  ImagePlus,
  ImageUp,
  Loader2,
  Lock,
  Maximize2,
  Minus,
  Palette,
  Pencil,
  SendToBack,
  Plus,
  Shapes,
  SlidersHorizontal,
  Smile,
  Table2,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import type { ObjNode, ObjectEdit, ObjectTransform, ProjectDoc } from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { getProfile } from '@/core/print/printProfiles';
import { renderPageToBlob } from '@/core/export/renderPages';
import {
  clampTransformToPage,
  maxZ,
  minZ,
  objectFrameMm,
  objectType,
} from '@/core/editor/objectRules';
import { shiftRuns } from '@/core/editor/textRuns';
import { objectLabelKey } from '@/core/editor/objectLabels';
import { monthName } from '@/lib/dateFormat';
import { textDisplayFrameMm, textTransformFromFrame } from '@/core/editor/textBounds';
import { loadPhotoImage } from '@/lib/photoImages';
import { cn } from '@/lib/utils';
import { BoxDragOverlay, type DragBox } from './BoxDragOverlay';
import { CanvasTextEditor, type CanvasTextSelection } from './CanvasTextEditor';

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
  onEditPhoto: (index: number) => void;
  onTextSelection: (range: CanvasTextSelection) => void;
  onPatch: (
    pageIndex: number,
    objectIndex: number,
    node: ObjNode,
    edit: ObjectEdit,
    custom: boolean,
  ) => void;
  onInsert: (pageIndex: number, type: ObjectInsertType) => void;
  onDuplicate: (index: number) => void;
  onDelete: (index: number) => void;
  onZoomChange: (zoom: number) => void;
  onBoundary?: () => void;
  onReplacePhoto?: (index: number) => void;
  canApplyToAll?: boolean;
  onApplyToAll?: () => void;
  onConfigureCalendar?: () => void;
  tall?: boolean;
  onEditYear?: () => void;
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
  onEditPhoto,
  onTextSelection,
  onPatch,
  onInsert,
  onDuplicate,
  onDelete,
  onZoomChange,
  onBoundary,
  onReplacePhoto,
  canApplyToAll,
  onApplyToAll,
  onConfigureCalendar,
  tall,
  onEditYear,
}: ObjectEditorProps) {
  const { t } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastRenderKey = useRef('');
  const urlRef = useRef<string | null>(null);
  const page = doc.pages[pageIndex];
  const monthNames = Array.from({ length: 12 }, (_, month) => monthName(month, locale));
  const profile = getProfile(doc.printProfileId);
  const component = profile.components.find((item) => item.kind === page?.components.kind);
  const pageSize = component?.trimMm ?? profile.pageTrimMm;
  const pageAspect = pageSize.w / Math.max(0.001, pageSize.h);
  const availableWidth = Math.max(0, viewport.w);
  const availableHeight = Math.max(0, viewport.h);
  const fitWidth =
    availableWidth > 0 && availableHeight > 0
      ? Math.max(80, Math.min(availableWidth, availableHeight * pageAspect))
      : 0;
  const displayedWidth = fitWidth > 0 ? Math.round(fitWidth * zoom) : 0;
  const fitPercent = fitWidth > 0 ? (fitWidth / ((pageSize.w / 25.4) * 96)) * 100 : 100;
  const zoomPercent = Math.round(fitPercent * zoom);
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
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      setViewport({ w: Math.round(box.width), h: Math.round(box.height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!renderPage) return;
    const renderKey = `${doc.printProfileId}:${pageIndex}:${locale}:${zoom}:${pageSize.w}x${pageSize.h}:${
      editingTextIndex === null ? 'scene' : 'text-edit'
    }`;
    if (editingTextIndex !== null && urlRef.current && renderKey === lastRenderKey.current) return;
    lastRenderKey.current = renderKey;
    let cancelled = false;
    const run = async () => {
      try {
        const rendered = await renderPageToBlob(renderPage, profile, doc.calendar.year, locale, {
          dpi: zoom > 1 ? 150 : 110,
          loadImage: loadPhotoImage,
          bleedMm: 0,
          trimMm: pageSize,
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
  }, [doc, renderPage, profile, locale, zoom, pageSize, pageIndex, editingTextIndex]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    },
    [],
  );

  const addButtons: Array<{
    type: ObjectInsertType;
    labelKey: string;
    icon: typeof Type;
  }> = [
    { type: 'text', labelKey: 'objectEditor.addText', icon: Type },
    { type: 'photo', labelKey: 'objectEditor.addPhoto', icon: ImagePlus },
    { type: 'calendar', labelKey: 'objectEditor.addCalendar', icon: CalendarDays },
    { type: 'table', labelKey: 'objectEditor.addTable', icon: Table2 },
    { type: 'shape', labelKey: 'objectEditor.addShape', icon: Shapes },
    { type: 'emoji', labelKey: 'objectEditor.addEmoji', icon: Smile },
  ];

  const insert = (type: ObjectInsertType) => {
    if (!page) return;
    setAddOpen(false);
    const nextIndex = page.objects.length;
    onInsert(pageIndex, type);
    onSelect(nextIndex);
  };

  const objects = page?.objects ?? [];
  const selectedNode = selectedIndex !== null ? objects[selectedIndex] : undefined;
  const selectedCustom = selectedNode ? customIds.has(selectedNode.id) : false;
  const isLinkedYear = (node: ObjNode) =>
    Boolean(onEditYear) &&
    node.kind === 'text' &&
    !customIds.has(node.id) &&
    page !== undefined &&
    objectLabelKey(node, page, monthNames) === 'year';
  const canZoomOut = zoom > 1.001;
  const canZoomIn = zoom < 3.999;
  const fontPx =
    editingText && displayedWidth > 0
      ? editingText.fontSizePt * 0.3527777778 * (displayedWidth / pageSize.w)
      : 0;
  const iconBtn = 'pcs-btn pcs-btn--ghost pcs-btn--icon';
  const zoomControls = (
    <div className="flex items-center gap-0.5">
      <button
        type="button"
        className={iconBtn}
        onClick={() => onZoomChange(Math.max(1, zoom - 0.25))}
        disabled={!canZoomOut}
        aria-label={t('common.zoomOut')}
        title={t('common.zoomOut')}
      >
        <Minus size={14} />
      </button>
      <span
        data-testid="page-zoom-percent"
        className="min-w-[44px] text-center text-xs font-semibold tabular-nums"
      >
        {zoomPercent}%
      </span>
      <button
        type="button"
        className={iconBtn}
        onClick={() => onZoomChange(Math.min(4, zoom + 0.25))}
        disabled={!canZoomIn}
        aria-label={t('common.zoomIn')}
        title={t('common.zoomIn')}
      >
        <Plus size={14} />
      </button>
      <button
        type="button"
        className={cn(iconBtn, 'hidden! xl:inline-flex!')}
        onClick={() => onZoomChange(1)}
        disabled={!canZoomOut}
        aria-label={t('objectEditor.fit')}
        title={t('objectEditor.fit')}
      >
        <Maximize2 size={14} />
      </button>
      <span className="mx-1 hidden h-5 w-px bg-[var(--border)] sm:block" />
      <button
        type="button"
        className={cn(iconBtn, 'hidden! sm:inline-flex!')}
        onClick={() => setHelpOpen((value) => !value)}
        aria-expanded={helpOpen}
        aria-label={t('objectEditor.help')}
        title={t('objectEditor.help')}
      >
        <HelpCircle size={15} />
      </button>
    </div>
  );

  const selectionTools =
    selectedNode && selectedIndex !== null ? (
      <>
        <span className="mr-1 hidden text-xs font-semibold text-[var(--muted)] 2xl:inline">
          {t('objectEditor.selected')}: {t(`objectEditor.type.${objectType(selectedNode)}`)}
        </span>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost text-xs"
          aria-label={t('objectEditor.duplicate')}
          title={t('objectEditor.duplicate')}
          onClick={() => onDuplicate(selectedIndex)}
        >
          <Copy size={14} />
          <span className="hidden 2xl:inline">{t('objectEditor.duplicate')}</span>
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost text-xs"
          aria-label={t('objectEditor.front')}
          title={t('objectEditor.front')}
          onClick={() =>
            onPatch(
              pageIndex,
              selectedIndex,
              selectedNode,
              { z: maxZ(objects) + 1 },
              selectedCustom,
            )
          }
        >
          <BringToFront size={15} />
          <span className="hidden 2xl:inline">{t('objectEditor.front')}</span>
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost text-xs"
          aria-label={t('objectEditor.back')}
          title={t('objectEditor.back')}
          onClick={() =>
            onPatch(
              pageIndex,
              selectedIndex,
              selectedNode,
              { z: minZ(objects) - 1 },
              selectedCustom,
            )
          }
        >
          <SendToBack size={15} />
          <span className="hidden 2xl:inline">{t('objectEditor.back')}</span>
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost text-xs"
          aria-label={t(selectedNode.locked ? 'objectEditor.unlock' : 'objectEditor.lock')}
          title={t(selectedNode.locked ? 'objectEditor.unlock' : 'objectEditor.lock')}
          aria-pressed={selectedNode.locked === true}
          onClick={() =>
            onPatch(
              pageIndex,
              selectedIndex,
              selectedNode,
              { locked: !selectedNode.locked },
              selectedCustom,
            )
          }
        >
          {selectedNode.locked ? <Lock size={14} /> : <Unlock size={14} />}
          <span className="hidden 2xl:inline">
            {t(selectedNode.locked ? 'objectEditor.unlock' : 'objectEditor.lock')}
          </span>
        </button>
      </>
    ) : null;

  return (
    <div className="space-y-2">
      <div
        data-testid="canvas-toolbar"
        className="relative flex min-h-[52px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2"
      >
        {editingTextIndex !== null ? (
          <button
            type="button"
            className="pcs-btn pcs-btn--primary text-xs"
            onClick={() => onEditText(null)}
          >
            <Check size={14} />
            {t('objectEditor.done')}
          </button>
        ) : selectionTools ? (
          <div data-testid="selection-actions" className="flex items-center gap-0.5">
            {selectionTools}
          </div>
        ) : (
          <div className="relative">
            <button
              type="button"
              className="pcs-btn pcs-btn--primary text-xs"
              aria-expanded={addOpen}
              onClick={() => setAddOpen((value) => !value)}
            >
              <Plus size={14} />
              {t('objectEditor.add')}
            </button>
            {addOpen ? (
              <div
                role="menu"
                className="absolute left-0 top-full z-[200] mt-1 grid w-56 grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-lift)]"
              >
                {addButtons.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      role="menuitem"
                      className="flex items-center gap-2 rounded-lg px-2 py-2 text-left text-xs font-semibold hover:bg-[var(--surface-2)]"
                      onClick={() => insert(item.type)}
                    >
                      <Icon size={15} className="text-[var(--primary)]" />
                      {t(item.labelKey)}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
        <div className="ml-auto shrink-0">{zoomControls}</div>
        {helpOpen ? (
          <div
            role="note"
            className="absolute right-2 top-full z-[200] mt-1 w-72 space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs leading-snug text-[var(--muted)] shadow-[var(--shadow-lift)]"
          >
            <p>{t('objectEditor.frameHint')}</p>
            <p>{t('objectEditor.hotkeysHint')}</p>
          </div>
        ) : null}
      </div>

      <div
        ref={containerRef}
        className={cn(
          'relative flex overflow-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4',
          tall
            ? 'h-[clamp(420px,calc(100dvh-17rem),1200px)]'
            : 'h-[clamp(380px,calc(100dvh-25rem),1000px)]',
          zoom > 1.001 ? 'items-start justify-start' : 'items-center justify-center',
        )}
      >
        {url && page ? (
          <div
            ref={wrapperRef}
            className={cn(
              'relative',
              zoom > 1.001 && 'mx-auto',
              displayedWidth <= 0 && 'invisible',
            )}
            style={displayedWidth > 0 ? { width: displayedWidth } : undefined}
          >
            <img
              src={url}
              alt=""
              data-testid="page-preview"
              className="block h-auto w-full rounded-lg shadow-[var(--shadow)]"
            />
            <div className="absolute inset-0">
              {objects.map((node, index) => {
                if (node.kind === 'background' || node.visible === false) return null;
                const custom = customIds.has(node.id);
                const active = selectedIndex === index && editingTextIndex !== index;
                const frame = displayFrameMm(node);
                const rect = normalize(node, pageSize, frame);
                const rotationOrigin = displayRotationOrigin(node, frame);
                const clampRect = (next: DragBox): DragBox => {
                  const clamped = clampTransformToPage(
                    {
                      ...frame,
                      x: next.x * pageSize.w,
                      y: next.y * pageSize.h,
                      w: next.w * pageSize.w,
                      h: next.h * pageSize.h,
                    },
                    pageSize,
                  );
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
                    rect={rect}
                    active={active}
                    rotation={node.transform.rotation ?? 0}
                    rotationOrigin={rotationOrigin}
                    zIndex={active ? 100000 : Math.max(1, 1000 + Math.round(node.z * 10))}
                    moveOnly={node.locked}
                    locked={node.locked}
                    clampRect={clampRect}
                    label={(() => {
                      const known = page ? objectLabelKey(node, page, monthNames) : null;
                      return known
                        ? t(`objectEditor.label.${known}`)
                        : t(`objectEditor.type.${objectType(node)}`);
                    })()}
                    resizeLabel={t('objectEditor.resize')}
                    onSelect={() => onSelect(index)}
                    onDoubleClick={
                      node.kind !== 'text'
                        ? undefined
                        : isLinkedYear(node)
                          ? onEditYear
                          : () => onEditText(index)
                    }
                    onBoundary={onBoundary}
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
              {selectedNode && selectedIndex !== null && editingTextIndex === null
                ? (() => {
                    const box = normalize(selectedNode, pageSize);
                    const below = box.y < 0.09;
                    const center = box.x + box.w / 2;
                    const align = center < 0.3 ? 'start' : center > 0.7 ? 'end' : 'center';
                    const anchorX =
                      align === 'start' ? box.x : align === 'end' ? box.x + box.w : center;
                    const shiftX = align === 'start' ? '0%' : align === 'end' ? '-100%' : '-50%';
                    return (
                      <div
                        role="toolbar"
                        aria-label={t('objectEditor.quickActions')}
                        data-testid="floating-actions"
                        onPointerDown={(event) => event.stopPropagation()}
                        className="absolute z-[100001] flex items-center gap-0.5 whitespace-nowrap rounded-xl bg-[#1e1b2e] p-1 text-white shadow-[var(--shadow-lift)]"
                        style={{
                          left: `${anchorX * 100}%`,
                          top: `${(below ? box.y + box.h : box.y) * 100}%`,
                          transform: below
                            ? `translate(${shiftX}, 10px)`
                            : `translate(${shiftX}, calc(-100% - 10px))`,
                        }}
                      >
                        {selectedNode.kind === 'photo' && onReplacePhoto && !selectedCustom ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15"
                            onClick={() => onReplacePhoto(selectedIndex)}
                          >
                            <ImageUp size={14} />
                            {t('objectEditor.replacePhoto')}
                          </button>
                        ) : null}
                        {selectedNode.kind === 'photo' ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15"
                            onClick={() => onEditPhoto(selectedIndex)}
                          >
                            <SlidersHorizontal size={14} />
                            {t('objectEditor.editPhotoShort')}
                          </button>
                        ) : null}
                        {selectedNode.kind === 'text' && isLinkedYear(selectedNode) ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15"
                            onClick={onEditYear}
                          >
                            <CalendarDays size={14} />
                            {t('objectEditor.editYear')}
                          </button>
                        ) : null}
                        {selectedNode.kind === 'text' && !isLinkedYear(selectedNode) ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15"
                            onClick={() => onEditText(selectedIndex)}
                          >
                            <Pencil size={14} />
                            {t('objectEditor.editText')}
                          </button>
                        ) : null}
                        {selectedNode.kind === 'calendar' && onConfigureCalendar ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15"
                            onClick={onConfigureCalendar}
                          >
                            <Palette size={14} />
                            {t('objectEditor.calendarLook')}
                          </button>
                        ) : null}
                        {canApplyToAll && onApplyToAll ? (
                          <button
                            type="button"
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15"
                            onClick={onApplyToAll}
                          >
                            <CopyCheck size={14} />
                            {t('objectEditor.allMonths')}
                          </button>
                        ) : null}
                        {selectedNode.kind === 'calendar' && !selectedCustom ? null : (
                          <button
                            type="button"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#ffb4a3] hover:bg-white/15"
                            aria-label={t('common.delete')}
                            title={t('common.delete')}
                            onClick={() => onDelete(selectedIndex)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })()
                : null}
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
          <Loader2 size={18} className="absolute right-4 top-4 animate-spin text-[var(--muted)]" />
        ) : null}
      </div>
    </div>
  );
}
