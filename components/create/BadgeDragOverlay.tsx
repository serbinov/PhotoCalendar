'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { CalendarLayout } from '@/types/calendar';
import { clamp } from '@/lib/utils';

export interface BadgeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BadgeDragOverlayProps {
  rect: BadgeRect;
  layout: CalendarLayout;
  onChange: (layout: CalendarLayout) => void;
  onSelect?: () => void;
  active?: boolean;
  label: string;
}

interface DragState {
  startX: number;
  startY: number;
  boundsW: number;
  boundsH: number;
  offsetX: number;
  offsetY: number;
  layout: CalendarLayout;
}

interface DragDelta {
  dx: number;
  dy: number;
}

export function BadgeDragOverlay({
  rect,
  layout,
  onChange,
  onSelect,
  active = false,
  label,
}: BadgeDragOverlayProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const deltaRef = useRef<DragDelta | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [delta, setDelta] = useState<DragDelta | null>(null);

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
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
    deltaRef.current = { dx: 0, dy: 0 };
    setDelta({ dx: 0, dy: 0 });
    setDrag({
      startX: event.clientX,
      startY: event.clientY,
      boundsW: bounds.width,
      boundsH: bounds.height,
      offsetX: layout.badgeOffsetX ?? 0,
      offsetY: layout.badgeOffsetY ?? 0,
      layout,
    });
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (event: PointerEvent) => {
      const rawX = (event.clientX - drag.startX) / drag.boundsW;
      const rawY = (event.clientY - drag.startY) / drag.boundsH;
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 3) {
        movedRef.current = true;
      }
      const next = {
        dx: clamp(rawX, -0.35 - drag.offsetX, 0.35 - drag.offsetX),
        dy: clamp(rawY, -0.35 - drag.offsetY, 0.35 - drag.offsetY),
      };
      deltaRef.current = next;
      setDelta(next);
    };
    const onUp = () => {
      const next = deltaRef.current;
      if (movedRef.current && next) {
        onChange({
          ...drag.layout,
          badgeOffsetX: clamp(drag.offsetX + next.dx, -0.35, 0.35),
          badgeOffsetY: clamp(drag.offsetY + next.dy, -0.35, 0.35),
        });
      } else if (!movedRef.current) {
        onSelect?.();
      }
      deltaRef.current = null;
      setDelta(null);
      setDrag(null);
    };
    const onCancel = () => {
      deltaRef.current = null;
      setDelta(null);
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [drag, onChange, onSelect]);

  const left = rect.x + (delta?.dx ?? 0);
  const top = rect.y + (delta?.dy ?? 0);

  return (
    <div ref={boxRef} className="pointer-events-none absolute inset-0 z-30 touch-none select-none">
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        className={`pointer-events-auto absolute rounded-sm border-2 ${
          active
            ? 'cursor-move border-dashed border-[#8b5cf6] bg-[#8b5cf6]/5'
            : 'cursor-pointer border-transparent'
        }`}
        style={{
          left: `${left * 100}%`,
          top: `${top * 100}%`,
          width: `${rect.w * 100}%`,
          height: `${rect.h * 100}%`,
        }}
        onPointerDown={beginDrag}
        onPointerUp={() => {
          if (!movedRef.current) onSelect?.();
        }}
        onClick={(event) => {
          event.stopPropagation();
          if (!movedRef.current) onSelect?.();
        }}
      />
    </div>
  );
}
