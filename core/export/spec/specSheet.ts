import type { Page, PhotoNode, ProjectDoc } from '@/types';
import type { PrintComponent, PrintProfile, SizeMm } from '@/types/print';
import { largestWindow, windowFromRect } from '@/core/photos/cropModel';
import { DEFAULT_MAX_EDGE_PX } from '@/core/photos/photoManager';
import { DESK_TENT_RULES, unfoldedStand } from '@/core/print/deskTentSpecs';
import { targetBleedMm, targetColor, type PrintTarget } from '@/core/print/printShops';
import { monthNameCapitalized } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import { mmToPx } from '@/lib/units';
import { componentForPage } from '../exportDocument';
import { safeRectMm, type RectMm } from '../prepress';
import { effectiveDpi, MAX_MEGAPIXELS } from '../renderPages';

export type Translate = (key: string, params?: Record<string, string | number>) => string;

export interface SpecRow {
  label: string;
  value: string;
}

export interface SpecSection {
  title: string;
  rows: SpecRow[];
}

/** One size of sheet: every page of the file with this size shares the drawing. */
export interface SpecSheet {
  title: string;
  trimMm: SizeMm;
  bleedMm: number;
  safeMm: number;
  /** Strip under the spring, 0 when nothing is bound. */
  bindingMm: number;
  safeRects: RectMm[];
  bindingRects: RectMm[];
  creasesMm: number[];
  /** Heights of the stand panels from top to bottom. */
  panels: { label: string; heightMm: number }[];
  /** Where the block of pages lies on the front of the stand. */
  blockRect?: RectMm;
  /** Side view of the assembled stand. */
  standMm?: { faceMm: number; depthMm: number };
}

export interface SpecPage {
  number: number;
  name: string;
  trimMm: SizeMm;
  bleedMm: number;
  creasesMm: number[];
  /** Lowest resolution among the photos of the page. */
  photoDpi?: number;
}

export interface Spec {
  title: string;
  subtitle: string;
  sections: SpecSection[];
  sheets: SpecSheet[];
  pages: SpecPage[];
}

export interface SpecInput {
  doc: ProjectDoc;
  profile: PrintProfile;
  target: PrintTarget;
  /** Resolution requested for the print file. */
  dpi: number;
  /** Name of the print file this sheet describes. */
  fileName: string;
  locale: Locale;
  t: Translate;
}

export function sizeText(size: SizeMm, locale: Locale): string {
  return `${numberText(size.w, locale)} × ${numberText(size.h, locale)}`;
}

export function numberText(value: number, locale: Locale): string {
  const text = String(Math.round(value * 10) / 10);
  return locale === 'ru' ? text.replace('.', ',') : text;
}

function rangeText(values: readonly number[]): string {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? String(low) : `${low}–${high}`;
}

/** Resolution of the shown part of the photo at its printed size. */
export function photoDpi(node: PhotoNode, photo: { width: number; height: number }): number {
  const kept = Math.min(1, DEFAULT_MAX_EDGE_PX / Math.max(photo.width, photo.height));
  const image = { w: photo.width * kept, h: photo.height * kept };
  const { w, h } = node.transform;
  if (!(image.w > 0 && image.h > 0 && w > 0 && h > 0)) return 0;
  const rotation = node.contentRotation ?? 0;
  const shown = node.cropRect
    ? windowFromRect(node.cropRect, image, rotation)
    : node.crop === 'cover'
      ? largestWindow(w / h, image, rotation)
      : image;
  const perInch = [(shown.w / w) * 25.4, (shown.h / h) * 25.4];
  return Math.round(node.crop === 'contain' ? Math.max(...perInch) : Math.min(...perInch));
}

function pagePhotoDpi(page: Page, doc: ProjectDoc): number | undefined {
  const values = page.objects.flatMap((node) => {
    if (node.kind !== 'photo' || !node.visible) return [];
    const photo = doc.photos.find((item) => item.id === node.photoId);
    const dpi = photo ? photoDpi(node, photo) : 0;
    return dpi ? [dpi] : [];
  });
  return values.length ? Math.min(...values) : undefined;
}

function pageName(page: Page, { doc, locale, t }: SpecInput): string {
  if (page.role === 'month' || page.role === 'ribbon')
    return monthNameCapitalized(page.month ?? 0, locale);
  const kind = page.role === 'backing' ? 'base' : page.role;
  return doc.pages.length === 1 ? t('print.component.poster') : t(`print.component.${kind}`);
}

function flatSize(component: PrintComponent): SizeMm {
  return unfoldedStand(component)?.trimMm ?? component.trimMm;
}

function drawnSheet(
  component: PrintComponent,
  title: string,
  profile: PrintProfile,
  bleedMm: number,
  t: Translate,
): SpecSheet {
  const flat = unfoldedStand(component);
  const trimMm = flatSize(component);
  const bindingMm = profile.bindingSafeMm ?? 0;
  const face = safeRectMm(profile, component);
  const strip = { x: 0, y: 0, w: trimMm.w, h: bindingMm };
  const turned = (rect: RectMm): RectMm => ({ ...rect, y: trimMm.h - rect.y - rect.h });
  const both = (rect: RectMm) => (flat ? [rect, turned(rect)] : [rect]);
  const depthMm = component.foldBottomMm ?? 0;
  const pad = profile.padAreaMm;
  return {
    title,
    trimMm,
    bleedMm,
    safeMm: profile.safeMm,
    bindingMm,
    safeRects: both(face),
    bindingRects: bindingMm ? both(strip) : [],
    creasesMm: flat ? [...flat.creasesMm] : [],
    panels: flat
      ? [
          { label: t('create.stand.front'), heightMm: component.trimMm.h },
          { label: t('create.stand.bottom'), heightMm: depthMm },
          { label: t('create.stand.back'), heightMm: component.trimMm.h },
        ]
      : [],
    ...(flat && pad ? { blockRect: { x: pad.x, y: 0, w: pad.w, h: pad.h } } : {}),
    ...(flat ? { standMm: { faceMm: component.trimMm.h, depthMm } } : {}),
  };
}

export function buildSpec(input: SpecInput): Spec {
  const { doc, profile: ownProfile, target, locale, t } = input;
  const bleedMm = targetBleedMm(target, ownProfile);
  const profile = { ...ownProfile, bleedMm };
  const color = targetColor(target);
  const mm = t('common.mm');
  const size = (value: SizeMm) => `${sizeText(value, locale)} ${mm}`;
  const length = (value: number) => `${numberText(value, locale)} ${mm}`;
  const row = (key: string, value: string): SpecRow => ({ label: t(`spec.row.${key}`), value });

  const components = doc.pages.map((page, index) => componentForPage(profile, page, index));
  const pages: SpecPage[] = doc.pages.map((page, index) => ({
    number: index + 1,
    name: pageName(page, input),
    trimMm: flatSize(components[index]!),
    bleedMm,
    creasesMm: [...(unfoldedStand(components[index])?.creasesMm ?? [])],
    photoDpi: pagePhotoDpi(page, doc),
  }));

  const groups = new Map<string, number[]>();
  pages.forEach((page, index) => {
    const key = `${page.trimMm.w}x${page.trimMm.h}-${page.creasesMm.length}`;
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  const sheets: SpecSheet[] = [];
  const sizeRows: SpecRow[] = [];
  const fileDpi: number[] = [];
  for (const indexes of groups.values()) {
    const component = components[indexes[0]!]!;
    const trimMm = flatSize(component);
    const pagesText = rangeText(indexes.map((index) => index + 1));
    const kind = unfoldedStand(component)
      ? t('spec.standFlat')
      : profile.family === 'poster'
        ? t('print.component.poster')
        : t('spec.blockSheet');
    sheets.push(drawnSheet(component, kind, profile, bleedMm, t));
    const { dpi } = effectiveDpi(profile, input.dpi, MAX_MEGAPIXELS, trimMm, bleedMm);
    fileDpi.push(dpi);
    const media = { w: trimMm.w + bleedMm * 2, h: trimMm.h + bleedMm * 2 };
    const pixels = `${mmToPx(media.w, dpi)} × ${mmToPx(media.h, dpi)} px`;
    sizeRows.push({
      label: t('spec.sizeLabel', { name: kind, pages: pagesText }),
      value: [
        t('spec.trimValue', { size: size(trimMm) }),
        ...(bleedMm ? [t('spec.mediaValue', { size: size(media) })] : []),
        `${pixels}, ${dpi} dpi`,
      ].join('\n'),
    });
  }

  const stand = sheets.find((sheet) => sheet.standMm);
  const blockPages = pages.filter((page) => !page.creasesMm.length).length;
  const bound = profile.family !== 'poster';
  const paper = (values: readonly number[]) => t('spec.paperValue', { range: rangeText(values) });
  const product = profile.productMm;
  const photoValues = pages.flatMap((page) => page.photoDpi ?? []);

  const productRows = [
    row('type', t(ownProfile.nameKey)),
    row('year', String(doc.calendar.year)),
    row('finished', size(profile.pageTrimMm)),
    ...(stand && product?.d
      ? [
          row(
            'assembled',
            t('spec.assembledValue', {
              face: size(product),
              depth: length(product.d),
            }),
          ),
        ]
      : []),
    row('sheets', String(blockPages)),
    row('sides', t('spec.oneSided')),
    ...(stand
      ? [
          row('paperBlock', paper(DESK_TENT_RULES.blockPaperGsm)),
          row('paperStand', paper(DESK_TENT_RULES.backingPaperGsm)),
        ]
      : profile.paperWeightGsm
        ? [row('paper', paper(profile.paperWeightGsm))]
        : []),
    ...(bound ? [row('binding', t(stand ? 'spec.bindingStand' : 'spec.bindingWall'))] : []),
    ...(bound && !stand && profile.block.hasBacking
      ? [row('backing', t('spec.backingValue', { size: size(profile.pageTrimMm) }))]
      : []),
    row('copies', t('spec.copiesValue')),
  ];

  const shop = target === 'bleed' || target === 'none' ? [] : [t(`create.shop.${target}.name`)];
  const fileRows = [
    row('file', input.fileName),
    ...shop.map((name) => row('shop', name)),
    row('format', color === 'x4' ? 'PDF/X-4' : 'PDF 1.4'),
    row('pages', String(pages.length)),
    row('color', t(`spec.color.${color}`)),
    row('dpi', `${rangeText(fileDpi)} dpi`),
    ...(photoValues.length
      ? [row('photos', t('spec.photosValue', { dpi: rangeText(photoValues) }))]
      : []),
    row('fonts', t('spec.fontsValue')),
    row('marks', t('spec.marksValue')),
    row('scale', t('spec.scaleValue')),
  ];

  const marginRows = [
    row('bleed', bleedMm ? t('spec.bleedValue', { mm: length(bleedMm) }) : t('spec.noBleed')),
    row('safe', t('spec.safeValue', { mm: length(profile.safeMm) })),
    ...(bound && profile.bindingSafeMm
      ? [row('spring', t('spec.springValue', { mm: length(profile.bindingSafeMm) }))]
      : []),
    ...(stand
      ? [
          row(
            'creases',
            [
              t('spec.creasesValue', {
                first: numberText(stand.creasesMm[0] ?? 0, locale),
                second: length(stand.creasesMm[1] ?? 0),
              }),
              ...(bleedMm ? [t('spec.creaseTicks')] : []),
            ].join('\n'),
          ),
        ]
      : []),
  ];

  const caption = (doc.meta.title || doc.meta.author || doc.meta.studio || '').trim();
  return {
    title: t('spec.title'),
    subtitle: [caption, t(ownProfile.nameKey)].filter(Boolean).join(' · '),
    sections: [
      { title: t('spec.section.product'), rows: productRows },
      { title: t('spec.section.file'), rows: fileRows },
      { title: t('spec.section.sizes'), rows: sizeRows },
      { title: t('spec.section.margins'), rows: marginRows },
    ],
    sheets,
    pages,
  };
}
