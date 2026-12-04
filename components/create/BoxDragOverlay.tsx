'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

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
}

const MIN_SIZE = 0.02;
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

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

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
}: BoxDragOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const previewRef = useRef<DragBox | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [preview, setPreview] = useState<DragBox | null>(null);

  const begin = (event: ReactPointerEvent<HTMLElement>, handle: Handle) => {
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
    previewRef.current = rect;
    setPreview(rect);
    setDrag({
      handle,
      startX: event.clientX,
      startY: event.clientY,
      boundsW: bounds.width,
      boundsH: bounds.height,
      startRect: rect,
    });
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (event: PointerEvent) => {
      const dx = (event.clientX - drag.startX) / drag.boundsW;
      const dy = (event.clientY - drag.startY) / drag.boundsH;
      if (Math.abs(dx) > 0.003 || Math.abs(dy) > 0.003) movedRef.current = true;
      const next =
        drag.handle === 'move'
          ? {
              ...drag.startRect,
              x: clamp01(drag.startRect.x + dx),
              y: clamp01(drag.startRect.y + dy),
            }
          : resize(drag.startRect, drag.handle, dx, dy);
      previewRef.current = next;
      setPreview(next);
    };
    const onUp = () => {
      const next = previewRef.current;
      if (!movedRef.current) onSelect?.();
      else if (next) onChange(next);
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
    };
  }, [drag, onChange, onSelect]);

  const box = preview ?? rect;

  return (
    <div
      ref={boxRef}
      className="pointer-events-none absolute inset-0 touch-none select-none"
      style={{ zIndex }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        className={`pointer-events-auto absolute border-2 ${
          active
            ? 'cursor-move border-[#8b5cf6] bg-[#8b5cf6]/5'
            : 'cursor-pointer border-transparent'
        }`}
        style={{
          left: `${box.x * 100}%`,
          top: `${box.y * 100}%`,
          width: `${box.w * 100}%`,
          height: `${box.h * 100}%`,
        }}
        onPointerDown={(event) => begin(event, 'move')}
        onClick={(event) => {
          event.stopPropagation();
          if (!movedRef.current) onSelect?.();
        }}
      >
        {active
          ? HANDLES.map((item) => (
              <span
                key={item.handle}
                role="button"
                tabIndex={-1}
                aria-label={resizeLabel}
                className="pointer-events-auto absolute h-2.5 w-2.5 rounded-sm border border-[#8b5cf6] bg-white shadow-sm"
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
    </div>
  );
}
