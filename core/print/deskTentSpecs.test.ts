import { describe, expect, it } from 'vitest';
import { DESK_TENT_RULES, DESK_TENT_SPECS, deskTentSpecById } from './deskTentSpecs';
import { findProfile, mediaSize, profilesByFamily } from './printProfiles';

const EXPECTED = [
  {
    id: 'flip-desk-a5-210x148',
    block: { w: 210, h: 148 },
    front: { w: 210, h: 173 },
    depth: 100,
  },
  {
    id: 'flip-desk-euro-210x99',
    block: { w: 210, h: 99 },
    front: { w: 210, h: 124 },
    depth: 80,
  },
  {
    id: 'flip-desk-a6-148x105',
    block: { w: 148, h: 105 },
    front: { w: 148, h: 130 },
    depth: 80,
  },
  {
    id: 'flip-desk-a4-210x110',
    block: { w: 210, h: 110 },
    front: { w: 210, h: 135 },
    depth: 100,
  },
  {
    id: 'flip-desk-classic-210x120',
    block: { w: 210, h: 120 },
    front: { w: 210, h: 145 },
    depth: 100,
  },
];

describe('desk tent specifications', () => {
  it('keeps the stand rules', () => {
    expect(DESK_TENT_RULES.bleedMm).toBe(3);
    expect(DESK_TENT_RULES.springMm).toBe(15);
    expect(DESK_TENT_RULES.safeMm).toBe(5);
    expect(DESK_TENT_RULES.lipMm).toBe(25);
    expect(DESK_TENT_RULES.sheets).toBe(13);
    expect(DESK_TENT_RULES.backingPaperGsm).toEqual([300, 350]);
    expect(DESK_TENT_RULES.blockPaperGsm).toEqual([130, 170]);
  });

  it('has five distinct formats with a 25 mm lip and stable depth', () => {
    expect(DESK_TENT_SPECS).toHaveLength(5);
    expect(new Set(DESK_TENT_SPECS.map((spec) => spec.id)).size).toBe(5);
    for (const expected of EXPECTED) {
      const spec = deskTentSpecById(expected.id);
      expect(spec).toBeDefined();
      expect(spec!.blockMm).toEqual(expected.block);
      expect(spec!.frontMm).toEqual(expected.front);
      expect(spec!.frontMm.w).toBe(spec!.blockMm.w);
      expect(spec!.frontMm.h).toBe(spec!.blockMm.h + DESK_TENT_RULES.lipMm);
      expect(spec!.depthMm).toBe(expected.depth);
    }
    expect(deskTentSpecById('missing')).toBeUndefined();
  });

  it('matches the classic 210×145 / 210×120 / 100 reference', () => {
    const spec = deskTentSpecById('flip-desk-classic-210x120')!;
    expect(spec.frontMm).toEqual({ w: 210, h: 145 });
    expect(spec.blockMm).toEqual({ w: 210, h: 120 });
    expect(spec.depthMm).toBe(100);
  });
});

describe('desk tent profiles', () => {
  it('applies the stand geometry to every printable product', () => {
    const deskProfiles = profilesByFamily('desk');
    for (const expected of EXPECTED) {
      const profile = findProfile(expected.id);
      expect(profile).toBeDefined();
      if (!profile) continue;

      expect(deskProfiles).toContain(profile);
      expect(profile.deskTentSpecId).toBe(expected.id);
      expect(profile.construction).toBe('desk-tent');
      expect(profile.pageTrimMm).toEqual(expected.block);
      expect(profile.productMm).toEqual({
        w: expected.front.w,
        h: expected.front.h,
        d: expected.depth,
      });
      expect(profile.padAreaMm).toEqual({
        w: expected.block.w,
        h: expected.block.h,
        x: 0,
        y: DESK_TENT_RULES.lipMm,
      });
      expect(profile.safeMm).toBe(DESK_TENT_RULES.safeMm);
      expect(profile.bindingEdgeMm).toBe(DESK_TENT_RULES.springMm);
      expect(profile.bindingSafeMm).toBe(DESK_TENT_RULES.springMm);
      expect(profile.block).toEqual({
        months: 12,
        sided: 1,
        hasCover: true,
        hasFinal: false,
        hasBacking: true,
      });
      expect(mediaSize(profile)).toEqual({
        w: expected.block.w + 6,
        h: expected.block.h + 6,
      });
      const backing = profile.components.find((component) => component.kind === 'backing');
      expect(backing?.trimMm).toEqual(expected.front);
      expect(profile.components.some((component) => component.kind === 'final')).toBe(false);
    }
  });
});
