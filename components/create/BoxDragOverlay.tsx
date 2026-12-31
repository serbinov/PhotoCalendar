'use client';

import { lockPageScroll as setPageScrollLocked } from '@/lib/pageScroll';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resizeRotatedBox } from '@/core/editor/rotatedResize';

export interface DragBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface DragState {
  pointerId: number;
  handle: Handle;
  startX: number;
  startY: number;
  boundsW: number;
  boundsH: number;
  startScrollY: number;
  startRect: DragBox;
  rotation: number;
}

export interface BoxDragOverlayProps {
  rect: DragBox;
  active?: boolean;
  zIndex?: number;
  label: string;
  objectIndex?: number;
  resizeLabel: string;
  onSelect?: () => void;
  onDoubleClick?: () => void;
  onChange: (rect: DragBox) => void;
  /** Shown as a "return to the original spot" button while the block is active. */
  onReset?: () => void;
  resetLabel?: string;
  /** Called once per drag when the block could not follow the pointer because it reached the sheet edge. */
  onBoundary?: () => void;
  /** Only allow moving; resize handles are hidden. */
  moveOnly?: boolean;
  /** Prevent moving and resizing; the object can still be selected. */
  locked?: boolean;
  /** Visual rotation in degrees, matching the object transform. */
  rotation?: number;
  /** Transform origin in percentages of the frame, so rotated text pivots around its layout box centre. */
  rotationOrigin?: { x: number; y: number };
  /** Custom clamp applied to every drag/resize step (e.g. rotated bounding box). */
  clampRect?: (rect: DragBox) => DragBox;
  /** One finger scrolls the zoomed sheet instead of moving this object. */
  touchPans?: boolean;
}

const MIN_SIZE = 0.01;
const HANDLES: Array<{ handle: Handle; left: string; top: string; cursor: string }> = [
  { handle: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
  { handle: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
  { handle: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
  { handle: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
  { handle: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
  { handle: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
  { handle: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
  { handle: 'w', left: '0%', top: '50%', cursor: 'ew-resize' },
];

const EDGE_EPSILON = 1e-6;

const differs = (a: DragBox, b: DragBox) =>
  Math.abs(a.x - b.x) > EDGE_EPSILON ||
  Math.abs(a.y - b.y) > EDGE_EPSILON ||
  Math.abs(a.w - b.w) > EDGE_EPSILON ||
  Math.abs(a.h - b.h) > EDGE_EPSILON;

const clamp01 = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

function resize(rect: DragBox, handle: Handle, dx: number, dy: number): DragBox {
  let { x, y, w, h } = rect;
  if (handle.includes('w')) {
    const next = clamp01(x + dx);
    w = Math.max(MIN_SIZE, w + (x - next));
    x = next;
  }
  if (handle.includes('e')) w = Math.max(MIN_SIZE, clamp01(x + w + dx) - x);
  if (handle.includes('n')) {
    const next = clamp01(y + dy);
    h = Math.max(MIN_SIZE, h + (y - next));
    y = next;
  }
  if (handle.includes('s')) h = Math.max(MIN_SIZE, clamp01(y + h + dy) - y);
  if (x + w > 1) w = 1 - x;
  if (y + h > 1) h = 1 - y;
  return { x, y, w: Math.max(MIN_SIZE, w), h: Math.max(MIN_SIZE, h) };
}

export function BoxDragOverlay({
  rect,
  active = false,
  zIndex = 20,
  label,
  objectIndex,
  resizeLabel,
  onSelect,
  onDoubleClick,
  onChange,
  onReset,
  resetLabel,
  onBoundary,
  moveOnly = false,
  locked = false,
  rotation = 0,
  rotationOrigin,
  clampRect,
  touchPans = false,
}: BoxDragOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const boundaryRef = useRef(false);
  const previewRef = useRef<DragBox | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [preview, setPreview] = useState<DragBox | null>(null);
  const handlersRef = useRef({ onChange, onSelect, onBoundary });
  const [pageSize, setPageSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const element = boxRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const size = entries[0]?.contentRect;
      if (size) setPageSize({ w: size.width, h: size.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const clampRef = useRef(clampRect);

  useEffect(() => {
    handlersRef.current = { onChange, onSelect, onBoundary };
    clampRef.current = clampRect;
  });

  const begin = (event: ReactPointerEvent<HTMLElement>, handle: Handle) => {
    const touch = event.pointerType === 'touch';
    if (touch && !event.isPrimary) return;
    if (touch && (!active || (touchPans && handle === 'move'))) {
      movedRef.current = false;
      return;
    }
    if (moveOnly && handle !== 'move') return;
    if (!active) {
      onSelect?.();
      return;
    }
    if (locked) return;
    if (event.button !== 0) return;
    const bounds = boxRef.current?.getBoundingClientRect();
    if (!bounds) return;
    event.preventDefault();
    event.stopPropagation();
    movedRef.current = false;
    boundaryRef.current = false;
    previewRef.current = rect;
    setPreview(rect);
    setPageScrollLocked(true);
    setDrag({
      pointerId: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      boundsW: bounds.width,
      boundsH: bounds.height,
      startRect: rect,
      startScrollY: window.scrollY,
      rotation,
    });
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      const scrolled = window.scrollY - drag.startScrollY;
      const dx = (event.clientX - drag.startX) / drag.boundsW;
      const dy = (event.clientY - drag.startY + scrolled) / drag.boundsH;
      if (Math.abs(dx) > 0.003 || Math.abs(dy) > 0.003) movedRef.current = true;
      let next: DragBox;
      let atEdge = false;
      const rotated = drag.rotation % 360 !== 0;
      if (drag.handle === 'move') {
        const wantedX = drag.startRect.x + dx;
        const wantedY = drag.startRect.y + dy;
        const x = rotated ? wantedX : clamp01(wantedX, 0, 1 - drag.startRect.w);
        const y = rotated ? wantedY : clamp01(wantedY, 0, 1 - drag.startRect.h);
        atEdge = differs(
          { ...drag.startRect, x: wantedX, y: wantedY },
          { ...drag.startRect, x, y },
        );
        next = { ...drag.startRect, x, y };
      } else if (rotated) {
        next = resizeRotatedBox(
          drag.startRect,
          drag.handle,
          { x: dx * drag.boundsW, y: dy * drag.boundsH },
          { w: drag.boundsW, h: drag.boundsH },
          drag.rotation,
          MIN_SIZE,
        );
      } else {
        next = resize(drag.startRect, drag.handle, dx, dy);
      }
      const clamped = clampRef.current ? clampRef.current(next) : next;
      boundaryRef.current = atEdge || differs(clamped, next);
      next = clamped;
      previewRef.current = next;
      setPreview(next);
    };
    const finish = () => {
      previewRef.current = null;
      setPreview(null);
      setDrag(null);
    };
    const onSecondFinger = (event: PointerEvent) => {
      if (event.pointerId === drag.pointerId) return;
      movedRef.current = true;
      finish();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== drag.pointerId) return;
      const next = previewRef.current;
      if (!movedRef.current) handlersRef.current.onSelect?.();
      else if (next) {
        handlersRef.current.onChange(next);
        if (boundaryRef.current) handlersRef.current.onBoundary?.();
      }
      finish();
    };
    window.addEventListener('pointerdown', onSecondFinger);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointerdown', onSecondFinger);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setPageScrollLocked(false);
    };
  }, [drag]);

  const box = preview ?? rect;
  const compact = pageSize.w > 0 && (box.w * pageSize.w < 64 || box.h * pageSize.h < 36);
  const handles = compact ? HANDLES.filter((item) => item.handle.length === 2) : HANDLES;
  const framePad = active && compact ? 6 : 0;

  return (
    <div
      ref={boxRef}
      data-block-overlay
      className="pointer-events-none absolute inset-0 select-none"
      style={{ zIndex: active ? Math.max(zIndex, 50) : zIndex }}
    >
      {active ? null : (
        <div
          role="button"
          aria-label={label}
          tabIndex={0}
          data-object-index={objectIndex}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            onSelect?.();
          }}
          onPointerDown={(event) => begin(event, 'move')}
          onClick={(event) => {
            event.stopPropagation();
            if (!movedRef.current) onSelect?.();
          }}
          onDoubleClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onDoubleClick?.();
          }}
          className="pointer-events-auto absolute cursor-pointer border-2 border-transparent"
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.w * 100}%`,
            height: `${rect.h * 100}%`,
            transform: rotation ? `rotate(${rotation}deg)` : undefined,
            transformOrigin: rotationOrigin
              ? `${rotationOrigin.x}% ${rotationOrigin.y}%`
              : 'center',
          }}
        />
      )}
      <div
        role={active ? 'button' : undefined}
        data-testid={active ? 'active-frame' : undefined}
        aria-label={active ? label : undefined}
        onPointerDown={active ? (event) => begin(event, 'move') : undefined}
        onClick={
          active
            ? (event) => {
                event.stopPropagation();
                if (!movedRef.current) onSelect?.();
              }
            : undefined
        }
        onDoubleClick={
          active
            ? (event) => {
                event.preventDefault();
                event.stopPropagation();
                onDoubleClick?.();
              }
            : undefined
        }
        className={cn(
          'absolute border-2',
          !touchPans && 'touch-none',
          active
            ? 'pointer-events-auto cursor-move border-[var(--canvas-accent)] outline outline-1 outline-white/90'
            : 'pointer-events-none border-transparent',
        )}
        style={{
          left: `calc(${box.x * 100}% - ${framePad}px)`,
          top: `calc(${box.y * 100}% - ${framePad}px)`,
          width: `calc(${box.w * 100}% + ${framePad * 2}px)`,
          height: `calc(${box.h * 100}% + ${framePad * 2}px)`,
          transform: rotation ? `rotate(${rotation}deg)` : undefined,
          transformOrigin: rotationOrigin ? `${rotationOrigin.x}% ${rotationOrigin.y}%` : 'center',
        }}
      >
        {active && !moveOnly && !locked
          ? handles.map((item) => (
              <span
                key={item.handle}
                role="button"
                tabIndex={-1}
                aria-label={resizeLabel}
                className="pcs-handle pointer-events-auto absolute h-3 w-3 touch-none rounded-full border-2 border-[var(--canvas-accent)] bg-white shadow-sm"
                style={{
                  left: item.left,
                  top: item.top,
                  cursor: item.cursor,
                  transform: 'translate(-50%, -50%)',
                }}
                onPointerDown={(event) => begin(event, item.handle)}
                onClick={(event) => event.stopPropagation()}
              />
            ))
          : null}
      </div>
      {active && onReset ? (
        <div
          className="pointer-events-auto absolute flex flex-col items-start gap-1"
          style={{
            left: `calc(${box.x * 100}%)`,
            top:
              box.y > 0.14
                ? `calc(${box.y * 100}% - 34px)`
                : `calc(${(box.y + box.h) * 100}% + 8px)`,
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center rounded-full border border-[var(--canvas-accent)] bg-white/95 px-1 py-0.5 shadow-sm">
            <button
              type="button"
              data-testid="block-reset"
              aria-label={resetLabel}
              title={resetLabel}
              onClick={(event) => {
                event.stopPropagation();
                onReset();
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold text-[var(--canvas-accent)] hover:bg-black/5"
            >
              <RotateCcw size={11} />
              {resetLabel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
