'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { CalendarLayout } from '@/types/calendar';
import { clamp } from '@/lib/utils';

export interface CalendarRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragHandle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

interface DragState {
  handle: DragHandle;
  startX: number;
  startY: number;
  boundsW: number;
  boundsH: number;
  startRect: CalendarRect;
  baseW: number;
  baseH: number;
  baseCenterX: number;
  baseCenterY: number;
  layout: CalendarLayout;
}

export interface CalendarDragOverlayProps {
  rect: CalendarRect;
  layout: CalendarLayout;
  onChange: (layout: CalendarLayout) => void;
  onSelect?: () => void;
  active?: boolean;
  moveLabel: string;
  resizeLabel: string;
}

const MIN_SIZE = 0.16;

const HANDLES: Array<{ handle: DragHandle; left: string; top: string; cursor: string }> = [
  { handle: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
  { handle: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
  { handle: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
  { handle: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
  { handle: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
  { handle: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
  { handle: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
  { handle: 'w', left: '0%', top: '50%', cursor: 'ew-resize' },
];

export function CalendarDragOverlay({
  rect,
  layout,
  onChange,
  onSelect,
  active = false,
  moveLabel,
  resizeLabel,
}: CalendarDragOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  const beginDrag = (event: ReactPointerEvent<HTMLElement>, handle: DragHandle) => {
    if (!active) {
      onSelect?.();
      return;
    }
    if (event.button !== 0 || layout.fullPage) return;
    const bounds = boxRef.current?.getBoundingClientRect();
    if (!bounds) return;
    event.preventDefault();
    event.stopPropagation();
    movedRef.current = false;

    const baseW = Math.max(0.01, rect.w / Math.max(0.01, layout.scaleX));
    const baseH = Math.max(0.01, rect.h / Math.max(0.01, layout.scaleY));
    setDrag({
      handle,
      startX: event.clientX,
      startY: event.clientY,
      boundsW: bounds.width,
      boundsH: bounds.height,
      startRect: rect,
      baseW,
      baseH,
      baseCenterX: rect.x + rect.w / 2 - layout.offsetX,
      baseCenterY: rect.y + rect.h / 2 - layout.offsetY,
      layout,
    });
  };

  useEffect(() => {
    if (!drag) return;

    const onMove = (event: PointerEvent) => {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 3) {
        movedRef.current = true;
      }
      const dx = (event.clientX - drag.startX) / drag.boundsW;
      const dy = (event.clientY - drag.startY) / drag.boundsH;
      let left = drag.startRect.x;
      let top = drag.startRect.y;
      let right = drag.startRect.x + drag.startRect.w;
      let bottom = drag.startRect.y + drag.startRect.h;
      const { handle } = drag;

      if (handle === 'move') {
        const width = right - left;
        const height = bottom - top;
        left = clamp(left + dx, 0, 1 - width);
        top = clamp(top + dy, 0, 1 - height);
        right = left + width;
        bottom = top + height;
      } else {
        if (handle.includes('w')) left = clamp(left + dx, 0, right - MIN_SIZE);
        if (handle.includes('e')) right = clamp(right + dx, left + MIN_SIZE, 1);
        if (handle.includes('n')) top = clamp(top + dy, 0, bottom - MIN_SIZE);
        if (handle.includes('s')) bottom = clamp(bottom + dy, top + MIN_SIZE, 1);
      }

      const nextW = right - left;
      const nextH = bottom - top;
      const scaleX = clamp(nextW / drag.baseW, 0.4, 1.6);
      const scaleY = clamp(nextH / drag.baseH, 0.4, 1.6);
      const offsetX = clamp(left + nextW / 2 - drag.baseCenterX, -0.35, 0.35);
      const offsetY = clamp(top + nextH / 2 - drag.baseCenterY, -0.35, 0.35);

      onChange({
        ...drag.layout,
        scaleX,
        scaleY,
        offsetX,
        offsetY,
        fullPage: false,
      });
    };

    const onUp = () => {
      if (!movedRef.current) onSelect?.();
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

  return (
    <div ref={boxRef} className="pointer-events-none absolute inset-0 z-10 touch-none select-none">
      <div
        role="button"
        tabIndex={0}
        aria-label={moveLabel}
        className={`pointer-events-auto absolute border-2 ${
          active ? 'cursor-move border-[#ef4444]' : 'cursor-pointer border-transparent'
        }`}
        style={{
          left: `${rect.x * 100}%`,
          top: `${rect.y * 100}%`,
          width: `${rect.w * 100}%`,
          height: `${rect.h * 100}%`,
        }}
        onPointerDown={(event) => beginDrag(event, 'move')}
        onPointerUp={() => {
          if (!movedRef.current) onSelect?.();
        }}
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
                className="pointer-events-auto absolute h-2.5 w-2.5 rounded-sm border border-[#ef4444] bg-white shadow-sm"
                style={{
                  left: item.left,
                  top: item.top,
                  cursor: item.cursor,
                  transform: 'translate(-50%, -50%)',
                }}
                onPointerDown={(event) => beginDrag(event, item.handle)}
                onClick={(event) => event.stopPropagation()}
              />
            ))
          : null}
      </div>
    </div>
  );
}
