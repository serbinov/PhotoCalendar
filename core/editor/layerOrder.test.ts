import { describe, expect, it } from 'vitest';
import type { ObjNode } from '@/types';
import { createTextNode } from './nodeFactory';
import { layerMove, layerOrder } from './layerOrder';

const node = (x: number, z: number): ObjNode =>
  createTextNode({ text: 'a', z, transform: { x, y: 0, w: 10, h: 10, rotation: 0 } });

const apply = (objects: ObjNode[], moves: Array<{ index: number; z: number }>) =>
  objects.map((item, index) => {
    const move = moves.find((entry) => entry.index === index);
    return move ? { ...item, z: move.z } : item;
  });

describe('layer order', () => {
  it('raises an object above the next one it overlaps, even when z is equal', () => {
    const objects = [node(0, 0), node(5, 0), node(8, 0)];
    const raised = apply(objects, layerMove(objects, 0, 1));
    expect(layerOrder(raised)).toEqual([1, 0, 2]);
    expect(layerOrder(apply(raised, layerMove(raised, 0, 1)))).toEqual([1, 2, 0]);
  });

  it('skips objects that do not overlap', () => {
    const objects = [node(0, 0), node(100, 1), node(5, 2)];
    expect(layerOrder(apply(objects, layerMove(objects, 0, 1)))).toEqual([1, 2, 0]);
  });

  it('lowers an object and keeps the order of the others', () => {
    const objects = [node(0, 0), node(5, 0), node(8, 0)];
    expect(layerOrder(apply(objects, layerMove(objects, 2, -1)))).toEqual([0, 2, 1]);
  });

  it('has nothing to do at the top, at the bottom and next to hidden objects', () => {
    const objects = [node(0, 0), node(5, 1)];
    expect(layerMove(objects, 1, 1)).toEqual([]);
    expect(layerMove(objects, 0, -1)).toEqual([]);
    expect(layerMove([node(0, 0), { ...node(5, 1), visible: false }], 0, 1)).toEqual([]);
  });
});
