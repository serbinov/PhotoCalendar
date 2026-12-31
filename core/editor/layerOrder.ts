import { objectFrameMm } from '@/core/editor/objectRules';
import type { ObjNode } from '@/types';

export type LayerStep = 1 | -1;

function overlaps(a: ObjNode, b: ObjNode): boolean {
  const first = objectFrameMm(a);
  const second = objectFrameMm(b);
  return (
    first.x < second.x + second.w &&
    second.x < first.x + first.w &&
    first.y < second.y + second.h &&
    second.y < first.y + first.h
  );
}

/** Object indexes from the lowest layer to the top one, exactly as the page is drawn. */
export function layerOrder(objects: ObjNode[]): number[] {
  return objects.map((_, index) => index).sort((a, b) => objects[a]!.z - objects[b]!.z || a - b);
}

/**
 * Moves an object over (or under) the nearest object it actually overlaps.
 * Returns new z values, or an empty list when nothing would change on the page.
 */
export function layerMove(
  objects: ObjNode[],
  index: number,
  step: LayerStep,
): Array<{ index: number; z: number }> {
  const node = objects[index];
  if (!node) return [];
  const order = layerOrder(objects);
  const position = order.indexOf(index);
  let target = position + step;
  while (target >= 0 && target < order.length) {
    const other = objects[order[target]!]!;
    if (other.kind !== 'background' && other.visible !== false && overlaps(node, other)) break;
    target += step;
  }
  if (target < 0 || target >= order.length) return [];
  const others = order.filter((item) => item !== index);
  const lower = others[target - 1];
  const upper = others[target];
  if (lower === undefined) return [{ index, z: objects[upper!]!.z - 1 }];
  const lowerZ = objects[lower]!.z;
  if (upper === undefined) return [{ index, z: lowerZ + 1 }];
  const upperZ = objects[upper]!.z;
  if (upperZ > lowerZ) return [{ index, z: (lowerZ + upperZ) / 2 }];
  return [
    { index, z: lowerZ + 0.5 },
    ...others.slice(target).map((item) => ({ index: item, z: objects[item]!.z + 1 })),
  ];
}
