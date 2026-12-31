import { describe, expect, it } from 'vitest';
import {
  DESK_TENT_RULES,
  DESK_TENT_SPECS,
  deskTentSpec,
  deskTentSpecById,
  unfoldedStand,
} from './deskTentSpecs';
import { findProfile, getProfile, mediaSize, profilesByFamily } from './printProfiles';

const EXPECTED = [
  { id: 'flip-desk-115x160', block: [115, 160], front: [130, 175], depth: 98, flat: 448 },
  { id: 'flip-desk-a5-210x148', block: [210, 148], front: [225, 163], depth: 91, flat: 417 },
  { id: 'flip-desk-euro-210x99', block: [210, 99], front: [225, 114], depth: 64, flat: 292 },
  { id: 'flip-desk-a6-148x105', block: [148, 105], front: [163, 120], depth: 67, flat: 307 },
  { id: 'flip-desk-a4-210x110', block: [210, 110], front: [225, 125], depth: 70, flat: 320 },
  { id: 'flip-desk-classic-210x120', block: [210, 120], front: [225, 135], depth: 76, flat: 346 },
] as const;

const size = ([w, h]: readonly [number, number]) => ({ w, h });

describe('desk tent specifications', () => {
  it('derives the margins from the print shop reference', () => {
    expect(DESK_TENT_RULES.lipMm).toBe(15);
    expect(DESK_TENT_RULES.sideMm).toBe(7.5);
    expect(DESK_TENT_RULES.depthRatio).toBeCloseTo(0.56, 5);
    expect(DESK_TENT_RULES.bleedMm).toBe(3);
    expect(DESK_TENT_RULES.springMm).toBe(15);
    expect(DESK_TENT_RULES.safeMm).toBe(5);
  });

  it.each(EXPECTED)('keeps the proportions of $id', ({ id, block, front, depth }) => {
    expect(deskTentSpecById(id)).toEqual({
      id,
      blockMm: size(block),
      frontMm: size(front),
      depthMm: depth,
    });
  });

  it('has unique ids', () => {
    expect(new Set(DESK_TENT_SPECS.map((spec) => spec.id)).size).toBe(EXPECTED.length);
    expect(deskTentSpecById('missing')).toBeUndefined();
  });
});

describe('desk tent profiles', () => {
  it.each(EXPECTED)('prints $id as pages plus one flat stand', (expected) => {
    const profile = findProfile(expected.id)!;
    expect(profilesByFamily('desk')).toContain(profile);
    expect(profile.construction).toBe('desk-tent');
    expect(profile.pageTrimMm).toEqual(size(expected.block));
    expect(profile.productMm).toEqual({ ...size(expected.front), d: expected.depth });
    expect(mediaSize(profile)).toEqual({ w: expected.block[0] + 6, h: expected.block[1] + 6 });

    const stand = profile.components.find((component) => component.kind === 'backing')!;
    expect(stand.trimMm).toEqual(size(expected.front));
    expect(unfoldedStand(stand)).toEqual({
      trimMm: { w: expected.front[0], h: expected.flat },
      creasesMm: [expected.front[1], expected.front[1] + expected.depth],
    });
  });

  it('applies the same proportions to a custom size', () => {
    const profile = getProfile('custom-desk-200x140');
    const spec = deskTentSpec(profile.id, { w: 200, h: 140 });
    expect(profile.productMm).toEqual({ w: 215, h: 155, d: 87 });
    expect(spec.depthMm).toBe(87);
  });

  it('leaves ordinary sheets unfolded', () => {
    expect(unfoldedStand(undefined)).toBeUndefined();
    for (const component of getProfile('flip-a4-portrait-wall').components) {
      expect(unfoldedStand(component)).toBeUndefined();
    }
  });
});
