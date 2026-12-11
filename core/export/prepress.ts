import type { PrepressBoxes, PrintComponent, PrintProfile, SizeMm } from '@/types/print';
import { mmToPt } from '@/lib/units';

/**
 * Prepress geometry for a single print component.
 *
 * All values are millimetres (PDF user space is points; conversions happen at
 * the boundary). No DOM / window access — pure math only.
 *
 * Coordinate model
 * ----------------
 * `prepressBoxes` describes the *bleed page*: MediaBox = trim + 2×bleed on both
 * axes. Because a full-bleed page has no margin, crop marks cannot live on it
 * without intruding into the bleed area. Crop marks are therefore drawn on a
 * larger *sheet* produced by {@link markSheetMm}; the sheet is the bleed page
 * grown by {@link markMarginMm} on every side. The four PDF boxes are then:
 *
 *   MediaBox  = sheet            (sheet = bleed page + 2 × mark margin)
 *   BleedBox  = bleed page       (= trim + 2 × bleed)
 *   TrimBox   = trim             (finished size)
 */

/** Gap between the bleed box edge and the start of a crop mark (mm). */
export const DEFAULT_CROP_GAP_MM = 3;
/** Length of a crop-mark line (mm). */
export const DEFAULT_CROP_LENGTH_MM = 5;

export interface LineSegmentMm {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PointMm {
  x: number;
  y: number;
}

export interface RectMm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PtBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CropMarksOptions {
  /** Gap from the bleed box edge to the mark start (mm). Defaults to 3 mm. */
  offsetMm?: number;
  /** Mark line length (mm). Defaults to 5 mm. */
  lengthMm?: number;
}

export type PrintWarningCode =
  | 'invalid-size'
  | 'bleed-too-small'
  | 'bleed-too-large'
  | 'safe-larger-than-trim'
  | 'safe-too-large'
  | 'binding-beyond-trim'
  | 'binding-safe-too-large';

export interface PrintWarning {
  code: PrintWarningCode;
  params: Record<string, number | string>;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function componentTrim(profile: PrintProfile, component?: PrintComponent): SizeMm {
  return component?.trimMm ?? profile.pageTrimMm;
}

/** MediaBox = trim + 2×bleed on both axes. */
function bleedPageSize(profile: PrintProfile, trim: SizeMm): SizeMm {
  return {
    w: round2(trim.w + profile.bleedMm * 2),
    h: round2(trim.h + profile.bleedMm * 2),
  };
}

/**
 * MediaBox / BleedBox / TrimBox sizes for a component.
 * BleedBox equals MediaBox because the bleed page is generated at full bleed.
 */
export function prepressBoxes(profile: PrintProfile, component: PrintComponent): PrepressBoxes {
  const trim: SizeMm = { w: component.trimMm.w, h: component.trimMm.h };
  const media = bleedPageSize(profile, trim);
  return {
    media,
    bleed: { w: media.w, h: media.h },
    trim,
    bleedMm: profile.bleedMm,
  };
}

/** Convert a page size to a PDF box in points, anchored at the origin. */
export function mmToPtBox(size: SizeMm): PtBox {
  return {
    x: 0,
    y: 0,
    width: mmToPt(size.w),
    height: mmToPt(size.h),
  };
}

/**
 * Width of the mark margin added around the bleed page to host crop marks.
 * At least `gap + length` so a mark fits, and at least `bleed + gap` so the
 * mark never starts inside the bleed area.
 */
export function markMarginMm(bleedMm: number, options: CropMarksOptions = {}): number {
  const gap = options.offsetMm ?? DEFAULT_CROP_GAP_MM;
  const length = options.lengthMm ?? DEFAULT_CROP_LENGTH_MM;
  return round2(Math.max(gap + length, Math.max(0, bleedMm) + gap));
}

/** Full sheet size (media box) that can host crop marks around `pageMm`. */
export function markSheetMm(
  pageMm: SizeMm,
  bleedMm: number,
  options: CropMarksOptions = {},
): SizeMm {
  const margin = markMarginMm(bleedMm, options);
  return {
    w: round2(pageMm.w + margin * 2),
    h: round2(pageMm.h + margin * 2),
  };
}

/**
 * Eight crop-mark lines (4 corners × 2) placed in the margin OUTSIDE the bleed
 * box and strictly inside the sheet. The bleed box is the sheet inset by the
 * mark margin; each mark sits `offsetMm` from the bleed box edge and extends
 * `lengthMm` outward toward the sheet edge.
 */
export function cropMarks(
  media: SizeMm,
  bleedMm: number,
  options: CropMarksOptions = {},
): LineSegmentMm[] {
  const gap = options.offsetMm ?? DEFAULT_CROP_GAP_MM;
  const length = options.lengthMm ?? DEFAULT_CROP_LENGTH_MM;
  const margin = markMarginMm(bleedMm, { offsetMm: gap, lengthMm: length });
  const { w, h } = media;

  // Distance from the sheet edge to the mark line (inside the margin band).
  const near = round2(margin - gap);
  const far = round2(margin - gap);
  const x1 = near;
  const y1 = far;
  const x2 = round2(w - near);
  const y2 = round2(h - far);

  const lines: LineSegmentMm[] = [
    // Bottom-left.
    { x1, y1: 0, x2: x1, y2: length },
    { x1: 0, y1, x2: length, y2: y1 },
    // Bottom-right.
    { x1: x2, y1: 0, x2, y2: length },
    { x1: w - length, y1, x2: w, y2: y1 },
    // Top-right.
    { x1: x2, y1: h - length, x2, y2: h },
    { x1: w - length, y1: y2, x2: w, y2 },
    // Top-left.
    { x1, y1: h - length, x2: x1, y2: h },
    { x1: 0, y1: y2, x2: length, y2 },
  ];

  return lines.map((line) => ({
    x1: round2(line.x1),
    y1: round2(line.y1),
    x2: round2(line.x2),
    y2: round2(line.y2),
  }));
}

/** Centers of four registration targets at the midpoints of the page edges (mm). */
export function registrationTarget(media: SizeMm): PointMm[] {
  const { w, h } = media;
  return [
    { x: round2(w / 2), y: 0 },
    { x: round2(w), y: round2(h / 2) },
    { x: round2(w / 2), y: round2(h) },
    { x: 0, y: round2(h / 2) },
  ];
}

/** Trim expanded by the bleed on every side, in trim coordinates (may be negative). */
export function bleedRectMm(profile: PrintProfile, component?: PrintComponent): RectMm {
  const trim = componentTrim(profile, component);
  const bleed = profile.bleedMm;
  return {
    x: round2(-bleed),
    y: round2(-bleed),
    w: round2(trim.w + bleed * 2),
    h: round2(trim.h + bleed * 2),
  };
}

/**
 * Safe zone inside the trim, in trim coordinates (origin at the trim corner).
 * Honours `safeMm` and, when present, a wider reserved band at the binding
 * edge — the top side by convention (`bindingSafeMm`).
 */
export function safeRectMm(profile: PrintProfile, component?: PrintComponent): RectMm {
  const trim = componentTrim(profile, component);
  const safe = Math.min(profile.safeMm, trim.w / 2, trim.h / 2);
  const topInset = Math.max(safe, profile.bindingSafeMm ?? 0);

  const w = Math.max(0, trim.w - safe * 2);
  const h = Math.max(0, trim.h - topInset - safe);

  return {
    x: round2(Math.min(safe, trim.w)),
    y: round2(Math.min(topInset, trim.h)),
    w: round2(w),
    h: round2(h),
  };
}

/** Deterministic ASCII file name for a component page, e.g. `flip-a4-portrait-wall__01-month.pdf`. */
export function componentFileName(
  profile: PrintProfile,
  component: PrintComponent,
  index: number,
): string {
  const base = asciiSlug(profile.id) || 'profile';
  const kind = asciiSlug(component.kind) || 'page';
  const seq = String(Math.max(0, Math.trunc(index)) + 1).padStart(2, '0');
  return `${base}__${seq}-${kind}.pdf`;
}

/** Strip diacritics and any non-ASCII characters, collapsing separators to `-`. */
function asciiSlug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

/** Collect human-readable English print warnings; never throws. */
export function validateForPrint(profile: PrintProfile, component: PrintComponent): PrintWarning[] {
  const warnings: PrintWarning[] = [];
  const trim = component.trimMm;

  if (!isPositiveFinite(trim.w) || !isPositiveFinite(trim.h)) {
    warnings.push({ code: 'invalid-size', params: { w: trim.w, h: trim.h } });
    return warnings;
  }

  if (!(profile.bleedMm > 0)) {
    warnings.push({ code: 'bleed-too-small', params: { bleedMm: profile.bleedMm } });
  } else if (profile.bleedMm > 10) {
    warnings.push({ code: 'bleed-too-large', params: { bleedMm: profile.bleedMm } });
  }

  const minTrim = Math.min(trim.w, trim.h);
  if (profile.safeMm >= minTrim) {
    warnings.push({
      code: 'safe-larger-than-trim',
      params: { safeMm: profile.safeMm, trim: minTrim },
    });
  } else if (profile.safeMm > minTrim / 2) {
    warnings.push({
      code: 'safe-too-large',
      params: { safeMm: profile.safeMm, trim: minTrim },
    });
  }

  if (profile.bindingEdgeMm !== undefined && profile.bindingEdgeMm >= trim.h) {
    warnings.push({
      code: 'binding-beyond-trim',
      params: { bindingEdgeMm: profile.bindingEdgeMm, trimH: trim.h },
    });
  }

  if (profile.bindingSafeMm !== undefined && profile.bindingSafeMm * 2 >= trim.h) {
    warnings.push({
      code: 'binding-safe-too-large',
      params: { bindingSafeMm: profile.bindingSafeMm, trimH: trim.h },
    });
  }

  return warnings;
}

export interface FrameMm {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

const EDGE_TOLERANCE_MM = 0.5;

/**
 * Extends a frame that touches the trim edge into the bleed on that side, so
 * edge-to-edge art leaves no background sliver after cutting.
 */
export function extendIntoBleed<T extends FrameMm>(frame: T, trim: SizeMm, bleedMm: number): T {
  if (bleedMm <= 0 || frame.rotation % 360 !== 0) return frame;
  const left = frame.x <= EDGE_TOLERANCE_MM;
  const top = frame.y <= EDGE_TOLERANCE_MM;
  const right = frame.x + frame.w >= trim.w - EDGE_TOLERANCE_MM;
  const bottom = frame.y + frame.h >= trim.h - EDGE_TOLERANCE_MM;
  if (!left && !top && !right && !bottom) return frame;
  const x = left ? -bleedMm : frame.x;
  const y = top ? -bleedMm : frame.y;
  const endX = right ? trim.w + bleedMm : frame.x + frame.w;
  const endY = bottom ? trim.h + bleedMm : frame.y + frame.h;
  return { ...frame, x, y, w: endX - x, h: endY - y };
}
