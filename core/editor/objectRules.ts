import { textDisplayFrameMm } from '@/core/editor/textBounds';
import { effectiveCropAspect, refitCrop } from '@/core/photos/cropModel';
import type {
  CustomObjects,
  ObjNode,
  ObjectEdit,
  ObjectEdits,
  ObjectTransform,
  ObjectType,
  Page,
  ProjectDoc,
} from '@/types';

export const OBJECT_MIN_SIZE_MM = 0.1;

export interface PageSizeMm {
  w: number;
  h: number;
}

export function objectType(node: ObjNode): ObjectType {
  if (node.kind === 'photo') return 'photo';
  if (node.kind === 'text') return 'text';
  if (node.kind === 'calendar') return 'calendar';
  if (node.kind === 'table') return 'table';
  if (node.kind === 'decor') return 'shape';
  if (node.kind === 'emoji') return 'emoji';
  return 'other';
}

/** Frame geometry is the object transform: handles always belong to the object itself. */
export function objectFrameMm(node: ObjNode): ObjectTransform {
  return node.transform;
}

export interface RotatedBoundsMm {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Axis-aligned bounds of the rotated object, in page millimetres. */
export function objectBoundsMm(transform: ObjectTransform): RotatedBoundsMm {
  const radians = (transform.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = transform.w * cos + transform.h * sin;
  const height = transform.w * sin + transform.h * cos;
  const centerX = transform.x + transform.w / 2;
  const centerY = transform.y + transform.h / 2;
  return {
    minX: centerX - width / 2,
    minY: centerY - height / 2,
    maxX: centerX + width / 2,
    maxY: centerY + height / 2,
  };
}

export function clampTransformToPage(
  transform: ObjectTransform,
  page: PageSizeMm,
): ObjectTransform {
  const pageW = Math.max(OBJECT_MIN_SIZE_MM, page.w);
  const pageH = Math.max(OBJECT_MIN_SIZE_MM, page.h);
  let w = Math.min(pageW, Math.max(OBJECT_MIN_SIZE_MM, transform.w));
  let h = Math.min(pageH, Math.max(OBJECT_MIN_SIZE_MM, transform.h));

  const radians = (transform.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  let boundsW = w * cos + h * sin;
  let boundsH = w * sin + h * cos;
  if (boundsW > pageW || boundsH > pageH) {
    const scale = Math.min(1, pageW / boundsW, pageH / boundsH);
    w = Math.max(OBJECT_MIN_SIZE_MM, w * scale);
    h = Math.max(OBJECT_MIN_SIZE_MM, h * scale);
    boundsW = w * cos + h * sin;
    boundsH = w * sin + h * cos;
  }

  const centerX = transform.x + transform.w / 2;
  const centerY = transform.y + transform.h / 2;
  const clampedCenterX = Math.min(pageW - boundsW / 2, Math.max(boundsW / 2, centerX));
  const clampedCenterY = Math.min(pageH - boundsH / 2, Math.max(boundsH / 2, centerY));
  return {
    ...transform,
    w,
    h,
    x: clampedCenterX - w / 2,
    y: clampedCenterY - h / 2,
  };
}

/**
 * Text is kept on the page by its visible glyphs: the invisible layout box may
 * stick out, otherwise a short word could not be moved next to the page edge.
 */
export function clampNodeTransform(node: ObjNode, page: PageSizeMm): ObjectTransform {
  const transform = node.transform;
  const clamped = clampTransformToPage(transform, page);
  if (node.kind !== 'text') return clamped;
  const bounds = objectBoundsMm(transform);
  if (bounds.minX >= 0 && bounds.minY >= 0 && bounds.maxX <= page.w && bounds.maxY <= page.h) {
    return clamped;
  }
  const frame = textDisplayFrameMm(node);
  const radians = (transform.rotation * Math.PI) / 180;
  const dx = frame.x + frame.w / 2 - (transform.x + transform.w / 2);
  const dy = frame.y + frame.h / 2 - (transform.y + transform.h / 2);
  const visible = {
    ...frame,
    x:
      transform.x + transform.w / 2 + dx * Math.cos(radians) - dy * Math.sin(radians) - frame.w / 2,
    y:
      transform.y + transform.h / 2 + dx * Math.sin(radians) + dy * Math.cos(radians) - frame.h / 2,
  };
  const inside = clampTransformToPage(visible, page);
  if (Math.abs(inside.w - visible.w) > 0.01 || Math.abs(inside.h - visible.h) > 0.01) {
    return clamped;
  }
  return {
    ...transform,
    x: transform.x + inside.x - visible.x,
    y: transform.y + inside.y - visible.y,
  };
}

function clampNode(node: ObjNode, page: PageSizeMm): ObjNode {
  if (node.kind === 'background') return node;
  return { ...node, transform: clampNodeTransform(node, page) };
}

const NOTE_NAMES = new Set(['month-note', 'month-holiday-note']);
const NOTES_GAP_MM = 1;
const MIN_CALENDAR_HEIGHT_MM = 20;

/** A calendar placed by hand still leaves room for the notes the template puts below it. */
function keepNotesReadable(base: ObjNode[], edited: ObjNode[]): ObjNode[] {
  return edited.map((node, index) => {
    const template = base[index];
    if (!template || node.kind !== 'calendar' || node.transform.rotation % 360 !== 0) return node;
    const templateBottom = template.transform.y + template.transform.h;
    const { x, y, w, h } = node.transform;
    const tops = edited.flatMap((other, otherIndex) => {
      const source = base[otherIndex];
      if (!source || !NOTE_NAMES.has(other.name ?? '') || other.visible === false) return [];
      if (other.cell?.index !== node.cell?.index) return [];
      if (source.transform.y < templateBottom - NOTES_GAP_MM) return [];
      const note = other.transform;
      return note.x < x + w && note.x + note.w > x ? [note.y] : [];
    });
    if (!tops.length) return node;
    const gap = node.cell ? 0 : NOTES_GAP_MM;
    const available = Math.min(...tops) - gap - y;
    const least = Math.min(MIN_CALENDAR_HEIGHT_MM, template.transform.h * 0.5);
    if (h <= available || available < least) return node;
    return { ...node, transform: { ...node.transform, h: available } };
  });
}

export function applyObjectEdit(
  node: ObjNode,
  edit: ObjectEdit,
  pageSize: PageSizeMm,
  imageAspect?: number,
): ObjNode {
  let next = {
    ...node,
    ...(edit.patch ?? {}),
    ...(edit.transform ? { transform: edit.transform } : {}),
    ...(edit.visible !== undefined ? { visible: edit.visible } : {}),
    ...(edit.locked !== undefined ? { locked: edit.locked } : {}),
    ...(edit.opacity !== undefined ? { opacity: edit.opacity } : {}),
    ...(edit.z !== undefined ? { z: edit.z } : {}),
  } as ObjNode;
  if (
    next.kind === 'photo' &&
    next.crop === 'cover' &&
    next.cropRect &&
    imageAspect &&
    imageAspect > 0
  ) {
    next = {
      ...next,
      cropRect: refitCrop(
        next.cropRect,
        imageAspect,
        effectiveCropAspect(next.transform.w, next.transform.h, next.contentRotation ?? 0),
      ),
    };
  }
  return clampNode(next, pageSize);
}

export function normalizePageObjects(page: Page, pageSize: PageSizeMm): Page {
  return { ...page, objects: page.objects.map((node) => clampNode(node, pageSize)) };
}

export function pageKeyForPages(pages: Page[], pageIndex: number): string {
  const page = pages[pageIndex];
  if (!page) return `missing:${pageIndex}`;
  let occurrence = 0;
  for (let index = 0; index < pageIndex; index += 1) {
    const other = pages[index];
    if (other && other.role === page.role && other.month === page.month) occurrence += 1;
  }
  return `${page.role}:${page.month ?? '-'}:${occurrence}`;
}

export function pageKeyFor(doc: ProjectDoc, pageIndex: number): string {
  return pageKeyForPages(doc.pages, pageIndex);
}

export function legacyObjectKeyFor(node: ObjNode, objectIndex: number): string {
  return `${node.kind}:${objectIndex}`;
}

export function objectKeyFor(node: ObjNode, objectIndex: number, objects: ObjNode[]): string {
  const base = node.name ? `${node.kind}@${node.name}` : `${node.kind}#`;
  let occurrence = 0;
  for (let index = 0; index < objectIndex; index += 1) {
    const other = objects[index];
    if (other && other.kind === node.kind && (other.name ?? '') === (node.name ?? '')) {
      occurrence += 1;
    }
  }
  return node.name ? (occurrence ? `${base}#${occurrence}` : base) : `${base}${occurrence}`;
}

export function findObjectByKey(objects: ObjNode[], key: string): number {
  return objects.findIndex((node, index) => objectKeyFor(node, index, objects) === key);
}

export function maxZ(objects: ObjNode[]): number {
  return objects.reduce((max, node) => Math.max(max, node.z), 0);
}

export function minZ(objects: ObjNode[]): number {
  return objects.reduce((min, node) => Math.min(min, node.z), 0);
}

export type PageSizeLookup = (page: Page, pageIndex: number) => PageSizeMm;

/**
 * Applies user edits and custom objects on top of generated template pages.
 * Runs after template generation, so free placement always wins over presets.
 */
export function applyObjectEdits(
  doc: ProjectDoc,
  pageSize: PageSizeMm,
  edits?: ObjectEdits,
  customObjects?: CustomObjects,
  pageSizeFor?: PageSizeLookup,
): ProjectDoc {
  const aspectById = new Map(
    doc.photos.map((photo) => [photo.id, photo.height > 0 ? photo.width / photo.height : 0]),
  );
  const pages = doc.pages.map((page, pageIndex) => {
    const key = pageKeyForPages(doc.pages, pageIndex);
    const size = pageSizeFor?.(page, pageIndex) ?? pageSize;
    const pageEdits = edits?.[key];
    const objects = page.objects.map((object, objectIndex) => {
      const edit =
        pageEdits?.[objectKeyFor(object, objectIndex, page.objects)] ??
        pageEdits?.[legacyObjectKeyFor(object, objectIndex)];
      if (!edit) {
        const photoId = object.kind === 'photo' ? object.photoId : undefined;
        return applyObjectEdit(object, {}, size, photoId ? aspectById.get(photoId) : undefined);
      }
      const patched = edit.patch as { photoId?: string } | undefined;
      const photoId = object.kind === 'photo' ? (patched?.photoId ?? object.photoId) : undefined;
      return applyObjectEdit(object, edit, size, photoId ? aspectById.get(photoId) : undefined);
    });
    const placed = pageEdits ? keepNotesReadable(page.objects, objects) : objects;
    const custom = (customObjects?.[key] ?? []).map((node) => clampNode(node, size));
    return { ...page, objects: [...placed, ...custom] };
  });
  return { ...doc, pages };
}
