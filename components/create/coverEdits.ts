import { createTextNode } from '@/core/editor/nodeFactory';
import { getProfile } from '@/core/print/printProfiles';
import type { CoverPhotoSpec, CoverTextSpec, ObjNode, Page, ProjectDoc } from '@/types';

export function coverTextId(name: string | undefined): string | null {
  if (!name) return null;
  if (name === 'cover-year') return 'year';
  if (name === 'cover-caption') return 'caption';
  if (name.startsWith('cover-text:')) return name.slice('cover-text:'.length);
  return null;
}

export function coverTextsFromPage(page: Page, size: { w: number; h: number }): CoverTextSpec[] {
  return page.objects
    .filter(
      (object): object is Extract<ObjNode, { kind: 'text' }> =>
        object.kind === 'text' && coverTextId(object.name) !== null,
    )
    .map((node) => {
      const id = coverTextId(node.name) ?? 'text';
      return {
        id,
        text: node.text,
        x: node.transform.x / size.w,
        y: node.transform.y / size.h,
        w: node.transform.w / size.w,
        h: node.transform.h / size.h,
        fontFamily: node.fontFamily,
        fontSizePt: node.fontSizePt,
        color: node.color,
        bold: Boolean(node.bold),
        italic: Boolean(node.italic),
        underline: Boolean(node.underline),
        ...(node.letterSpacing ? { letterSpacing: node.letterSpacing } : {}),
        textEdited: id !== 'year' && id !== 'caption',
        align: node.align === 'center' || node.align === 'right' ? node.align : 'left',
      };
    });
}

export function applyCoverEdits(
  doc: ProjectDoc,
  texts?: CoverTextSpec[],
  photo?: CoverPhotoSpec,
  options: { year: number; title: string } = { year: 0, title: '' },
): ProjectDoc {
  const page = doc.pages.find((item) => item.role === 'cover');
  if (!page) return doc;
  const size = getProfile(doc.printProfileId).pageTrimMm;
  const specs = texts ?? [];
  const byId = new Map(specs.map((spec) => [spec.id, spec]));
  let objects: ObjNode[] = page.objects.filter(
    (object) =>
      !(
        object.kind === 'text' &&
        object.name?.startsWith('cover-text:') &&
        !byId.has(object.name.slice('cover-text:'.length))
      ),
  );

  for (const id of ['year', 'caption'] as const) {
    const spec = byId.get(id);
    const index = objects.findIndex(
      (object) => object.kind === 'text' && object.name === `cover-${id}`,
    );
    if (index < 0) continue;
    const node = objects[index] as Extract<ObjNode, { kind: 'text' }>;
    const text = spec
      ? spec.textEdited
        ? spec.text
        : id === 'year'
          ? String(options.year)
          : options.title
      : node.text;
    objects = objects.map((object, objectIndex) =>
      objectIndex === index
        ? {
            ...node,
            text,
            fontFamily: spec?.fontFamily ?? node.fontFamily,
            fontSizePt: spec?.fontSizePt ?? node.fontSizePt,
            color: spec?.color ?? node.color,
            bold: spec?.bold ?? node.bold,
            italic: spec?.italic ?? node.italic,
            underline: spec?.underline ?? node.underline,
            ...(spec?.letterSpacing ? { letterSpacing: spec.letterSpacing } : {}),
            align: spec?.align ?? node.align,
            visible: spec?.hidden ? false : true,
            transform: spec
              ? {
                  x: spec.x * size.w,
                  y: spec.y * size.h,
                  w: spec.w * size.w,
                  h: spec.h * size.h,
                  rotation: 0,
                }
              : node.transform,
          }
        : object,
    );
  }

  for (const spec of specs) {
    if (spec.id === 'year' || spec.id === 'caption') continue;
    const node = createTextNode({
      name: 'cover-text:' + spec.id,
      text: spec.text,
      fontFamily: spec.fontFamily,
      fontSizePt: spec.fontSizePt,
      color: spec.color,
      bold: spec.bold,
      italic: spec.italic,
      underline: spec.underline,
      ...(spec.letterSpacing ? { letterSpacing: spec.letterSpacing } : {}),
      align: spec.align,
      verticalAlign: 'middle',
      z: 5,
      transform: {
        x: spec.x * size.w,
        y: spec.y * size.h,
        w: spec.w * size.w,
        h: spec.h * size.h,
        rotation: 0,
      },
    });
    const existing = objects.findIndex((object) => object.name === 'cover-text:' + spec.id);
    if (existing >= 0) objects[existing] = node;
    else objects.push(node);
  }

  if (photo) {
    objects = objects.map((object) =>
      object.kind === 'photo'
        ? {
            ...object,
            transform: {
              ...object.transform,
              x: photo.x * size.w,
              y: photo.y * size.h,
              w: photo.w * size.w,
              h: photo.h * size.h,
            },
          }
        : object,
    );
  }

  return {
    ...doc,
    pages: doc.pages.map((item) => (item === page ? { ...item, objects } : item)),
  };
}
