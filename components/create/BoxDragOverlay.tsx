'use client';

import { lockPageScroll as setPageScrollLocked } from '@/lib/pageScroll';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DragBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface DragState {
  handle: Handle;
  startX: number;
  startY: number;
  boundsW: number;
  boundsH: number;
  startScrollY: number;
  startRect: DragBox;
}

export interface BoxDragOverlayProps {
  rect: DragBox;
  active?: boolean;
  zIndex?: number;
  label: string;
  resizeLabel: string;
  onSelect?: () => void;
  onChange: (rect: DragBox) => void;
  /** Shown as a "return to the original spot" button while the block is active. */
  onReset?: () => void;
  resetLabel?: string;
  /** Called once per drag when the block could not follow the pointer because it reached the sheet edge. */
  onBoundary?: () => void;
  /** Only allow moving; resize handles are hidden. */
  moveOnly?: boolean;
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
  resizeLabel,
  onSelect,
  onChange,
  onReset,
  resetLabel,
  onBoundary,
  moveOnly = false,
}: BoxDragOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const boundaryRef = useRef(false);
  const previewRef = useRef<DragBox | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [preview, setPreview] = useState<DragBox | null>(null);
  const handlersRef = useRef({ onChange, onSelect, onBoundary });

  useEffect(() => {
    handlersRef.current = { onChange, onSelect, onBoundary };
  });

  const begin = (event: ReactPointerEvent<HTMLElement>, handle: Handle) => {
    if (moveOnly && handle !== 'move') return;
    if (!active) {
      onSelect?.();
      return;
    }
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
      handle,
      startX: event.clientX,
      startY: event.clientY,
      boundsW: bounds.width,
      boundsH: bounds.height,
      startRect: rect,
      startScrollY: window.scrollY,
    });
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (event: PointerEvent) => {
      event.preventDefault();
      const scrolled = window.scrollY - drag.startScrollY;
      const dx = (event.clientX - drag.startX) / drag.boundsW;
      const dy = (event.clientY - drag.startY + scrolled) / drag.boundsH;
      if (Math.abs(dx) > 0.003 || Math.abs(dy) > 0.003) movedRef.current = true;
      let next: DragBox;
      if (drag.handle === 'move') {
        const wantedX = drag.startRect.x + dx;
        const wantedY = drag.startRect.y + dy;
        const x = clamp01(wantedX, 0, 1 - drag.startRect.w);
        const y = clamp01(wantedY, 0, 1 - drag.startRect.h);
        if (wantedX !== x || wantedY !== y) boundaryRef.current = true;
        next = { ...drag.startRect, x, y };
      } else {
        next = resize(drag.startRect, drag.handle, dx, dy);
      }
      previewRef.current = next;
      setPreview(next);
    };
    const onUp = () => {
      const next = previewRef.current;
      if (!movedRef.current) handlersRef.current.onSelect?.();
      else if (next) {
        handlersRef.current.onChange(next);
        if (boundaryRef.current) handlersRef.current.onBoundary?.();
      }
      previewRef.current = null;
      setPreview(null);
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setPageScrollLocked(false);
    };
  }, [drag]);

  const box = preview ?? rect;

  return (
    <div
      ref={boxRef}
      data-block-overlay
      className="pointer-events-none absolute inset-0 touch-none select-none"
      style={{ zIndex: active ? 50 : zIndex }}
    >
      {active ? null : (
        <div
          role="button"
          aria-label={label}
          onPointerDown={(event) => begin(event, 'move')}
          onClick={(event) => {
            event.stopPropagation();
            if (!movedRef.current) onSelect?.();
          }}
          className="pointer-events-auto absolute cursor-pointer border-2 border-transparent"
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.w * 100}%`,
            height: `${rect.h * 100}%`,
          }}
        />
      )}
      <div
        role={active ? 'button' : undefined}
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
        className={cn(
          'touch-none absolute border-2',
          active
            ? 'pointer-events-auto cursor-move border-[#8b5cf6] bg-[#8b5cf6]/5'
            : 'pointer-events-none border-transparent',
        )}
        style={{
          left: `${box.x * 100}%`,
          top: `${box.y * 100}%`,
          width: `${box.w * 100}%`,
          height: `${box.h * 100}%`,
        }}
      >
        {active && !moveOnly
          ? HANDLES.map((item) => (
              <span
                key={item.handle}
                role="button"
                tabIndex={-1}
                aria-label={resizeLabel}
                className="pcs-handle pointer-events-auto absolute h-2.5 w-2.5 touch-none rounded-sm border border-[#8b5cf6] bg-white shadow-sm"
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
          <div className="flex items-center rounded-full border border-[#8b5cf6] bg-white/95 px-1 py-0.5 shadow-sm">
            <button
              type="button"
              data-testid="block-reset"
              aria-label={resetLabel}
              title={resetLabel}
              onClick={(event) => {
                event.stopPropagation();
                onReset();
              }}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#6d28d9] hover:bg-[#f5f3ff]"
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
