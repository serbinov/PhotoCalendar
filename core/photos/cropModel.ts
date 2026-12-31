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

export interface PixelSize {
  w: number;
  h: number;
}

/**
 * Part of the photo picked with the crop frame: centre normalised to the photo,
 * size in photo pixels measured along the frame, which stays level while the photo turns.
 */
export interface CropWindow {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

function turn(rotationDeg: number) {
  const radians = (rotationDeg * Math.PI) / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

/** Area of the photo behind the window: the bounding box in photo axes. */
export function rectFromWindow(win: CropWindow, image: PixelSize, rotationDeg = 0): CropRect {
  const { cos, sin } = turn(rotationDeg);
  const w = (win.w * Math.abs(cos) + win.h * Math.abs(sin)) / image.w;
  const h = (win.w * Math.abs(sin) + win.h * Math.abs(cos)) / image.h;
  return { x: win.cx - w / 2, y: win.cy - h / 2, w, h };
}

export function windowFromRect(rect: CropRect, image: PixelSize, rotationDeg = 0): CropWindow {
  const { cos, sin } = turn(rotationDeg);
  const c = Math.abs(cos);
  const s = Math.abs(sin);
  const boxW = rect.w * image.w;
  const boxH = rect.h * image.h;
  const det = c * c - s * s;
  const centre = { cx: rect.x + rect.w / 2, cy: rect.y + rect.h / 2 };
  const w = (boxW * c - boxH * s) / det;
  const h = (boxH * c - boxW * s) / det;
  if (Math.abs(det) < 0.2 || w <= 0 || h <= 0) {
    const side = Math.min(boxW, boxH) / (c + s);
    return { ...centre, w: side, h: side };
  }
  return { ...centre, w, h };
}

/** Largest window of the given shape that fits the turned photo. */
export function largestWindow(aspect: number, image: PixelSize, rotationDeg = 0): PixelSize {
  const { cos, sin } = turn(rotationDeg);
  const c = Math.abs(cos);
  const s = Math.abs(sin);
  const shape = Math.max(0.01, aspect);
  const h = Math.min(image.w / (shape * c + s), image.h / (shape * s + c));
  return { w: h * shape, h };
}

/** Keeps the window inside the photo; `aspect` locks its shape. */
export function fitWindow(
  win: CropWindow,
  image: PixelSize,
  rotationDeg = 0,
  aspect?: number,
): CropWindow {
  const shape = aspect ?? win.w / Math.max(0.001, win.h);
  const max = largestWindow(shape, image, rotationDeg);
  const w = clamp(win.w, max.w / MAX_CROP_ZOOM, max.w);
  const sized = { ...win, w, h: w / shape };
  const rect = rectFromWindow(sized, image, rotationDeg);
  return {
    ...sized,
    cx: clamp(win.cx, rect.w / 2, 1 - rect.w / 2),
    cy: clamp(win.cy, rect.h / 2, 1 - rect.h / 2),
  };
}

function shifted(
  win: CropWindow,
  dx: number,
  dy: number,
  image: PixelSize,
  rotationDeg: number,
): CropWindow {
  const { cos, sin } = turn(rotationDeg);
  return {
    ...win,
    cx: win.cx + (dx * cos + dy * sin) / image.w,
    cy: win.cy + (-dx * sin + dy * cos) / image.h,
  };
}

/** Moves the window by a distance in photo pixels measured along the frame. */
export function moveWindow(
  win: CropWindow,
  dx: number,
  dy: number,
  image: PixelSize,
  rotationDeg = 0,
): CropWindow {
  return fitWindow(shifted(win, dx, dy, image, rotationDeg), image, rotationDeg);
}

export interface CropHandle {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

function insideImage(win: CropWindow, image: PixelSize, rotationDeg: number): boolean {
  const rect = rectFromWindow(win, image, rotationDeg);
  const edge = 1e-6;
  return (
    rect.x >= -edge && rect.y >= -edge && rect.x + rect.w <= 1 + edge && rect.y + rect.h <= 1 + edge
  );
}

/** Drags one handle while the opposite side stays where it is. */
export function resizeWindow(
  win: CropWindow,
  handle: CropHandle,
  dx: number,
  dy: number,
  image: PixelSize,
  rotationDeg = 0,
  aspect?: number,
): CropWindow {
  const least = Math.max(1, Math.min(image.w, image.h) / 20);
  const at = (part: number): CropWindow => {
    let w = win.w + handle.x * dx * part;
    let h = win.h + handle.y * dy * part;
    if (aspect) {
      const byWidth = Math.abs(w - win.w) >= Math.abs(h - win.h) * aspect;
      w = Math.max(byWidth ? w : h * aspect, least * Math.max(1, aspect));
      h = w / aspect;
    } else {
      w = Math.max(least, w);
      h = Math.max(least, h);
    }
    return {
      ...shifted(
        win,
        (handle.x * (w - win.w)) / 2,
        (handle.y * (h - win.h)) / 2,
        image,
        rotationDeg,
      ),
      w,
      h,
    };
  };
  const full = at(1);
  if (insideImage(full, image, rotationDeg)) return full;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    if (insideImage(at(middle), image, rotationDeg)) low = middle;
    else high = middle;
  }
  return at(low);
}

/** 1 = the largest window of this shape, bigger = closer. */
export function windowZoom(win: CropWindow, image: PixelSize, rotationDeg = 0): number {
  return largestWindow(win.w / Math.max(0.001, win.h), image, rotationDeg).w / win.w;
}

export function zoomWindow(
  win: CropWindow,
  zoom: number,
  image: PixelSize,
  rotationDeg = 0,
): CropWindow {
  const shape = win.w / Math.max(0.001, win.h);
  const w = largestWindow(shape, image, rotationDeg).w / clamp(zoom, 1, MAX_CROP_ZOOM);
  return fitWindow({ ...win, w, h: w / shape }, image, rotationDeg, shape);
}

/** The same part of the photo after the photo is turned; `aspect` locks the frame shape. */
export function turnCrop(
  rect: CropRect,
  image: PixelSize,
  from: number,
  to: number,
  aspect?: number,
): CropRect {
  const win = windowFromRect(rect, image, from);
  const swapped = !aspect && Math.round((to - from) / 90) % 2 !== 0;
  const next = swapped ? { ...win, w: win.h, h: win.w } : win;
  return rectFromWindow(fitWindow(next, image, to, aspect), image, to);
}
