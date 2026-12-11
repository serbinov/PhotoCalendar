export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Crop expressed as a centre point inside the image and a zoom factor (1 = largest crop). */
export interface CropView {
  cx: number;
  cy: number;
  zoom: number;
}

export const MAX_CROP_ZOOM = 6;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

/**
 * Aspect (w/h) of the image area that a frame of `frameW`×`frameH` shows when
 * the photo is rotated by `rotationDeg`: the bounding box of the rotated frame.
 */
export function effectiveCropAspect(frameW: number, frameH: number, rotationDeg = 0): number {
  const radians = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const w = Math.max(0.001, frameW * cos + frameH * sin);
  const h = Math.max(0.001, frameW * sin + frameH * cos);
  return w / h;
}

/** Largest crop (normalised to the image) with the requested pixel aspect. */
export function maxCropSize(imageAspect: number, cropAspect: number): { w: number; h: number } {
  const image = Math.max(0.001, imageAspect);
  const crop = Math.max(0.001, cropAspect);
  return crop >= image ? { w: 1, h: image / crop } : { w: crop / image, h: 1 };
}

export function cropFromView(view: CropView, imageAspect: number, cropAspect: number): CropRect {
  const max = maxCropSize(imageAspect, cropAspect);
  const zoom = clamp(view.zoom, 1, MAX_CROP_ZOOM);
  const w = max.w / zoom;
  const h = max.h / zoom;
  const cx = clamp(view.cx, w / 2, 1 - w / 2);
  const cy = clamp(view.cy, h / 2, 1 - h / 2);
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

export function viewFromCrop(
  rect: CropRect | undefined,
  imageAspect: number,
  cropAspect: number,
): CropView {
  if (!rect || rect.w <= 0 || rect.h <= 0) return { cx: 0.5, cy: 0.5, zoom: 1 };
  const max = maxCropSize(imageAspect, cropAspect);
  const zoom = clamp(Math.min(max.w / rect.w, max.h / rect.h), 1, MAX_CROP_ZOOM);
  const view = { cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2, zoom };
  const fitted = cropFromView(view, imageAspect, cropAspect);
  return { cx: fitted.x + fitted.w / 2, cy: fitted.y + fitted.h / 2, zoom };
}

/** Re-shapes a stored crop for a new frame aspect, keeping its centre and zoom. */
export function refitCrop(rect: CropRect, imageAspect: number, cropAspect: number): CropRect {
  return cropFromView(viewFromCrop(rect, imageAspect, cropAspect), imageAspect, cropAspect);
}

/** Moves the crop by a delta given in image-normalised units. */
export function panCrop(
  view: CropView,
  dx: number,
  dy: number,
  imageAspect: number,
  cropAspect: number,
): CropView {
  const moved = cropFromView(
    { ...view, cx: view.cx + dx, cy: view.cy + dy },
    imageAspect,
    cropAspect,
  );
  return { ...view, cx: moved.x + moved.w / 2, cy: moved.y + moved.h / 2 };
}

/** Changes zoom while keeping the crop centre where possible. */
export function zoomCrop(
  view: CropView,
  zoom: number,
  imageAspect: number,
  cropAspect: number,
): CropView {
  const next = clamp(zoom, 1, MAX_CROP_ZOOM);
  const fitted = cropFromView({ ...view, zoom: next }, imageAspect, cropAspect);
  return { cx: fitted.x + fitted.w / 2, cy: fitted.y + fitted.h / 2, zoom: next };
}
