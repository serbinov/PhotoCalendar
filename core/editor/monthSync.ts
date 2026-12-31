import { findObjectByKey, objectKeyFor, pageKeyForPages } from '@/core/editor/objectRules';
import type { ObjNode, ObjectEdit, ObjectEdits, ObjectTransform, Page } from '@/types';

export function isMonthPage(page: Page | undefined): boolean {
  return Boolean(page && (page.role === 'month' || page.role === 'ribbon'));
}

interface MonthTarget {
  pageKey: string;
  node: ObjNode;
}

function monthTargets(
  pages: Page[],
  pageIndex: number,
  objectKey: string,
  kind: ObjNode['kind'],
): MonthTarget[] {
  const source = pages[pageIndex];
  if (!source || !isMonthPage(source)) return [];
  return pages.flatMap((page, index) => {
    if (index === pageIndex || page.role !== source.role) return [];
    const node = page.objects[findObjectByKey(page.objects, objectKey)];
    if (!node || node.kind !== kind) return [];
    return [{ pageKey: pageKeyForPages(pages, index), node }];
  });
}

/** Repeats a move or resize relative to the template, so months with notes keep room for them. */
function placeLike(
  source: ObjectTransform,
  edited: ObjectTransform,
  target: ObjectTransform,
): ObjectTransform {
  return {
    x: edited.x + (target.x - source.x),
    y: edited.y + (target.y - source.y),
    w: source.w > 0 && target.w !== source.w ? (target.w * edited.w) / source.w : edited.w,
    h: source.h > 0 && target.h !== source.h ? (target.h * edited.h) / source.h : edited.h,
    rotation: edited.rotation,
  };
}

const NOTE_NAMES = new Set(['month-note', 'month-holiday-note']);
/** What makes one month differ from another: the month name, its emoji, its own data. */
const OWN_FIELDS = new Set(['text', 'runs', 'name', 'glyph']);

/** Photos and notes belong to their month; every other template object looks the same on all of them. */
export function hasSharedLook(node: ObjNode): boolean {
  return node.kind !== 'photo' && node.kind !== 'background' && !NOTE_NAMES.has(node.name ?? '');
}

function sharedLook(node: ObjNode, edit: ObjectEdit): ObjectEdit {
  if (!hasSharedLook(node)) return edit.locked !== undefined ? { locked: edit.locked } : {};
  const fields = Object.entries(edit.patch ?? {}).filter(([field]) => !OWN_FIELDS.has(field));
  return {
    ...(edit.visible !== undefined ? { visible: edit.visible } : {}),
    ...(edit.locked !== undefined ? { locked: edit.locked } : {}),
    ...(edit.opacity !== undefined ? { opacity: edit.opacity } : {}),
    ...(fields.length ? { patch: Object.fromEntries(fields) as ObjectEdit['patch'] } : {}),
  };
}

/** `pages` are the template pages before any user edits. */
export function syncEditsAcrossMonths(
  edits: ObjectEdits,
  pages: Page[],
  pageIndex: number,
  updates: Array<{ key: string; edit: ObjectEdit }>,
): ObjectEdits {
  const objects = pages[pageIndex]?.objects ?? [];
  const next: ObjectEdits = { ...edits };
  for (const { key, edit } of updates) {
    const source = objects[findObjectByKey(objects, key)];
    if (!source) continue;
    const look = sharedLook(source, edit);
    const fontSizePt = edit.transform
      ? (edit.patch as { fontSizePt?: number } | undefined)?.fontSizePt
      : undefined;
    const patch = { ...(look.patch ?? {}), ...(fontSizePt !== undefined ? { fontSizePt } : {}) };
    if (!edit.transform && edit.z === undefined && !Object.keys(look).length) continue;
    for (const target of monthTargets(pages, pageIndex, key, source.kind)) {
      const pageEdits = next[target.pageKey] ?? {};
      const previous = pageEdits[key] ?? {};
      next[target.pageKey] = {
        ...pageEdits,
        [key]: {
          ...previous,
          ...look,
          ...(edit.transform
            ? { transform: placeLike(source.transform, edit.transform, target.node.transform) }
            : {}),
          ...(edit.z !== undefined ? { z: edit.z } : {}),
          ...(Object.keys(patch).length
            ? { patch: { ...(previous.patch ?? {}), ...patch } as ObjectEdit['patch'] }
            : {}),
        },
      };
    }
  }
  return next;
}

export function withoutPlacement(edit: ObjectEdit): ObjectEdit | null {
  if (!edit.transform && edit.z === undefined) return edit;
  const rest: ObjectEdit = { ...edit };
  delete rest.transform;
  delete rest.z;
  if (rest.patch) {
    const patch = { ...rest.patch } as Record<string, unknown>;
    delete patch.fontSizePt;
    if (Object.keys(patch).length) rest.patch = patch as ObjectEdit['patch'];
    else delete rest.patch;
  }
  return Object.keys(rest).length ? rest : null;
}

/** What stays on a month after a reset made on another one: its own text, photo and notes. */
function withoutShared(node: ObjNode, edit: ObjectEdit): ObjectEdit | null {
  if (!hasSharedLook(node)) return withoutPlacement(edit);
  const own = Object.entries(edit.patch ?? {}).filter(([field]) => OWN_FIELDS.has(field));
  return own.length ? { patch: Object.fromEntries(own) as ObjectEdit['patch'] } : null;
}

export function resetEditsAcrossMonths(
  edits: ObjectEdits,
  pages: Page[],
  pageIndex: number,
  node: ObjNode,
  objectIndex: number,
  placementOnly = false,
): ObjectEdits {
  const key = objectKeyFor(node, objectIndex, pages[pageIndex]?.objects ?? []);
  const next: ObjectEdits = { ...edits };
  for (const target of monthTargets(pages, pageIndex, key, node.kind)) {
    const pageEdits = next[target.pageKey];
    const previous = pageEdits?.[key];
    if (!pageEdits || !previous) continue;
    const nextPage = { ...pageEdits };
    const rest = placementOnly ? withoutPlacement(previous) : withoutShared(target.node, previous);
    if (rest) nextPage[key] = rest;
    else delete nextPage[key];
    next[target.pageKey] = nextPage;
  }
  return next;
}

/** Drops hand placement on the given page roles; texts, photos and colours stay. */
export function dropPlacement(
  edits: ObjectEdits | undefined,
  roles: ReadonlyArray<Page['role']>,
): ObjectEdits | undefined {
  if (!edits || !roles.length) return edits;
  let changed = false;
  const next: ObjectEdits = {};
  for (const [pageKey, pageEdits] of Object.entries(edits)) {
    if (!roles.some((role) => pageKey.startsWith(`${role}:`))) {
      next[pageKey] = pageEdits;
      continue;
    }
    const nextPage: ObjectEdits[string] = {};
    for (const [key, edit] of Object.entries(pageEdits)) {
      const rest = withoutPlacement(edit);
      if (rest !== edit) changed = true;
      if (rest) nextPage[key] = rest;
    }
    next[pageKey] = nextPage;
  }
  return changed ? next : edits;
}
