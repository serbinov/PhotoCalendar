'use client';

import { Crop, ImageUp, RotateCw } from 'lucide-react';
import type { PhotoNode } from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { PhotoModeControl, type PhotoMode } from './PhotoModeControl';

const BAR = { full: 372, compact: 266, h: 48, gap: 12, edge: 4 };

/** Under the photo when it is small, along its upper edge when it is large. */
export function photoToolbarPlace(
  box: { x: number; y: number; w: number; h: number },
  sheet: { w: number; h: number },
  sideRoom = 0,
): { left: number; top: number; compact: boolean } {
  const compact = sheet.w < BAR.full + BAR.edge * 2;
  const half = (compact ? BAR.compact : BAR.full) / 2 + BAR.edge;
  const centre = (box.x + box.w / 2) * sheet.w;
  const bottom = (box.y + box.h) * sheet.h;
  const below = bottom + BAR.gap;
  const inside = box.h * sheet.h > BAR.h * 4 || below + BAR.h > sheet.h;
  return {
    left: Math.max(half - sideRoom, Math.min(sheet.w + sideRoom - half, centre)),
    top: inside ? Math.max(0, box.y * sheet.h) + BAR.gap * 1.5 : below,
    compact,
  };
}

export function PhotoToolbar({
  node,
  left,
  top,
  compact,
  docked = false,
  onCrop,
  onMode,
  onTurn,
  onReplace,
}: {
  node: PhotoNode;
  left: number;
  top: number;
  compact: boolean;
  /** Keeps the bar at the bottom of the canvas while the sheet is zoomed. */
  docked?: boolean;
  onCrop: () => void;
  onMode: (mode: PhotoMode) => void;
  onTurn: () => void;
  onReplace?: () => void;
}) {
  const { t } = useT();
  const icon =
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text)] hover:bg-[var(--surface-2)]';
  return (
    <div
      data-testid="photo-toolbar"
      role="toolbar"
      aria-label={t('objectEditor.photoTools')}
      className="pcs-arm-late absolute z-[100003] flex w-max -translate-x-1/2 items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-lift)]"
      style={docked ? { left: '50%', bottom: 12 } : { left, top }}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        className={
          compact
            ? icon
            : 'flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 text-[0.8125rem] font-semibold text-[var(--primary-contrast)]'
        }
        aria-label={t('objectEditor.photoCrop')}
        title={t('objectEditor.photoCrop')}
        onClick={onCrop}
      >
        <Crop size={16} />
        {compact ? null : t('objectEditor.photoCrop')}
      </button>
      <PhotoModeControl value={node.crop} onChange={onMode} compact />
      <button
        type="button"
        className={icon}
        aria-label={t('objectEditor.photoTurn')}
        title={t('objectEditor.photoTurn')}
        onClick={onTurn}
      >
        <RotateCw size={16} />
      </button>
      {onReplace ? (
        <button
          type="button"
          className={icon}
          aria-label={t('objectEditor.photoReplace')}
          title={t('objectEditor.photoReplace')}
          onClick={onReplace}
        >
          <ImageUp size={16} />
        </button>
      ) : null}
    </div>
  );
}
