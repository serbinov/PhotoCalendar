// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { createDraftProject } from '@/components/create/draftProject';
import { getProfile } from '@/core/print/printProfiles';
import type { PrintTarget } from '@/core/print/printShops';
import { translate } from '@/lib/i18n';
import type { PhotoNode } from '@/types';
import { buildSpecPdf } from './buildSpecPdf';
import { embedTrueType } from './pdfFont';
import { buildSpec, photoDpi, type Translate } from './specSheet';

const read = (path: string) => new Uint8Array(readFileSync(path));
const fonts = {
  regular: read('core/export/spec/fonts/spec-regular.ttf'),
  bold: read('core/export/spec/fonts/spec-bold.ttf'),
};
const t: Translate = (key, params) => translate('ru', key, params);

function specFor(profileId: string, target: PrintTarget) {
  const profile = getProfile(profileId);
  const doc = createDraftProject({
    profile,
    styleId: 'classic',
    year: 2027,
    firstMonth: 0,
    weekStartsOn: 1,
    locale: 'ru',
    photos: [],
    auto: false,
  });
  return buildSpec({ doc, profile, target, dpi: 300, fileName: 'a.pdf', locale: 'ru', t });
}

const values = (spec: ReturnType<typeof specFor>) =>
  spec.sections.flatMap((section) => section.rows.map((row) => row.value)).join('\n');

describe('print shop sheet', () => {
  it('describes the wall calendar with the bleed of the shop', () => {
    const spec = specFor('flip-a4-portrait-wall', 'infolio');
    expect(spec.sheets).toHaveLength(1);
    expect(spec.pages).toHaveLength(14);
    expect(spec.sheets[0]).toMatchObject({ bleedMm: 3, safeMm: 10, bindingMm: 15 });
    expect(values(spec)).toContain('216 × 303 мм с вылетом');
    expect(values(spec)).toContain('FOGRA39');
    expect(values(spec)).not.toContain('spec.');
  });

  it('draws the desk stand as a flat strip with fold lines', () => {
    const spec = specFor('flip-desk-115x160', 'bleed');
    const stand = spec.sheets[1]!;
    expect(stand.trimMm).toEqual({ w: 130, h: 448 });
    expect(stand.creasesMm).toEqual([175, 273]);
    expect(stand.bindingRects[1]).toEqual({ x: 0, y: 433, w: 130, h: 15 });
    expect(stand.blockRect).toEqual({ x: 7.5, y: 0, w: 115, h: 160 });
  });

  it('omits the bleed and reports the real resolution of a big poster', () => {
    const spec = specFor('poster-a0-year', 'none');
    expect(values(spec)).not.toContain('с вылетом');
    expect(values(spec)).toContain('6059 × 8566 px, 183 dpi');
  });

  it('counts photo resolution from the cropped part', () => {
    const node = {
      crop: 'cover',
      transform: { x: 0, y: 0, w: 254, h: 127, rotation: 0 },
    } as PhotoNode;
    expect(photoDpi(node, { width: 2000, height: 1000 })).toBe(200);
    expect(
      photoDpi(
        { ...node, cropRect: { x: 0, y: 0, w: 0.5, h: 0.5 } },
        { width: 2000, height: 1000 },
      ),
    ).toBe(100);
    expect(photoDpi(node, { width: 0, height: 0 })).toBe(0);
  });

  it('builds the PDF with every kind of page', async () => {
    const wall = specFor('flip-a4-portrait-wall', 'bleed');
    const desk = specFor('flip-desk-115x160', 'gelato');
    const count = async (spec: typeof wall) =>
      (
        await PDFDocument.load(await buildSpecPdf(spec, { fonts, thumbs: [], t, locale: 'ru' }))
      ).getPageCount();
    expect(await count(wall)).toBe(3);
    expect(await count(desk)).toBe(4);
  });

  it('writes Cyrillic and skips characters the font lacks', async () => {
    const font = embedTrueType(await PDFDocument.create(), fonts.regular, 'Spec');
    expect(font.encode('Вылет').asString()).toHaveLength(20);
    expect(font.encode('😀').asString()).toBe('');
    expect(font.width('мм', 10)).toBeGreaterThan(font.width('м', 10));
  });
});
