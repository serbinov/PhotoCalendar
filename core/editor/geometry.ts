import { clamp, round } from '@/lib/utils';
import type { ObjectTransform } from '@/types/editor';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GuideLine {
  orientation: 'v' | 'h';
  position: number;
  /** Source of the guide: page edges/center or another object. */
  kind: 'page' | 'object' | 'grid';
}

export const MIN_OBJECT_MM = 2;

export function rectOf(t: ObjectTransform): Rect {
  return { x: t.x, y: t.y, w: t.w, h: t.h };
}

export function rectCenter(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function rectRight(r: Rect): number {
  return r.x + r.w;
}

export function rectBottom(r: Rect): number {
  return r.y + r.h;
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < rectRight(b) && rectRight(a) > b.x && a.y < rectBottom(b) && rectBottom(a) > b.y;
}

export function rectContains(outer: Rect, inner: Rect, epsilon = 0.01): boolean {
  return (
    inner.x >= outer.x - epsilon &&
    inner.y >= outer.y - epsilon &&
    rectRight(inner) <= rectRight(outer) + epsilon &&
    rectBottom(inner) <= rectBottom(outer) + epsilon
  );
}

export function pointInRect(p: Point, r: Rect): boolean {
  return p.x >= r.x && p.x <= rectRight(r) && p.y >= r.y && p.y <= rectBottom(r);
}

export function rotatePoint(p: Point, center: Point, degrees: number): Point {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - center.x;
  const dy = p.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
}

/** Axis-aligned bounding box of a rotated object. */
export function rotatedBounds(t: ObjectTransform): Rect {
  if (!t.rotation) return rectOf(t);
  const center = { x: t.x + t.w / 2, y: t.y + t.h / 2 };
  const corners: Point[] = [
    { x: t.x, y: t.y },
    { x: t.x + t.w, y: t.y },
    { x: t.x + t.w, y: t.y + t.h },
    { x: t.x, y: t.y + t.h },
  ].map((p) => rotatePoint(p, center, t.rotation));
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

export interface SnapTarget {
  rect: Rect;
  /** Object id to exclude from snapping (the dragged one). */
  excludeId?: string;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: GuideLine[];
}

const SNAP_TOLERANCE_MM = 1.5;

/**
 * Snaps a proposed rect to page edges/centers and to other objects' edges/centers.
 * Returns the adjusted top-left plus the guide lines to draw.
 */
export function snapRect(
  proposed: Rect,
  page: { w: number; h: number },
  others: SnapTarget[],
  toleranceMm = SNAP_TOLERANCE_MM,
): SnapResult {
  const proposedCenter = rectCenter(proposed);
  const vCandidates: Array<{ position: number; kind: GuideLine['kind'] }> = [
    { position: 0, kind: 'page' },
    { position: page.w, kind: 'page' },
    { position: page.w / 2, kind: 'page' },
  ];
  const hCandidates: Array<{ position: number; kind: GuideLine['kind'] }> = [
    { position: 0, kind: 'page' },
    { position: page.h, kind: 'page' },
    { position: page.h / 2, kind: 'page' },
  ];
  for (const target of others) {
    const r = target.rect;
    vCandidates.push({ position: r.x, kind: 'object' }, { position: rectRight(r), kind: 'object' }, { position: rectCenter(r).x, kind: 'object' });
    hCandidates.push({ position: r.y, kind: 'object' }, { position: rectBottom(r), kind: 'object' }, { position: rectCenter(r).y, kind: 'object' });
  }

  const myEdgesV = [proposed.x, proposedCenter.x, rectRight(proposed)];
  const myEdgesH = [proposed.y, proposedCenter.y, rectBottom(proposed)];

  let bestX: { delta: number; guide: GuideLine } | null = null;
  let bestY: { delta: number; guide: GuideLine } | null = null;

  for (const candidate of vCandidates) {
    for (const edge of myEdgesV) {
      const delta = candidate.position - edge;
      if (Math.abs(delta) <= toleranceMm && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
        bestX = { delta, guide: { orientation: 'v', position: candidate.position, kind: candidate.kind } };
      }
    }
  }
  for (const candidate of hCandidates) {
    for (const edge of myEdgesH) {
      const delta = candidate.position - edge;
      if (Math.abs(delta) <= toleranceMm && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
        bestY = { delta, guide: { orientation: 'h', position: candidate.position, kind: candidate.kind } };
      }
    }
  }

  const guides: GuideLine[] = [];
  if (bestX) guides.push(bestX.guide);
  if (bestY) guides.push(bestY.guide);

  return {
    x: round(proposed.x + (bestX?.delta ?? 0), 2),
    y: round(proposed.y + (bestY?.delta ?? 0), 2),
    guides,
  };
}

/** Constrains a resize so the object stays at least MIN_OBJECT_MM on both axes. */
export function clampSize(w: number, h: number): { w: number; h: number } {
  return { w: Math.max(MIN_OBJECT_MM, round(w, 2)), h: Math.max(MIN_OBJECT_MM, round(h, 2)) };
}

export function keepAspect(w: number, h: number, aspect: number): { w: number; h: number } {
  if (aspect <= 0) return clampSize(w, h);
  const widthDriven = Math.abs(w / aspect - h) <= Math.abs(h * aspect - w);
  return widthDriven ? clampSize(w, w / aspect) : clampSize(h * aspect, h);
}

export function clampRotation(angle: number): number {
  const normalized = ((angle % 360) + 360) % 360;
  return round(normalized, 1);
}

/** Snap rotation to 15° steps when Shift is held (and to 45° near the diagonals). */
export function snapRotation(angle: number, strong: boolean): number {
  if (!strong) return clampRotation(angle);
  const step = 45;
  return clampRotation(Math.round(angle / step) * step);
}

export function clampToPage(rect: Rect, page: { w: number; h: number }): Rect {
  return {
    x: round(clamp(rect.x, -rect.w * 0.5, page.w - rect.w * 0.5), 2),
    y: round(clamp(rect.y, -rect.h * 0.5, page.h - rect.h * 0.5), 2),
    w: rect.w,
    h: rect.h,
  };
}
