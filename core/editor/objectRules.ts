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

function clampNode(node: ObjNode, page: PageSizeMm): ObjNode {
  if (node.kind === 'background') return node;
  return { ...node, transform: clampTransformToPage(node.transform, page) };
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
  if (next.kind === 'photo' && next.cropRect && imageAspect && imageAspect > 0) {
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
    const custom = (customObjects?.[key] ?? []).map((node) => clampNode(node, size));
    return { ...page, objects: [...objects, ...custom] };
  });
  return { ...doc, pages };
}
