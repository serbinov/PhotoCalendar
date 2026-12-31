import type { ObjNode, ObjectCellRect, ObjectEdit, ObjectTransform } from '@/types';
import { clampTransformToPage } from '@/core/editor/objectRules';

const LOCAL_PATCH_KEYS = new Set([
  'text',
  'runs',
  'photoId',
  'crop',
  'contentRotation',
  'filters',
  'cropRect',
  'cropAuto',
  'panX',
  'panY',
  'zoom',
  'month',
  'events',
  'name',
  'cell',
]);

export function clampTransformToRect(
  transform: ObjectTransform,
  rect: ObjectCellRect,
): ObjectTransform {
  const local = clampTransformToPage(
    { ...transform, x: transform.x - rect.x, y: transform.y - rect.y },
    { w: rect.w, h: rect.h },
  );
  return { ...local, x: local.x + rect.x, y: local.y + rect.y };
}

export function cellCounterparts(objects: ObjNode[], index: number): number[] {
  const node = objects[index];
  const cell = node?.cell;
  if (!node || !cell) return [];
  const result: number[] = [];
  objects.forEach((other, otherIndex) => {
    if (
      otherIndex !== index &&
      other.kind === node.kind &&
      other.cell &&
      other.cell.slot === cell.slot &&
      other.cell.index !== cell.index
    ) {
      result.push(otherIndex);
    }
  });
  return result;
}

function sharedPatch(patch: ObjectEdit['patch']): ObjectEdit['patch'] | undefined {
  if (!patch) return undefined;
  const entries = Object.entries(patch).filter(([key]) => !LOCAL_PATCH_KEYS.has(key));
  return entries.length ? (Object.fromEntries(entries) as ObjectEdit['patch']) : undefined;
}

export function syncedCellEdits(
  objects: ObjNode[],
  index: number,
  edit: ObjectEdit,
): Array<{ index: number; node: ObjNode; edit: ObjectEdit }> {
  const node = objects[index];
  const cell = node?.cell;
  if (!node || !cell) return [];
  const patch = sharedPatch(edit.patch);
  const result: Array<{ index: number; node: ObjNode; edit: ObjectEdit }> = [];
  for (const otherIndex of cellCounterparts(objects, index)) {
    const other = objects[otherIndex];
    if (!other?.cell) continue;
    const next: ObjectEdit = {};
    if (edit.transform) {
      const source = node.transform;
      const target = edit.transform;
      const scaleW = source.w > 0 ? target.w / source.w : 1;
      const scaleH = source.h > 0 ? target.h / source.h : 1;
      next.transform = clampTransformToRect(
        {
          x:
            cell.slot === 'emoji'
              ? other.transform.x + (target.x - source.x)
              : other.cell.x + (target.x - cell.x),
          y: other.cell.y + (target.y - cell.y),
          w: other.transform.w * scaleW,
          h: other.transform.h * scaleH,
          rotation: target.rotation,
        },
        other.cell.bounds,
      );
    }
    if (edit.visible !== undefined) next.visible = edit.visible;
    if (edit.locked !== undefined) next.locked = edit.locked;
    if (edit.opacity !== undefined) next.opacity = edit.opacity;
    if (edit.z !== undefined) next.z = edit.z;
    if (patch) next.patch = patch;
    if (Object.keys(next).length) result.push({ index: otherIndex, node: other, edit: next });
  }
  return result;
}
