import { describe, expect, it } from 'vitest';
import {
  MAX_CROP_ZOOM,
  cropFromView,
  effectiveCropAspect,
  maxCropSize,
  panCrop,
  refitCrop,
  viewFromCrop,
  zoomCrop,
  largestWindow,
  moveWindow,
  rectFromWindow,
  resizeWindow,
  windowFromRect,
  windowZoom,
  zoomWindow,
} from './cropModel';

const pixelAspect = (rect: { w: number; h: number }, imageAspect: number) =>
  (rect.w * imageAspect) / rect.h;

describe('crop model', () => {
  it('uses the rotated frame bounding box as crop aspect', () => {
    expect(effectiveCropAspect(200, 100, 0)).toBeCloseTo(2);
    expect(effectiveCropAspect(200, 100, 90)).toBeCloseTo(0.5);
    expect(effectiveCropAspect(100, 100, 45)).toBeCloseTo(1);
  });

  it('finds the largest crop for the frame aspect', () => {
    expect(maxCropSize(1.5, 1.5)).toEqual({ w: 1, h: 1 });
    const wide = maxCropSize(1.5, 3);
    expect(wide.w).toBe(1);
    expect(pixelAspect(wide, 1.5)).toBeCloseTo(3);
    const tall = maxCropSize(1.5, 0.75);
    expect(tall.h).toBe(1);
    expect(pixelAspect(tall, 1.5)).toBeCloseTo(0.75);
  });

  it('keeps the crop inside the image and in the frame aspect', () => {
    const rect = cropFromView({ cx: 0, cy: 1, zoom: 2 }, 1.5, 1);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y + rect.h).toBeCloseTo(1);
    expect(pixelAspect(rect, 1.5)).toBeCloseTo(1);
  });

  it('clamps zoom', () => {
    expect(cropFromView({ cx: 0.5, cy: 0.5, zoom: 0.2 }, 1, 1).w).toBeCloseTo(1);
    expect(cropFromView({ cx: 0.5, cy: 0.5, zoom: 99 }, 1, 1).w).toBeCloseTo(1 / MAX_CROP_ZOOM);
  });

  it('round-trips between view and rect', () => {
    const view = { cx: 0.4, cy: 0.55, zoom: 2.5 };
    const rect = cropFromView(view, 1.5, 0.8);
    const back = viewFromCrop(rect, 1.5, 0.8);
    expect(back.cx).toBeCloseTo(0.4);
    expect(back.cy).toBeCloseTo(0.55);
    expect(back.zoom).toBeCloseTo(2.5);
  });

  it('refits a stale crop to a new frame aspect around the same centre', () => {
    const stale = { x: 0.1, y: 0.2, w: 0.4, h: 0.3 };
    const fitted = refitCrop(stale, 1.5, 2);
    expect(pixelAspect(fitted, 1.5)).toBeCloseTo(2);
    expect(fitted.x + fitted.w / 2).toBeCloseTo(0.3);
    expect(fitted.y + fitted.h / 2).toBeCloseTo(0.35);
  });

  it('pans and stops at the image edge', () => {
    const view = { cx: 0.5, cy: 0.5, zoom: 2 };
    const moved = panCrop(view, 1, 0, 1, 1);
    expect(moved.cx).toBeCloseTo(0.75);
    expect(moved.zoom).toBe(2);
  });

  it('zooms out back inside the image', () => {
    const zoomed = zoomCrop({ cx: 0.9, cy: 0.5, zoom: 4 }, 1, 1, 1);
    expect(zoomed).toEqual({ cx: 0.5, cy: 0.5, zoom: 1 });
  });
});

describe('crop window', () => {
  const image = { w: 3000, h: 2000 };

  it.each([0, 90, -90, 180, 7, -12, 97])('round-trips through the photo area at %s°', (angle) => {
    const win = { cx: 0.5, cy: 0.5, w: 800, h: 500 };
    const back = windowFromRect(rectFromWindow(win, image, angle), image, angle);
    expect(back.w).toBeCloseTo(win.w, 4);
    expect(back.h).toBeCloseTo(win.h, 4);
    expect(back.cx).toBeCloseTo(0.5);
  });

  it('finds the largest window of a shape, also for a turned photo', () => {
    expect(largestWindow(1, image)).toEqual({ w: 2000, h: 2000 });
    const portrait = largestWindow(2 / 3, image, 90);
    expect(portrait.w).toBeCloseTo(2000);
    expect(portrait.h).toBeCloseTo(3000);
  });

  it('keeps the opposite corner in place while a corner is dragged', () => {
    const win = { cx: 0.5, cy: 0.5, w: 1000, h: 1000 };
    const next = resizeWindow(win, { x: 1, y: 1 }, -200, -100, image);
    const before = rectFromWindow(win, image);
    const after = rectFromWindow(next, image);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(next.w).toBeCloseTo(800);
    expect(next.h).toBeCloseTo(900);
  });

  it('keeps the frame shape when it is locked and stops at the photo edge', () => {
    const win = { cx: 0.5, cy: 0.5, w: 900, h: 600 };
    const next = resizeWindow(win, { x: 1, y: 1 }, 9000, 9000, image, 0, 1.5);
    const rect = rectFromWindow(next, image);
    expect(next.w / next.h).toBeCloseTo(1.5);
    expect(rect.x + rect.w).toBeLessThanOrEqual(1.0001);
    expect(rect.y + rect.h).toBeLessThanOrEqual(1.0001);
    expect(rect.x).toBeCloseTo(0.35);
  });

  it('moves along the frame of a turned photo and stays inside', () => {
    const win = { cx: 0.5, cy: 0.5, w: 400, h: 400 };
    const right = moveWindow(win, 300, 0, image, 90);
    expect(right.cx).toBeCloseTo(0.5);
    expect(right.cy).toBeCloseTo(0.5 - 300 / 2000);
    const far = rectFromWindow(moveWindow(win, 99999, 0, image, 0), image);
    expect(far.x + far.w).toBeCloseTo(1);
  });

  it('zooms around the centre between the whole photo and the limit', () => {
    const win = { cx: 0.4, cy: 0.5, w: 1500, h: 1000 };
    expect(windowZoom(win, image)).toBeCloseTo(2);
    expect(windowZoom(zoomWindow(win, 4, image), image)).toBeCloseTo(4);
    expect(zoomWindow(win, 0.1, image).w).toBeCloseTo(3000);
    expect(windowZoom(zoomWindow(win, 99, image), image)).toBeCloseTo(MAX_CROP_ZOOM);
  });
});
