import { describe, expect, it } from 'vitest';
import type { PrintComponent, PrintProfile } from '@/types/print';
import { PRINT_PROFILES, getProfile } from '@/core/print/printProfiles';
import { mmToPt } from '@/lib/units';
import {
  DEFAULT_CROP_GAP_MM,
  DEFAULT_CROP_LENGTH_MM,
  bleedRectMm,
  componentFileName,
  extendIntoBleed,
  cropMarks,
  markMarginMm,
  markSheetMm,
  mmToPtBox,
  prepressBoxes,
  registrationTarget,
  safeRectMm,
  validateForPrint,
} from './prepress';

function everyComponent(): Array<{ profile: PrintProfile; component: PrintComponent }> {
  return PRINT_PROFILES.flatMap((profile) =>
    profile.components.map((component) => ({ profile, component })),
  );
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

describe('prepressBoxes — media = trim + 2×bleed', () => {
  it('holds for every component of every registered profile', () => {
    for (const { profile, component } of everyComponent()) {
      const boxes = prepressBoxes(profile, component);
      expect(boxes.media.w).toBe(round2(component.trimMm.w + profile.bleedMm * 2));
      expect(boxes.media.h).toBe(round2(component.trimMm.h + profile.bleedMm * 2));
      expect(boxes.trim).toEqual(component.trimMm);
      expect(boxes.bleedMm).toBe(profile.bleedMm);
    }
  });

  it('matches the profile math for A3 portrait with 3 mm bleed', () => {
    const profile = getProfile('flip-a3-portrait-wall');
    const component = profile.components.find((c) => c.trimMm.w === 297 && c.trimMm.h === 420);
    expect(component).toBeDefined();
    const boxes = prepressBoxes(profile, component as PrintComponent);
    expect(boxes.media.w).toBe(297 + profile.bleedMm * 2);
    expect(boxes.media.h).toBe(420 + profile.bleedMm * 2);
    expect(boxes.media.w).toBe(297 + 2 * 3);
    expect(boxes.media.h).toBe(420 + 2 * 3);
  });

  it('keeps trim inside the bleed page inside the mark sheet', () => {
    for (const { profile, component } of everyComponent()) {
      const boxes = prepressBoxes(profile, component);
      const sheet = markSheetMm(boxes.media, profile.bleedMm);
      expect(component.trimMm.w).toBeLessThan(boxes.bleed.w);
      expect(component.trimMm.h).toBeLessThan(boxes.bleed.h);
      expect(boxes.bleed.w).toBeLessThan(sheet.w);
      expect(boxes.bleed.h).toBeLessThan(sheet.h);
    }
  });

  it('bleed rect expands the trim on every side', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const component = profile.components[1] as PrintComponent;
    const rect = bleedRectMm(profile, component);
    expect(rect.x).toBe(-profile.bleedMm);
    expect(rect.y).toBe(-profile.bleedMm);
    expect(rect.w).toBe(round2(component.trimMm.w + profile.bleedMm * 2));
    expect(rect.h).toBe(round2(component.trimMm.h + profile.bleedMm * 2));
  });
});

describe('cropMarks — outside bleed, inside sheet', () => {
  it('returns exactly eight segments (4 corners × 2)', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const boxes = prepressBoxes(profile, profile.components[1] as PrintComponent);
    const sheet = markSheetMm(boxes.media, profile.bleedMm);
    expect(cropMarks(sheet, profile.bleedMm)).toHaveLength(8);
  });

  it('keeps every mark inside the sheet and outside the bleed box', () => {
    for (const { profile, component } of everyComponent()) {
      const boxes = prepressBoxes(profile, component);
      const sheet = markSheetMm(boxes.media, profile.bleedMm);
      const margin = markMarginMm(profile.bleedMm);
      const marks = cropMarks(sheet, profile.bleedMm);
      const eps = 1e-6;

      for (const line of marks) {
        for (const [x, y] of [
          [line.x1, line.y1],
          [line.x2, line.y2],
        ] as const) {
          expect(x).toBeGreaterThanOrEqual(-eps);
          expect(y).toBeGreaterThanOrEqual(-eps);
          expect(x).toBeLessThanOrEqual(sheet.w + eps);
          expect(y).toBeLessThanOrEqual(sheet.h + eps);

          const outsideBand =
            x < margin - eps ||
            x > sheet.w - margin + eps ||
            y < margin - eps ||
            y > sheet.h - margin + eps;
          expect(outsideBand).toBe(true);
        }
      }
    }
  });

  it('uses the 3 mm gap and 5 mm length defaults', () => {
    const media = { w: 100, h: 100 };
    const marks = cropMarks(media, 3);
    const vertical = marks[0]!;
    expect(vertical.x1).toBe(DEFAULT_CROP_GAP_MM + DEFAULT_CROP_LENGTH_MM - DEFAULT_CROP_GAP_MM);
    expect(vertical.y2 - vertical.y1).toBe(DEFAULT_CROP_LENGTH_MM);
    expect(DEFAULT_CROP_GAP_MM).toBe(3);
  });

  it('honours custom offset and length', () => {
    const media = { w: 200, h: 200 };
    const marks = cropMarks(media, 3, { offsetMm: 10, lengthMm: 12 });
    const margin = markMarginMm(3, { offsetMm: 10, lengthMm: 12 });
    for (const line of marks) {
      expect(line.x1).toBeGreaterThanOrEqual(0);
      expect(line.y1).toBeGreaterThanOrEqual(0);
    }
    // The marker line sits one offset inside the margin band.
    expect(marks[0]!.x1).toBe(margin - 10);
  });
});

describe('registrationTarget', () => {
  it('returns four mid-edge centers', () => {
    const media = { w: 300, h: 400 };
    const targets = registrationTarget(media);
    expect(targets).toEqual([
      { x: 150, y: 0 },
      { x: 300, y: 200 },
      { x: 150, y: 400 },
      { x: 0, y: 200 },
    ]);
  });
});

describe('safeRectMm — inside trim, wider at the binding edge', () => {
  it('stays inside the trim for every profile', () => {
    for (const { profile, component } of everyComponent()) {
      const rect = safeRectMm(profile, component);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.w).toBeLessThanOrEqual(component.trimMm.w);
      expect(rect.y + rect.h).toBeLessThanOrEqual(component.trimMm.h);
    }
  });

  it('reserves the binding band on the top when bindingSafeMm is present', () => {
    const profile = getProfile('flip-a3-portrait-wall');
    const component = profile.components[1] as PrintComponent;
    const rect = safeRectMm(profile, component);
    const expectedInset = Math.max(profile.safeMm, profile.bindingSafeMm ?? 0);
    expect(rect.y).toBe(expectedInset);
    expect(rect.h).toBe(round2(component.trimMm.h - expectedInset - profile.safeMm));
    expect(profile.bindingSafeMm).toBeGreaterThan(profile.safeMm);
  });

  it('uses only safeMm when the profile has no binding band', () => {
    const profile = getProfile('poster-a3-year');
    const component = profile.components[0] as PrintComponent;
    const rect = safeRectMm(profile, component);
    expect(profile.bindingSafeMm).toBeUndefined();
    expect(rect.x).toBe(profile.safeMm);
    expect(rect.y).toBe(profile.safeMm);
  });
});

describe('mmToPtBox', () => {
  it('converts the media size to points at the origin', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const boxes = prepressBoxes(profile, profile.components[1] as PrintComponent);
    const pt = mmToPtBox(boxes.media);
    expect(pt.x).toBe(0);
    expect(pt.y).toBe(0);
    expect(pt.width).toBeCloseTo(mmToPt(boxes.media.w), 6);
    expect(pt.height).toBeCloseTo(mmToPt(boxes.media.h), 6);
  });
});

describe('componentFileName', () => {
  it('produces a deterministic ASCII name', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const month = profile.components[1] as PrintComponent;
    expect(componentFileName(profile, month, 1)).toBe('flip-a4-portrait-wall__02-month.pdf');
    expect(componentFileName(profile, month, 0)).toBe('flip-a4-portrait-wall__01-month.pdf');
  });

  it('is ASCII-only and unique per profile', () => {
    for (const profile of PRINT_PROFILES) {
      const names = profile.components.map((c, i) => componentFileName(profile, c, i));
      expect(new Set(names).size).toBe(names.length);
      for (const name of names) expect(name).toMatch(/^[A-Za-z0-9._-]+$/);
    }
  });
});

describe('validateForPrint — warnings, never throws', () => {
  it('returns no warnings for a sane profile', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    expect(validateForPrint(profile, profile.components[1] as PrintComponent)).toEqual([]);
  });

  it('flags a zero bleed', () => {
    const base = getProfile('flip-a4-portrait-wall');
    const broken: PrintProfile = { ...base, bleedMm: 0 };
    const warnings = validateForPrint(broken, broken.components[1] as PrintComponent);
    expect(warnings.map((w) => w.code)).toContain('bleed-too-small');
  });

  it('flags an oversized safe zone without throwing', () => {
    const base = getProfile('poster-a3-year');
    const component = base.components[0] as PrintComponent;
    const tooWide: PrintProfile = { ...base, safeMm: component.trimMm.w };
    const warnings = validateForPrint(tooWide, component);
    expect(warnings.map((w) => w.code)).toContain('safe-larger-than-trim');
    expect(() => validateForPrint(tooWide, component)).not.toThrow();
  });

  it('flags an invalid trim size and stops early', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const invalid: PrintComponent = {
      kind: 'month',
      labelKey: 'print.component.month',
      trimMm: { w: 0, h: -10 },
      copies: 1,
    };
    const warnings = validateForPrint(profile, invalid);
    expect(warnings[0]?.code).toBe('invalid-size');
  });
});

describe('extendIntoBleed', () => {
  const trim = { w: 210, h: 297 };

  it('pushes edge-to-edge art into the bleed on every touching side', () => {
    const photo = { x: 0, y: 0, w: 210, h: 160, rotation: 0 };
    expect(extendIntoBleed(photo, trim, 3)).toEqual({ x: -3, y: -3, w: 216, h: 163, rotation: 0 });
    const footer = { x: 0, y: 200, w: 210, h: 97, rotation: 0 };
    expect(extendIntoBleed(footer, trim, 3)).toEqual({
      x: -3,
      y: 200,
      w: 216,
      h: 100,
      rotation: 0,
    });
  });

  it('leaves inner, rotated or bleed-less frames alone', () => {
    const inner = { x: 10, y: 10, w: 50, h: 50, rotation: 0 };
    expect(extendIntoBleed(inner, trim, 3)).toBe(inner);
    const rotated = { x: 0, y: 0, w: 210, h: 100, rotation: 5 };
    expect(extendIntoBleed(rotated, trim, 3)).toBe(rotated);
    const edge = { x: 0, y: 0, w: 210, h: 100, rotation: 0 };
    expect(extendIntoBleed(edge, trim, 0)).toBe(edge);
  });
});
