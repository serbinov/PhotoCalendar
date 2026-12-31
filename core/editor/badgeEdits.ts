import type { ObjNode, ObjectEdit, ObjectEdits, ObjectTransform } from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import { objectKeyFor } from './objectRules';

const PLATE = 'month-badge-fill';
const TITLE = 'month-badge-text';

function follow(
  before: ObjectTransform,
  after: ObjectTransform,
  child: ObjectTransform,
): ObjectTransform {
  const sx = before.w > 0 ? after.w / before.w : 1;
  const sy = before.h > 0 ? after.h / before.h : 1;
  return {
    x: after.x + (child.x - before.x) * sx,
    y: after.y + (child.y - before.y) * sy,
    w: child.w * sx,
    h: child.h * sy,
    rotation: child.rotation + after.rotation - before.rotation,
  };
}

/** Index of the title that belongs to this plate, -1 when the object is not a month plate. */
export function badgeTitleIndex(objects: ObjNode[], node: ObjNode): number {
  return node.name === PLATE ? objects.findIndex((item) => item.name === TITLE) : -1;
}

/** The month title stays on its plate when the plate is moved, stretched or turned. */
export function badgeTitleEdits(
  objects: ObjNode[],
  node: ObjNode,
  edit: ObjectEdit,
): Array<{ key: string; edit: ObjectEdit }> {
  if (!edit.transform) return [];
  const index = badgeTitleIndex(objects, node);
  const title = objects[index];
  if (!title || title.locked) return [];
  return [
    {
      key: objectKeyFor(title, index, objects),
      edit: { transform: follow(node.transform, edit.transform, title.transform) },
    },
  ];
}

export function isBadgePart(node: ObjNode): boolean {
  return node.name === PLATE || node.name === TITLE;
}

export function isBadgePlate(node: ObjNode): boolean {
  return node.name === PLATE;
}

/** Forgets that the plate or its title was hidden or shown by hand, on every page. */
export function dropBadgeVisibility(edits: ObjectEdits | undefined): ObjectEdits | undefined {
  if (!edits) return edits;
  return Object.fromEntries(
    Object.entries(edits).map(([pageKey, pageEdits]) => [
      pageKey,
      Object.fromEntries(
        Object.entries(pageEdits).flatMap(([key, edit]) => {
          if (!key.includes('@month-badge-') || edit.visible === undefined) return [[key, edit]];
          const rest: ObjectEdit = { ...edit };
          delete rest.visible;
          return Object.keys(rest).length ? [[key, rest]] : [];
        }),
      ),
    ]),
  );
}

/** Older projects could keep a hidden plate shown on a single month; showing it meant all of them. */
export function repairBadgeVisibility(
  edits: ObjectEdits | undefined,
  layout: CalendarLayout,
): { edits: ObjectEdits | undefined; layout: CalendarLayout } {
  const shownByHand = Object.values(edits ?? {}).some((pageEdits) =>
    Object.entries(pageEdits).some(
      ([key, edit]) => key.includes('@month-badge-') && edit.visible === true,
    ),
  );
  return layout.badgeHidden && shownByHand
    ? { edits: dropBadgeVisibility(edits), layout: { ...layout, badgeHidden: false } }
    : { edits, layout };
}

/** Removes single-page overrides of the given fields from objects with this name prefix. */
export function dropPatchFields(
  edits: ObjectEdits | undefined,
  namePrefix: string,
  fields: string[],
): ObjectEdits | undefined {
  if (!edits) return edits;
  let changed = false;
  const next: ObjectEdits = {};
  for (const [pageKey, pageEdits] of Object.entries(edits)) {
    const nextPage: ObjectEdits[string] = {};
    for (const [key, edit] of Object.entries(pageEdits)) {
      const patch = edit.patch as Record<string, unknown> | undefined;
      if (!patch || !key.includes(`@${namePrefix}`) || !fields.some((field) => field in patch)) {
        nextPage[key] = edit;
        continue;
      }
      changed = true;
      const kept = Object.fromEntries(
        Object.entries(patch).filter(([field]) => !fields.includes(field)),
      );
      const rest: ObjectEdit = { ...edit };
      if (Object.keys(kept).length) rest.patch = kept as ObjectEdit['patch'];
      else delete rest.patch;
      if (Object.keys(rest).length) nextPage[key] = rest;
    }
    next[pageKey] = nextPage;
  }
  return changed ? next : edits;
}
