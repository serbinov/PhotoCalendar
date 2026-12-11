import { describe, expect, it } from 'vitest';
import {
  DESK_FLIP_RULES,
  DESK_FLIP_SPECS,
  deskFlipSpecById,
  type DeskFlipSpec,
} from './deskFlipSpecs';

interface ExpectedSpec {
  id: string;
  faceMm: { w: number; h: number };
  backingMm: { w: number; h: number };
  backingMediaMm: { w: number; h: number };
  creasesMm: [number, number, number, number, number];
  bottomHalfMm: number;
  adShortenMm: number;
  adBlockMm: { w: number; h: number };
  adBlockMediaMm: { w: number; h: number };
  adFieldMm: [number, number];
  adSafeMm: [number, number];
}

const EXPECTED: ExpectedSpec[] = [
  {
    id: 'flip-desk-a5-210x148',
    faceMm: { w: 210, h: 148 },
    backingMm: { w: 210, h: 370 },
    backingMediaMm: { w: 216, h: 376 },
    creasesMm: [0, 148, 185, 222, 370],
    bottomHalfMm: 37,
    adShortenMm: 30,
    adBlockMm: { w: 210, h: 118 },
    adBlockMediaMm: { w: 216, h: 124 },
    adFieldMm: [340, 370],
    adSafeMm: [343, 365],
  },
  {
    id: 'flip-desk-euro-210x99',
    faceMm: { w: 210, h: 99 },
    backingMm: { w: 210, h: 268 },
    backingMediaMm: { w: 216, h: 274 },
    creasesMm: [0, 99, 134, 169, 268],
    bottomHalfMm: 35,
    adShortenMm: 25,
    adBlockMm: { w: 210, h: 74 },
    adBlockMediaMm: { w: 216, h: 80 },
    adFieldMm: [243, 268],
    adSafeMm: [246, 263],
  },
  {
    id: 'flip-desk-a6-148x105',
    faceMm: { w: 148, h: 105 },
    backingMm: { w: 148, h: 270 },
    backingMediaMm: { w: 154, h: 276 },
    creasesMm: [0, 105, 135, 165, 270],
    bottomHalfMm: 30,
    adShortenMm: 25,
    adBlockMm: { w: 148, h: 80 },
    adBlockMediaMm: { w: 154, h: 86 },
    adFieldMm: [245, 270],
    adSafeMm: [248, 265],
  },
  {
    id: 'flip-desk-a4-210x110',
    faceMm: { w: 210, h: 110 },
    backingMm: { w: 210, h: 297 },
    backingMediaMm: { w: 216, h: 303 },
    creasesMm: [0, 110, 148.5, 187, 297],
    bottomHalfMm: 38.5,
    adShortenMm: 25,
    adBlockMm: { w: 210, h: 85 },
    adBlockMediaMm: { w: 216, h: 91 },
    adFieldMm: [272, 297],
    adSafeMm: [275, 292],
  },
];

function byId(expected: ExpectedSpec): DeskFlipSpec {
  const spec = deskFlipSpecById(expected.id);
  expect(spec).toBeDefined();
  return spec!;
}

describe('desk flip print shop rules', () => {
  it('keeps the typography requirements for bleed, perforation, safe zone and sag', () => {
    expect(DESK_FLIP_RULES.bleedMm).toBe(3);
    expect(DESK_FLIP_RULES.perforationMm).toBe(15);
    expect(DESK_FLIP_RULES.safeMm).toBe(5);
    expect(DESK_FLIP_RULES.sagMm).toBe(3);
    expect(DESK_FLIP_RULES.blockMarginsMm).toEqual({ top: 15, right: 5, bottom: 5, left: 5 });
    expect(DESK_FLIP_RULES.blockSheets).toEqual({ min: 12, max: 13 });
    expect(DESK_FLIP_RULES.backingPaperGsm).toEqual([300, 350]);
    expect(DESK_FLIP_RULES.blockPaperGsm).toEqual([130, 170]);
    expect(DESK_FLIP_RULES.colorMode).toBe('CMYK');
    expect(DESK_FLIP_RULES.colorProfile).toBe('Coated FOGRA39');
    expect(DESK_FLIP_RULES.rasterDpi).toBe(300);
    expect(DESK_FLIP_RULES.textToOutlines).toBe(true);
  });

  it('stores four unique formats', () => {
    expect(DESK_FLIP_SPECS).toHaveLength(4);
    const ids = DESK_FLIP_SPECS.map((spec) => spec.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(deskFlipSpecById('missing')).toBeUndefined();
  });

  it('keeps the backing cut and crease scheme', () => {
    for (const expected of EXPECTED) {
      const spec = byId(expected);
      expect(spec.faceMm).toEqual(expected.faceMm);
      expect(spec.backing.trimMm).toEqual(expected.backingMm);
      expect(spec.backing.mediaMm).toEqual(expected.backingMediaMm);
      expect(spec.backing.mediaMm).toEqual({
        w: spec.backing.trimMm.w + DESK_FLIP_RULES.bleedMm * 2,
        h: spec.backing.trimMm.h + DESK_FLIP_RULES.bleedMm * 2,
      });
      expect(spec.backing.creasesMm).toEqual(expected.creasesMm);

      const [top, back, fold, front, bottom] = spec.backing.creasesMm;
      expect(top).toBe(0);
      expect(bottom).toBe(spec.backing.trimMm.h);
      expect(back).toBe(spec.faceMm.h);
      expect(front).toBe(spec.backing.trimMm.h - spec.faceMm.h);
      expect(fold - back).toBe(expected.bottomHalfMm);
      expect(front - fold).toBe(expected.bottomHalfMm);
    }
  });

  it('keeps both block variants and the ad field', () => {
    for (const expected of EXPECTED) {
      const spec = byId(expected);
      expect(spec.block.full.trimMm).toEqual(expected.faceMm);
      expect(spec.block.full.mediaMm).toEqual({
        w: expected.faceMm.w + DESK_FLIP_RULES.bleedMm * 2,
        h: expected.faceMm.h + DESK_FLIP_RULES.bleedMm * 2,
      });
      expect(spec.block.withAdField.trimMm).toEqual(expected.adBlockMm);
      expect(spec.block.withAdField.mediaMm).toEqual(expected.adBlockMediaMm);

      expect(spec.adField.shortenMm).toBe(expected.adShortenMm);
      expect([spec.adField.fromMm, spec.adField.toMm]).toEqual(expected.adFieldMm);
      expect([spec.adField.safeFromMm, spec.adField.safeToMm]).toEqual(expected.adSafeMm);
      expect(spec.adField.fromMm).toBe(spec.backing.trimMm.h - spec.adField.shortenMm);
      expect(spec.adField.toMm).toBe(spec.backing.trimMm.h);
      expect(spec.block.withAdField.trimMm.h).toBe(spec.faceMm.h - spec.adField.shortenMm);
    }
  });
});
