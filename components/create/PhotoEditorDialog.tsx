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
import {
  MAX_CROP_ZOOM,
  cropFromView,
  effectiveCropAspect,
  panCrop,
  viewFromCrop,
  zoomCrop,
  type CropRect,
  type CropView,
} from '@/core/photos/cropModel';

export interface PhotoEditValue {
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
const STAGE_PADDING = 36;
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
  const applyRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [edit, setEdit] = useState<PhotoEditValue>(value);
  const [manual, setManual] = useState(Boolean(value.crop));
  const [dragging, setDragging] = useState(false);

  const imageAspect = photo.width && photo.height ? photo.width / photo.height : 1;
  const frameAspect = frameMm.w / Math.max(0.001, frameMm.h);
  const cropAspect = effectiveCropAspect(frameMm.w, frameMm.h, edit.rotation);
  const [view, setView] = useState<CropView>(() =>
    viewFromCrop(
      value.crop ?? startCrop,
      imageAspect,
      effectiveCropAspect(frameMm.w, frameMm.h, value.rotation),
    ),
  );
  const rect = cropFromView(view, imageAspect, cropAspect);
  const ppi = Math.round(
    Math.min(
      ((rect.w * photo.width) / Math.max(1, frameMm.w)) * 25.4,
      ((rect.h * photo.height) / Math.max(1, frameMm.h)) * 25.4,
    ),
  );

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

  const frame = (() => {
    const availW = Math.max(1, stage.w - STAGE_PADDING * 2);
    const availH = Math.max(1, stage.h - STAGE_PADDING * 2);
    const w = Math.min(availW, availH * frameAspect);
    const h = w / frameAspect;
    return { x: (stage.w - w) / 2, y: (stage.h - h) / 2, w, h };
  })();
  const radians = (edit.rotation * Math.PI) / 180;
  const sourceW = rect.w * photo.width;
  const sourceH = rect.h * photo.height;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const scale = Math.max(
    (frame.w * cos + frame.h * sin) / Math.max(1, sourceW),
    (frame.w * sin + frame.h * cos) / Math.max(1, sourceH),
  );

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
      const naturalW = image.naturalWidth || photo.width;
      const naturalH = image.naturalHeight || photo.height;
      const k = scale * (photo.width / Math.max(1, naturalW));
      ctx.save();
      ctx.translate(frame.x + frame.w / 2, frame.y + frame.h / 2);
      ctx.rotate(radians);
      ctx.filter = filterCss(edit);
      ctx.drawImage(
        image,
        -(rect.x * naturalW + (rect.w * naturalW) / 2) * k,
        -(rect.y * naturalH + (rect.h * naturalH) / 2) * k,
        naturalW * k,
        naturalH * k,
      );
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
    if (dragging) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const part of [1 / 3, 2 / 3]) {
        ctx.moveTo(frame.x + frame.w * part, frame.y);
        ctx.lineTo(frame.x + frame.w * part, frame.y + frame.h);
        ctx.moveTo(frame.x, frame.y + frame.h * part);
        ctx.lineTo(frame.x + frame.w, frame.y + frame.h * part);
      }
      ctx.stroke();
    }
    ctx.restore();
  });

  const touchCrop = (next: CropView) => {
    setView(next);
    setManual(true);
  };

  const panByScreen = (dx: number, dy: number) => {
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    const localX = dx * c + dy * s;
    const localY = -dx * s + dy * c;
    touchCrop(
      panCrop(
        view,
        -localX / scale / Math.max(1, photo.width),
        -localY / scale / Math.max(1, photo.height),
        imageAspect,
        cropAspect,
      ),
    );
  };

  const setZoom = (zoom: number) => touchCrop(zoomCrop(view, zoom, imageAspect, cropAspect));

  const setRotation = (rotation: number) => {
    setEdit((current) => ({ ...current, rotation }));
    setManual(true);
  };

  const quarter = quarterOf(edit.rotation);
  const fine = Math.max(-FINE_LIMIT, Math.min(FINE_LIMIT, edit.rotation - quarter));

  const reset = () => {
    setEdit({ rotation: 0, ...DEFAULT_FILTERS });
    setView({ cx: 0.5, cy: 0.5, zoom: 1 });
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
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      panByScreen(move[0], move[1]);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoom(view.zoom * 1.1);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      setZoom(view.zoom / 1.1);
    }
  });

  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const onWheelZoom = useEffectEvent((deltaY: number) => {
    setZoom(view.zoom * Math.exp(-deltaY * 0.0015));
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

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom: view.zoom };
    }
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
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
    panByScreen(next.x - previous.x, next.y - previous.y);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!pointers.current.size) setDragging(false);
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
        className="flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[var(--bg)] shadow-2xl lg:grid lg:h-[min(86vh,760px)] lg:grid-cols-[minmax(0,1fr)_300px]"
      >
        <div className="relative flex min-h-[48vh] flex-col bg-[#14161f] lg:min-h-0">
          <div ref={stageRef} className="relative min-h-0 flex-1">
            <canvas
              ref={canvasRef}
              data-testid="photo-editor-stage"
              aria-label={t('photoEditor.stage')}
              className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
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

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="pcs-btn pcs-btn--icon"
                onClick={() => setZoom(view.zoom / 1.2)}
                aria-label={t('photoEditor.zoomOut')}
                title={t('photoEditor.zoomOut')}
              >
                <Minus size={14} />
              </button>
              <div className="flex-1">
                {slider(
                  t('photoEditor.zoom'),
                  Number(view.zoom.toFixed(2)),
                  1,
                  MAX_CROP_ZOOM,
                  0.01,
                  `${Math.round(view.zoom * 100)}%`,
                  setZoom,
                )}
              </div>
              <button
                type="button"
                className="pcs-btn pcs-btn--icon"
                onClick={() => setZoom(view.zoom * 1.2)}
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
                    'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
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

          <div className="mt-auto space-y-2 border-t border-[var(--border)] pt-3">
            <button type="button" className="pcs-btn w-full text-xs" onClick={reset}>
              <Undo2 size={14} /> {t('photoEditor.reset')}
            </button>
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
