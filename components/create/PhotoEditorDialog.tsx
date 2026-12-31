'use client';

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Loader2, Minus, Plus, RotateCcw, RotateCw, Undo2, X } from 'lucide-react';
import type { PhotoRef } from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { loadPhotoImage } from '@/lib/photoImages';
import { cn } from '@/lib/utils';
import { drawCroppedPhoto } from '@/core/export/renderPages';
import {
  MAX_CROP_ZOOM,
  fitWindow,
  largestWindow,
  moveWindow,
  rectFromWindow,
  resizeWindow,
  windowFromRect,
  windowZoom,
  zoomWindow,
  type CropHandle,
  type CropRect,
  type CropWindow,
} from '@/core/photos/cropModel';
import { PhotoModeControl, type PhotoMode } from './PhotoModeControl';

export interface PhotoEditValue {
  /** How the picked part is placed in its frame on the page. */
  mode: PhotoMode;
  /** Manual crop inside the image; undefined keeps the automatic crop. */
  crop?: CropRect;
  rotation: number;
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  grayscale: number;
  sepia: number;
  hueRotate: number;
}

export interface PhotoEditorDialogProps {
  photo: PhotoRef;
  /** Frame size on the page, in millimetres. */
  frameMm: { w: number; h: number };
  value: PhotoEditValue;
  /** Crop currently shown on the page, used as the starting point. */
  startCrop?: CropRect;
  onApply: (value: PhotoEditValue) => void;
  onCancel: () => void;
}

const PRINT_PPI = 150;
const STAGE_PADDING = 28;
const PREVIEW_BOX = { w: 264, h: 168 };

const HANDLES: CropHandle[] = [
  { x: -1, y: -1 },
  { x: 0, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: -1, y: 1 },
  { x: -1, y: 0 },
];

const CURSORS: Record<string, string> = {
  '-1-1': 'nwse-resize',
  '11': 'nwse-resize',
  '1-1': 'nesw-resize',
  '-11': 'nesw-resize',
  '0-1': 'ns-resize',
  '01': 'ns-resize',
  '10': 'ew-resize',
  '-10': 'ew-resize',
};
const FINE_LIMIT = 15;

const DEFAULT_FILTERS = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  hueRotate: 0,
};

interface FilterPreset {
  id: string;
  labelKey: string;
  brightness: number;
  contrast: number;
  saturation: number;
  grayscale: number;
  sepia: number;
  hueRotate: number;
}

const PRESETS: FilterPreset[] = [
  {
    id: 'original',
    labelKey: 'photoEditor.presetOriginal',
    brightness: 1,
    contrast: 1,
    saturation: 1,
    grayscale: 0,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'warm',
    labelKey: 'photoEditor.presetWarm',
    brightness: 1.04,
    contrast: 1.02,
    saturation: 1.06,
    grayscale: 0,
    sepia: 0.25,
    hueRotate: 0,
  },
  {
    id: 'film',
    labelKey: 'photoEditor.presetFilm',
    brightness: 0.98,
    contrast: 1.12,
    saturation: 0.88,
    grayscale: 0,
    sepia: 0.35,
    hueRotate: 0,
  },
  {
    id: 'bw',
    labelKey: 'photoEditor.presetBw',
    brightness: 1.02,
    contrast: 1.08,
    saturation: 1,
    grayscale: 1,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'vivid',
    labelKey: 'photoEditor.presetVivid',
    brightness: 1.03,
    contrast: 1.06,
    saturation: 1.3,
    grayscale: 0,
    sepia: 0,
    hueRotate: 0,
  },
  {
    id: 'soft',
    labelKey: 'photoEditor.presetSoft',
    brightness: 1.06,
    contrast: 0.92,
    saturation: 0.95,
    grayscale: 0,
    sepia: 0.08,
    hueRotate: 0,
  },
];

const quarterOf = (rotation: number) => Math.round(rotation / 90) * 90;

function filterCss(value: PhotoEditValue): string {
  return [
    `brightness(${value.brightness})`,
    `contrast(${value.contrast})`,
    `saturate(${value.saturation})`,
    value.blur > 0 ? `blur(${value.blur}px)` : '',
    value.grayscale > 0 ? `grayscale(${value.grayscale})` : '',
    value.sepia > 0 ? `sepia(${value.sepia})` : '',
    value.hueRotate !== 0 ? `hue-rotate(${value.hueRotate}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function PhotoEditorDialog({
  photo,
  frameMm,
  value,
  startCrop,
  onApply,
  onCancel,
}: PhotoEditorDialogProps) {
  const { t } = useT();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const grip = useRef<CropHandle | null>(null);
  const applyRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [edit, setEdit] = useState<PhotoEditValue>(value);
  const [manual, setManual] = useState(Boolean(value.crop));
  const [dragging, setDragging] = useState(false);
  const [freeShape, setFreeShape] = useState(true);

  const imageSize = { w: Math.max(1, photo.width), h: Math.max(1, photo.height) };
  const frameAspect = frameMm.w / Math.max(0.001, frameMm.h);
  const lockedAspect = edit.mode === 'cover' || !freeShape ? frameAspect : undefined;
  const wholeWindow = (mode: PhotoMode, rotation: number): CropWindow => {
    const quarterTurned = Math.abs(Math.round(rotation / 90)) % 2 === 1;
    const photoAspect = quarterTurned ? imageSize.h / imageSize.w : imageSize.w / imageSize.h;
    return {
      cx: 0.5,
      cy: 0.5,
      ...largestWindow(mode === 'cover' ? frameAspect : photoAspect, imageSize, rotation),
    };
  };
  const [win, setWin] = useState<CropWindow>(() => {
    const start = value.crop ?? (value.mode === 'cover' ? startCrop : undefined);
    if (!start) return wholeWindow(value.mode, value.rotation);
    return fitWindow(
      windowFromRect(start, imageSize, value.rotation),
      imageSize,
      value.rotation,
      value.mode === 'cover' ? frameAspect : undefined,
    );
  });
  const rect = rectFromWindow(win, imageSize, edit.rotation);
  const zoomValue = windowZoom(win, imageSize, edit.rotation);
  const perInch = [
    (win.w / Math.max(1, frameMm.w)) * 25.4,
    (win.h / Math.max(1, frameMm.h)) * 25.4,
  ] as const;
  const ppi = Math.round(edit.mode === 'contain' ? Math.max(...perInch) : Math.min(...perInch));

  useEffect(() => {
    let cancelled = false;
    void loadPhotoImage(photo.id)
      .then((loaded) => {
        if (cancelled) return;
        if (loaded) setImage(loaded);
        else setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [photo.id]);

  useEffect(() => {
    const element = stageRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) setStage({ w: Math.round(box.width), h: Math.round(box.height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    applyRef.current?.focus({ preventScroll: true });
  }, []);

  const radians = (edit.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const turnedW = imageSize.w * Math.abs(cos) + imageSize.h * Math.abs(sin);
  const turnedH = imageSize.w * Math.abs(sin) + imageSize.h * Math.abs(cos);
  const scale = Math.max(
    0.0001,
    Math.min(
      Math.max(1, stage.w - STAGE_PADDING * 2) / turnedW,
      Math.max(1, stage.h - STAGE_PADDING * 2) / turnedH,
    ),
  );
  const frame = (() => {
    const localX = (win.cx - 0.5) * imageSize.w;
    const localY = (win.cy - 0.5) * imageSize.h;
    const w = win.w * scale;
    const h = win.h * scale;
    return {
      x: stage.w / 2 + (localX * cos - localY * sin) * scale - w / 2,
      y: stage.h / 2 + (localX * sin + localY * cos) * scale - h / 2,
      w,
      h,
    };
  })();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !stage.w || !stage.h) return;
    const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    canvas.width = Math.round(stage.w * ratio);
    canvas.height = Math.round(stage.h * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, stage.w, stage.h);
    if (image) {
      ctx.save();
      ctx.translate(stage.w / 2, stage.h / 2);
      ctx.rotate(radians);
      ctx.filter = filterCss(edit);
      const w = imageSize.w * scale;
      const h = imageSize.h * scale;
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = 'rgba(10, 12, 20, 0.62)';
    ctx.beginPath();
    ctx.rect(0, 0, stage.w, stage.h);
    ctx.rect(frame.x, frame.y, frame.w, frame.h);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(frame.x, frame.y, frame.w, frame.h);
    ctx.strokeStyle = `rgba(255, 255, 255, ${dragging ? 0.6 : 0.28})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const part of [1 / 3, 2 / 3]) {
      ctx.moveTo(frame.x + frame.w * part, frame.y);
      ctx.lineTo(frame.x + frame.w * part, frame.y + frame.h);
      ctx.moveTo(frame.x, frame.y + frame.h * part);
      ctx.lineTo(frame.x + frame.w, frame.y + frame.h * part);
    }
    ctx.stroke();
    ctx.restore();
  });

  const previewScale = Math.min(PREVIEW_BOX.w / frameMm.w, PREVIEW_BOX.h / frameMm.h);
  const previewW = Math.max(1, frameMm.w * previewScale);
  const previewH = Math.max(1, frameMm.h * previewScale);

  useEffect(() => {
    const canvas = previewRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
    canvas.width = Math.round(previewW * ratio);
    canvas.height = Math.round(previewH * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, previewW, previewH);
    if (!image) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, previewW, previewH);
    ctx.clip();
    ctx.filter = filterCss(edit);
    drawCroppedPhoto(
      ctx,
      image,
      image.naturalWidth || photo.width,
      image.naturalHeight || photo.height,
      previewW,
      previewH,
      { crop: edit.mode, cropRect: rect, contentRotation: edit.rotation },
    );
    ctx.restore();
  });

  const touchWindow = (next: CropWindow) => {
    setWin(next);
    setManual(true);
  };

  const moveByScreen = (dx: number, dy: number) =>
    touchWindow(moveWindow(win, dx / scale, dy / scale, imageSize, edit.rotation));

  const setZoom = (zoom: number) => touchWindow(zoomWindow(win, zoom, imageSize, edit.rotation));

  const setRotation = (rotation: number) => {
    setEdit((current) => ({ ...current, rotation }));
    const turned = Math.round((rotation - edit.rotation) / 90) % 2 !== 0;
    setWin(
      manual
        ? fitWindow(
            turned && !lockedAspect ? { ...win, w: win.h, h: win.w } : win,
            imageSize,
            rotation,
            lockedAspect,
          )
        : wholeWindow(edit.mode, rotation),
    );
    setManual(true);
  };

  const setMode = (mode: PhotoMode) => {
    setEdit((current) => ({ ...current, mode }));
    setFreeShape(true);
    setWin(
      manual
        ? fitWindow(win, imageSize, edit.rotation, mode === 'cover' ? frameAspect : undefined)
        : mode === 'cover' && startCrop && edit.rotation === value.rotation
          ? fitWindow(
              windowFromRect(startCrop, imageSize, edit.rotation),
              imageSize,
              edit.rotation,
              frameAspect,
            )
          : wholeWindow(mode, edit.rotation),
    );
  };

  const setShape = (free: boolean) => {
    setFreeShape(free);
    if (!free) touchWindow(fitWindow(win, imageSize, edit.rotation, frameAspect));
  };

  const quarter = quarterOf(edit.rotation);
  const fine = Math.max(-FINE_LIMIT, Math.min(FINE_LIMIT, edit.rotation - quarter));

  const reset = () => {
    setEdit((current) => ({ mode: current.mode, rotation: 0, ...DEFAULT_FILTERS }));
    setWin(wholeWindow(edit.mode, 0));
    setManual(false);
  };

  const activePreset = PRESETS.find(
    (preset) =>
      Math.abs(edit.brightness - preset.brightness) < 0.01 &&
      Math.abs(edit.contrast - preset.contrast) < 0.01 &&
      Math.abs(edit.saturation - preset.saturation) < 0.01 &&
      Math.abs(edit.grayscale - preset.grayscale) < 0.01 &&
      Math.abs(edit.sepia - preset.sepia) < 0.01 &&
      Math.abs(edit.hueRotate - preset.hueRotate) < 0.01 &&
      edit.blur === 0,
  )?.id;

  const applyPreset = (preset: FilterPreset) => {
    setEdit((current) => ({
      ...current,
      brightness: preset.brightness,
      contrast: preset.contrast,
      saturation: preset.saturation,
      grayscale: preset.grayscale,
      sepia: preset.sepia,
      hueRotate: preset.hueRotate,
      blur: 0,
    }));
  };

  const apply = () => {
    onApply({ ...edit, crop: manual ? rect : undefined });
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
    if (event.key === 'Enter') {
      if (target?.tagName === 'BUTTON') return;
      event.preventDefault();
      apply();
      return;
    }
    const step = event.shiftKey ? 40 : 8;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      moveByScreen(move[0], move[1]);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoom(zoomValue * 1.1);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      setZoom(zoomValue / 1.1);
    }
  });

  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const onWheelZoom = useEffectEvent((deltaY: number) => {
    setZoom(zoomValue * Math.exp(-deltaY * 0.0015));
  });

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      onWheelZoom(event.deltaY);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>, handle: CropHandle | null) => {
    event.preventDefault();
    if (!pointers.current.size) grip.current = handle;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom: zoomValue };
    }
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, next);
    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      setZoom(pinch.current.zoom * (distance / Math.max(1, pinch.current.distance)));
      return;
    }
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    if (grip.current) {
      touchWindow(
        resizeWindow(
          win,
          grip.current,
          dx / scale,
          dy / scale,
          imageSize,
          edit.rotation,
          lockedAspect,
        ),
      );
    } else {
      moveByScreen(dx, dy);
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) {
      grip.current = null;
      setDragging(false);
    }
  };

  const slider = (
    label: string,
    current: number,
    min: number,
    max: number,
    step: number,
    shown: string,
    onChange: (next: number) => void,
  ) => (
    <label className="block">
      <span className="pcs-label">
        <span className="flex items-center justify-between gap-2">
          <span>{label}</span>
          <span className="tabular-nums">{shown}</span>
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={current}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full accent-[var(--primary)]"
      />
    </label>
  );

  return (
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/60 p-2 sm:p-4"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-editor-title"
        className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[var(--bg)] shadow-2xl lg:grid lg:h-[min(86vh,760px)] lg:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="relative flex min-h-[42vh] flex-col bg-[#14161f] lg:min-h-0">
          <div ref={stageRef} className="relative min-h-0 flex-1">
            <canvas
              ref={canvasRef}
              data-testid="photo-editor-stage"
              aria-label={t('photoEditor.stage')}
              className="absolute inset-0 h-full w-full cursor-move touch-none"
              onPointerDown={(event) => onPointerDown(event, null)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
            {image
              ? HANDLES.filter((handle) => !lockedAspect || (handle.x !== 0 && handle.y !== 0)).map(
                  (handle) => (
                    <span
                      key={`${handle.x}${handle.y}`}
                      data-testid={`crop-handle${handle.x}${handle.y}`}
                      className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
                      style={{
                        left: frame.x + (frame.w * (handle.x + 1)) / 2,
                        top: frame.y + (frame.h * (handle.y + 1)) / 2,
                        cursor: CURSORS[`${handle.x}${handle.y}`],
                      }}
                      onPointerDown={(event) => onPointerDown(event, handle)}
                      onPointerMove={onPointerMove}
                      onPointerUp={onPointerUp}
                      onPointerCancel={onPointerUp}
                    >
                      <span className="h-4 w-4 rounded-full border-2 border-[var(--canvas-accent)] bg-white shadow" />
                    </span>
                  ),
                )
              : null}
            {!image ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-white/80">
                {failed ? (
                  t('photoEditor.failed')
                ) : (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    {t('photoEditor.loading')}
                  </>
                )}
              </div>
            ) : null}
          </div>
          <p className="px-4 pb-3 text-center text-xs text-white/70">{t('photoEditor.hint')}</p>
        </div>

        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-start justify-between gap-2">
            <h2 id="photo-editor-title" className="text-base font-bold">
              {t('photoEditor.title')}
            </h2>
            <button
              type="button"
              className="pcs-btn pcs-btn--ghost pcs-btn--icon"
              onClick={onCancel}
              aria-label={t('common.close')}
              title={t('common.close')}
            >
              <X size={16} />
            </button>
          </div>

          <PhotoModeControl value={edit.mode} onChange={setMode} />

          <div className="space-y-2">
            <p className="pcs-label">{t('photoEditor.onSheet')}</p>
            <div className="flex justify-center rounded-[var(--radius-lg)] bg-[var(--surface-3)] p-3">
              <canvas
                ref={previewRef}
                data-testid="photo-editor-preview"
                role="img"
                aria-label={t('photoEditor.onSheet')}
                className="shadow-[var(--shadow)]"
                style={{ width: previewW, height: previewH }}
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            {edit.mode === 'cover' ? null : (
              <div className="flex gap-1.5" role="group" aria-label={t('photoEditor.shape')}>
                {[true, false].map((free) => (
                  <button
                    key={String(free)}
                    type="button"
                    aria-pressed={freeShape === free}
                    onClick={() => setShape(free)}
                    className={cn(
                      'min-h-9 flex-1 rounded-full border px-3 text-xs font-semibold transition',
                      freeShape === free
                        ? 'border-[var(--primary)] text-[var(--primary)]'
                        : 'border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]',
                    )}
                  >
                    {t(free ? 'photoEditor.shapeFree' : 'photoEditor.shapeFrame')}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="pcs-btn pcs-btn--icon"
                onClick={() => setZoom(zoomValue / 1.2)}
                aria-label={t('photoEditor.zoomOut')}
                title={t('photoEditor.zoomOut')}
              >
                <Minus size={14} />
              </button>
              <div className="flex-1">
                {slider(
                  t('photoEditor.zoom'),
                  Number(zoomValue.toFixed(2)),
                  1,
                  MAX_CROP_ZOOM,
                  0.01,
                  `${Math.round(zoomValue * 100)}%`,
                  setZoom,
                )}
              </div>
              <button
                type="button"
                className="pcs-btn pcs-btn--icon"
                onClick={() => setZoom(zoomValue * 1.2)}
                aria-label={t('photoEditor.zoomIn')}
                title={t('photoEditor.zoomIn')}
              >
                <Plus size={14} />
              </button>
            </div>
            <p
              className={
                ppi < PRINT_PPI
                  ? 'text-xs font-semibold text-[var(--danger,#b42318)]'
                  : 'text-xs text-[var(--muted)]'
              }
            >
              {ppi < PRINT_PPI
                ? t('photoEditor.lowQuality', { ppi })
                : t('photoEditor.quality', { ppi })}
            </p>
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <div className="flex gap-2">
              <button
                type="button"
                className="pcs-btn flex-1 whitespace-nowrap text-xs"
                onClick={() => setRotation(edit.rotation - 90)}
                aria-label={t('photoEditor.rotateLeft')}
                title={t('photoEditor.rotateLeft')}
              >
                <RotateCcw size={14} /> −90°
              </button>
              <button
                type="button"
                className="pcs-btn flex-1 whitespace-nowrap text-xs"
                onClick={() => setRotation(edit.rotation + 90)}
                aria-label={t('photoEditor.rotateRight')}
                title={t('photoEditor.rotateRight')}
              >
                <RotateCw size={14} /> +90°
              </button>
            </div>
            {slider(
              t('photoEditor.straighten'),
              Number(fine.toFixed(1)),
              -FINE_LIMIT,
              FINE_LIMIT,
              0.5,
              `${fine.toFixed(1)}°`,
              (next) => setRotation(quarter + next),
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <p className="pcs-label">{t('photoEditor.presets')}</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={activePreset === preset.id}
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    'min-h-8 rounded-full border px-3 text-xs font-semibold transition',
                    activePreset === preset.id
                      ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]',
                  )}
                >
                  {t(preset.labelKey)}
                </button>
              ))}
            </div>
            {slider(
              t('photoEditor.brightness'),
              Math.round(edit.brightness * 100),
              60,
              150,
              1,
              `${Math.round(edit.brightness * 100)}%`,
              (next) => setEdit((current) => ({ ...current, brightness: next / 100 })),
            )}
            {slider(
              t('photoEditor.contrast'),
              Math.round(edit.contrast * 100),
              60,
              150,
              1,
              `${Math.round(edit.contrast * 100)}%`,
              (next) => setEdit((current) => ({ ...current, contrast: next / 100 })),
            )}
            {slider(
              t('photoEditor.saturation'),
              Math.round(edit.saturation * 100),
              0,
              200,
              1,
              `${Math.round(edit.saturation * 100)}%`,
              (next) => setEdit((current) => ({ ...current, saturation: next / 100 })),
            )}
          </div>

          <button type="button" className="pcs-btn w-full text-xs" onClick={reset}>
            <Undo2 size={14} /> {t('photoEditor.reset')}
          </button>

          <div className="sticky -bottom-4 -mx-4 -mb-4 mt-auto border-t border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex gap-2">
              <button type="button" className="pcs-btn flex-1" onClick={onCancel}>
                {t('photoEditor.cancel')}
              </button>
              <button
                ref={applyRef}
                type="button"
                className="pcs-btn pcs-btn--primary flex-1"
                onClick={apply}
              >
                {t('photoEditor.apply')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
