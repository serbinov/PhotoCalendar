/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Lock,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  Shapes,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Table2,
  Trash2,
  Type,
  Unlock,
  X,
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
  onGenerateDesign?: () => void;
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
  onGenerateDesign,
}: ObjectEditorProps) {
  const { t } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lastRenderKey = useRef('');
  const urlRef = useRef<string | null>(null);
  const page = doc.pages[pageIndex];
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
  const canZoomOut = zoom > 1.001;
  const canZoomIn = zoom < 3.999;
  const fontPx =
    editingText && displayedWidth > 0
      ? editingText.fontSizePt * 0.3527777778 * (displayedWidth / pageSize.w)
      : 0;
  const designButton = onGenerateDesign ? (
    <button
      type="button"
      className="pcs-btn pcs-btn--ghost text-xs"
      onClick={onGenerateDesign}
      title={t('create.aiDesignHint')}
    >
      <Sparkles size={14} />
      {t('create.aiDesign')}
    </button>
  ) : null;

  return (
    <div className="space-y-2">
      {editingTextIndex !== null ? (
        <div className="flex items-center justify-end rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2">
          <button
            type="button"
            className="pcs-btn pcs-btn--primary text-xs"
            onClick={() => onEditText(null)}
          >
            <Check size={14} />
            {t('objectEditor.done')}
          </button>
        </div>
      ) : selectedIndex === null ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2">
          {addOpen ? (
            <>
              <span className="mr-1 text-xs font-semibold text-[var(--muted)]">
                {t('objectEditor.add')}
              </span>
              {addButtons.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    className="pcs-btn text-xs"
                    onClick={() => insert(item.type)}
                  >
                    <Icon size={14} />
                    {t(item.labelKey)}
                  </button>
                );
              })}
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                {designButton}
                <button
                  type="button"
                  className="pcs-btn pcs-btn--ghost pcs-btn--icon"
                  aria-label={t('common.close')}
                  title={t('common.close')}
                  onClick={() => setAddOpen(false)}
                >
                  <X size={14} />
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="pcs-btn pcs-btn--primary text-xs"
                onClick={() => setAddOpen(true)}
              >
                <Plus size={14} />
                {t('objectEditor.add')}
              </button>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">{designButton}</div>
            </>
          )}
        </div>
      ) : null}

      {selectedNode && selectedIndex !== null && editingTextIndex === null ? (
        <div
          data-testid="selection-actions"
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2"
        >
          <span className="mr-1 hidden text-xs font-semibold text-[var(--muted)] sm:inline">
            {t('objectEditor.selected')}: {t(`objectEditor.type.${objectType(selectedNode)}`)}
          </span>
          <button
            type="button"
            className="pcs-btn text-xs"
            aria-label={t('objectEditor.duplicate')}
            title={t('objectEditor.duplicate')}
            onClick={() => onDuplicate(selectedIndex)}
          >
            <Copy size={14} />
            <span className="hidden sm:inline">{t('objectEditor.duplicate')}</span>
          </button>
          <button
            type="button"
            className="pcs-btn text-xs"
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
            <ArrowUp size={14} />
            <span className="hidden sm:inline">{t('objectEditor.front')}</span>
          </button>
          <button
            type="button"
            className="pcs-btn text-xs"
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
            <ArrowDown size={14} />
            <span className="hidden sm:inline">{t('objectEditor.back')}</span>
          </button>
          <button
            type="button"
            className="pcs-btn text-xs"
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
            <span className="hidden sm:inline">
              {t(selectedNode.locked ? 'objectEditor.unlock' : 'objectEditor.lock')}
            </span>
          </button>
          {selectedNode.kind === 'photo' ? (
            <button
              type="button"
              className="pcs-btn text-xs"
              aria-label={t('objectEditor.editPhotoShort')}
              title={t('objectEditor.editPhotoShort')}
              onClick={() => onEditPhoto(selectedIndex)}
            >
              <SlidersHorizontal size={14} />
              <span className="hidden sm:inline">{t('objectEditor.editPhotoShort')}</span>
            </button>
          ) : null}
          {selectedNode.kind === 'text' ? (
            <button
              type="button"
              className="pcs-btn text-xs"
              aria-label={t('objectEditor.editText')}
              title={t('objectEditor.editText')}
              onClick={() => onEditText(selectedIndex)}
            >
              <Pencil size={14} />
              <span className="hidden sm:inline">{t('objectEditor.editText')}</span>
            </button>
          ) : null}
          <button
            type="button"
            className="pcs-btn pcs-btn--ghost text-xs text-[var(--danger,#b42318)]"
            aria-label={t('common.delete')}
            title={t('common.delete')}
            onClick={() => onDelete(selectedIndex)}
          >
            <Trash2 size={14} />
            <span className="hidden sm:inline">{t('common.delete')}</span>
          </button>
        </div>
      ) : null}

      <div
        ref={containerRef}
        className={cn(
          'relative flex h-[min(68vh,760px)] min-h-[360px] overflow-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3',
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
                    label={t(`objectEditor.type.${objectType(node)}`)}
                    resizeLabel={t('objectEditor.resize')}
                    onSelect={() => onSelect(index)}
                    onDoubleClick={node.kind === 'text' ? () => onEditText(index) : undefined}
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            type="button"
            className="pcs-btn pcs-btn--ghost pcs-btn--icon"
            onClick={() => onZoomChange(Math.max(1, zoom - 0.25))}
            disabled={!canZoomOut}
            aria-label={t('common.zoomOut')}
            title={t('common.zoomOut')}
          >
            <Minus size={14} />
          </button>
          <span
            data-testid="page-zoom-percent"
            className="min-w-[48px] text-center text-xs font-semibold tabular-nums"
          >
            {zoomPercent}%
          </span>
          <button
            type="button"
            className="pcs-btn pcs-btn--ghost pcs-btn--icon"
            onClick={() => onZoomChange(Math.min(4, zoom + 0.25))}
            disabled={!canZoomIn}
            aria-label={t('common.zoomIn')}
            title={t('common.zoomIn')}
          >
            <Plus size={14} />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            className="pcs-btn pcs-btn--ghost text-xs"
            onClick={() => onZoomChange(1)}
            disabled={!canZoomOut}
            aria-label={t('objectEditor.fit')}
            title={t('objectEditor.fit')}
          >
            <Maximize2 size={14} />
            <span className="hidden sm:inline">{t('objectEditor.fit')}</span>
          </button>
        </div>
        <p className="text-xs text-[var(--muted)]">{t('objectEditor.frameHint')}</p>
      </div>
      <p className="text-xs text-[var(--muted)]">{t('objectEditor.hotkeysHint')}</p>
    </div>
  );
}
